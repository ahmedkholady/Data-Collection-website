import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { setPool } from '../src/db/index.js';
import { env } from '../src/config/env.js';
import { AUTH_COOKIE_NAME, generateToken } from '../src/services/auth.service.js';
import { resetAllRateLimits, setAuthOverride } from '../src/middlewares/auth.middleware.js';

describe('Authentication & Authorization Suite (Task 5)', () => {
  beforeEach(() => {
    resetAllRateLimits();
    setAuthOverride(null);
  });

  afterEach(() => {
    setPool(null);
    setAuthOverride(null);
    resetAllRateLimits();
  });

  describe('POST /api/auth/login', () => {
    test('fails when credentials are missing (400)', async () => {
      const res = await request(app).post('/api/auth/login').send({});
      assert.equal(res.status, 400);
      assert.equal(res.body.status, 'error');
    });

    test('fails on invalid username or password (401) without revealing which is wrong', async () => {
      const mockPool = {
        query: async () => ({ rows: [] }), // user not found
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app).post('/api/auth/login').send({
        username: 'nonexistent',
        password: 'wrongpassword',
      });

      assert.equal(res.status, 401);
      assert.equal(res.body.status, 'error');
      assert.equal(res.body.message, 'اسم المستخدم أو كلمة المرور غير صحيحة');
    });

    test('successfully authenticates with valid credentials, returns user and sets HTTP-only cookie', async () => {
      const passwordHash = await bcrypt.hash('secret123', 10);
      const mockUser = {
        id: '1',
        username: 'admin',
        password_hash: passwordHash,
        role: 'admin',
        is_active: true,
      };

      const mockPool = {
        query: async (sql, values) => {
          if (sql.includes('SELECT') && sql.includes('FROM users')) {
            return { rows: [mockUser] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app).post('/api/auth/login').send({
        username: 'admin',
        password: 'secret123',
      });

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.equal(res.body.data.user.username, 'admin');
      assert.equal(res.body.data.user.role, 'admin');
      assert.ok(res.body.data.token);

      // Verify Set-Cookie header contains HttpOnly and auth_token
      const setCookie = res.headers['set-cookie'];
      assert.ok(setCookie);
      const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
      assert.ok(cookieStr.includes(AUTH_COOKIE_NAME));
      assert.ok(cookieStr.toLowerCase().includes('httponly'));
    });

    test('rate limiter blocks repeated failed login attempts (429)', async () => {
      const mockPool = {
        query: async () => ({ rows: [] }),
        end: async () => {},
      };
      setPool(mockPool);

      // Send 5 failed attempts
      for (let i = 0; i < 5; i++) {
        await request(app)
          .post('/api/auth/login')
          .send({ username: 'attacker', password: 'bad' });
      }

      // 6th attempt should be blocked with 429
      const blockedRes = await request(app)
        .post('/api/auth/login')
        .send({ username: 'attacker', password: 'bad' });

      assert.equal(blockedRes.status, 429);
      assert.ok(blockedRes.body.message.includes('تم تجاوز الحد المسموح'));
    });
  });

  describe('Protected Endpoints & Authorization', () => {
    test('public health and readiness endpoints remain accessible without authentication', async () => {
      const healthRes = await request(app).get('/api/health');
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.body.status, 'ok');

      const readyRes = await request(app).get('/api/ready');
      // Ready endpoint returns 200 or 503 depending on db status, never 401
      assert.notEqual(readyRes.status, 401);
    });

    test('contacts endpoint rejects unauthenticated requests (401)', async () => {
      const res = await request(app).get('/api/contacts');
      assert.equal(res.status, 401);
      assert.equal(res.body.status, 'error');
      assert.ok(res.body.message.includes('تسجيل الدخول'));
    });

    test('lookups endpoints reject unauthenticated requests (401)', async () => {
      const citiesRes = await request(app).get('/api/cities');
      assert.equal(citiesRes.status, 401);

      const sourcesRes = await request(app).get('/api/sources');
      assert.equal(sourcesRes.status, 401);

      const activitiesRes = await request(app).get('/api/activity-types');
      assert.equal(activitiesRes.status, 401);
    });

    test('import endpoints reject unauthenticated requests (401)', async () => {
      const res1 = await request(app).post('/api/contacts/import');
      assert.equal(res1.status, 401);

      const res2 = await request(app).post('/api/import');
      assert.equal(res2.status, 401);
    });

    test('protected endpoint succeeds with valid auth cookie', async () => {
      const token = generateToken({ id: 1, username: 'admin', role: 'admin' });

      const mockPool = {
        query: async (sql) => {
          if (sql.includes('SELECT id, name FROM cities')) {
            return { rows: [{ id: 1, name: 'القاهرة' }] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app)
        .get('/api/cities')
        .set('Cookie', [`${AUTH_COOKIE_NAME}=${token}`]);

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.equal(res.body.data[0].name, 'القاهرة');
    });

    test('protected endpoint succeeds with valid Bearer token in Authorization header', async () => {
      const token = generateToken({ id: 2, username: 'operator', role: 'admin' });

      const mockPool = {
        query: async (sql) => {
          if (sql.includes('SELECT id, name FROM sources')) {
            return { rows: [{ id: 2, name: 'فيسبوك' }] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app)
        .get('/api/sources')
        .set('Authorization', `Bearer ${token}`);

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
    });

    test('rejects expired or tampered session token (401)', async () => {
      const expiredToken = jwt.sign(
        { id: 1, username: 'admin', role: 'admin' },
        env.JWT_SECRET,
        { expiresIn: '-1s' } // already expired
      );

      const res = await request(app)
        .get('/api/contacts')
        .set('Cookie', [`${AUTH_COOKIE_NAME}=${expiredToken}`]);

      assert.equal(res.status, 401);
      assert.ok(res.body.message.includes('منتهية أو غير صالحة'));
    });
  });

  describe('Session Lifecycle: GET /me & POST /logout', () => {
    test('GET /api/auth/me returns current user details when authenticated', async () => {
      const token = generateToken({ id: 99, username: 'superadmin', role: 'admin' });

      const res = await request(app)
        .get('/api/auth/me')
        .set('Cookie', [`${AUTH_COOKIE_NAME}=${token}`]);

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.equal(res.body.data.user.id, 99);
      assert.equal(res.body.data.user.username, 'superadmin');
      assert.equal(res.body.data.user.role, 'admin');
    });

    test('POST /api/auth/logout clears the session cookie', async () => {
      const res = await request(app).post('/api/auth/logout');
      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');

      const setCookie = res.headers['set-cookie'];
      assert.ok(setCookie);
      const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
      // Cleared cookie typically sets empty value or expires in past (Thu, 01 Jan 1970)
      assert.ok(
        cookieStr.includes('Expires=Thu, 01 Jan 1970') ||
        cookieStr.includes('Max-Age=0') ||
        cookieStr.includes(`${AUTH_COOKIE_NAME}=;`)
      );
    });
  });

  describe('Credential Update & Single Admin Enforcement', () => {
    test('POST /api/auth/change-password replaces credentials, preserves id/role, and does not recreate old admin on login', async () => {
      const usersTable = [
        {
          id: '1',
          username: 'admin',
          password_hash: await bcrypt.hash('OldPass123!', 10),
          role: 'admin',
          is_active: true,
        },
      ];

      setPool({
        query: async (sql, values = []) => {
          if (sql.includes("WHERE role = 'admin'")) {
            const found = usersTable.find((u) => u.role === 'admin');
            return { rows: found ? [{ id: found.id }] : [] };
          }
          if (sql.includes('INSERT INTO users')) {
            throw new Error('ensureInitialAdmin must not insert a second admin when one already exists');
          }
          if (sql.includes('UPDATE users')) {
            const [newUsername, newHash, userId] = values;
            const user = usersTable.find((u) => u.id === userId);
            if (!user) return { rows: [] };
            user.username = newUsername;
            user.password_hash = newHash;
            return { rows: [{ id: user.id, username: user.username, role: user.role }] };
          }
          if (sql.includes('WHERE username = $1')) {
            const found = usersTable.find((u) => u.username === values[0]);
            return { rows: found ? [found] : [] };
          }
          return { rows: [] };
        },
        end: async () => {},
      });

      const initialToken = generateToken({ id: '1', username: 'admin', role: 'admin' });
      const updateRes = await request(app)
        .post('/api/auth/change-password')
        .set('Cookie', [`${AUTH_COOKIE_NAME}=${initialToken}`])
        .send({ newUsername: 'Ahmed', newPassword: 'NewPass456!' });

      assert.equal(updateRes.status, 200);
      assert.equal(updateRes.body.data.user.id, '1');
      assert.equal(updateRes.body.data.user.username, 'Ahmed');
      assert.equal(updateRes.body.data.user.role, 'admin');
      assert.equal(usersTable.length, 1);

      // 1. Old username + Old password -> Rejected (401)
      const oldOld = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'OldPass123!' });
      assert.equal(oldOld.status, 401);

      // 2. Old username + New password -> Rejected (401)
      const oldNew = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'NewPass456!' });
      assert.equal(oldNew.status, 401);

      // 3. New username + Old password -> Rejected (401)
      const newOld = await request(app).post('/api/auth/login').send({ username: 'Ahmed', password: 'OldPass123!' });
      assert.equal(newOld.status, 401);

      // 4. New username + New password -> Accepted (200) with same id and role
      const newNew = await request(app).post('/api/auth/login').send({ username: 'Ahmed', password: 'NewPass456!' });
      assert.equal(newNew.status, 200);
      assert.equal(newNew.body.data.user.id, '1');
      assert.equal(newNew.body.data.user.username, 'Ahmed');
      assert.equal(newNew.body.data.user.role, 'admin');
      assert.equal(usersTable.length, 1);
    });
  });
});
