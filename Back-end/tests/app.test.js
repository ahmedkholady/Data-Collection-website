import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import express from 'express';
import app from '../src/app.js';
import { errorHandler } from '../src/middlewares/errorHandler.js';
import { validateEnv } from '../src/config/env.js';

describe('Express Foundation & HTTP Endpoints', () => {
  test('GET /api/health returns 200 and matches frontend contract { status: "ok" }', async () => {
    const res = await request(app).get('/api/health');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(typeof res.body.uptime, 'number');
    assert.ok(res.body.timestamp);
  });

  test('Unknown route returns standard JSON 404 response', async () => {
    const res = await request(app).get('/api/nonexistent-route-12345');

    assert.equal(res.status, 404);
    assert.equal(res.body.status, 'error');
    assert.match(res.body.message, /Route not found/);
  });

  test('Error handling in production does not leak internal stack traces', async () => {
    const testApp = express();
    testApp.use(express.json());

    // Route that simulates an unhandled internal exception
    testApp.get('/throw-error', () => {
      throw new Error('Secret internal database details that must not leak');
    });

    testApp.use(errorHandler);

    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';

    try {
      const res = await request(testApp).get('/throw-error');

      assert.equal(res.status, 500);
      assert.equal(res.body.status, 'error');
      assert.equal(res.body.message, 'Internal Server Error');
      assert.equal(res.body.stack, undefined, 'Stack trace must not be exposed in production');
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  test('Malformed JSON payload returns 400 with clean JSON error', async () => {
    const res = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{ "malformedJson": ');

    assert.equal(res.status, 400);
    assert.equal(res.body.status, 'error');
    assert.match(res.body.message, /Malformed JSON/);
  });
});

describe('Production Environment Validation (validateEnv)', () => {
  const validProdEnv = {
    NODE_ENV: 'production',
    JWT_SECRET: 'super-strong-prod-jwt-secret-key-64-chars',
    ADMIN_PASSWORD: 'StrongProdPassword#2026',
    DATABASE_URL: 'postgresql://dbuser:dbpass@db.example.com:5432/data_collection',
    CORS_ORIGIN: 'https://app.example.com',
  };

  test('development mode works with local defaults', () => {
    const devConfig = validateEnv({ NODE_ENV: 'development' });
    assert.equal(devConfig.NODE_ENV, 'development');
    assert.equal(devConfig.PORT, 5000);
  });

  test('production mode accepts valid explicitly configured values (DATABASE_URL or PG vars)', () => {
    const prodWithUrl = validateEnv(validProdEnv);
    assert.equal(prodWithUrl.NODE_ENV, 'production');
    assert.equal(prodWithUrl.CORS_ORIGIN, 'https://app.example.com');

    const prodWithPg = validateEnv({
      NODE_ENV: 'production',
      JWT_SECRET: 'super-strong-prod-jwt-secret-key-64-chars',
      ADMIN_PASSWORD: 'StrongProdPassword#2026',
      PGHOST: 'db.example.com',
      PGDATABASE: 'data_collection',
      PGUSER: 'app_user',
      CORS_ORIGIN: 'https://app.example.com',
    });
    assert.equal(prodWithPg.PGHOST, 'db.example.com');
  });

  test('production mode rejects missing or default JWT_SECRET and ADMIN_PASSWORD without leaking values', () => {
    assert.throws(
      () => validateEnv({ ...validProdEnv, JWT_SECRET: undefined }),
      /JWT_SECRET/
    );
    assert.throws(
      () => validateEnv({ ...validProdEnv, JWT_SECRET: 'development-jwt-secret-key-32-chars-long!' }),
      /JWT_SECRET/
    );
    assert.throws(
      () => validateEnv({ ...validProdEnv, ADMIN_PASSWORD: 'Admin@123456' }),
      (err) => {
        assert.match(err.message, /ADMIN_PASSWORD/);
        assert.ok(!err.message.includes('Admin@123456'));
        return true;
      }
    );
  });

  test('production mode rejects missing database configuration', () => {
    assert.throws(
      () => validateEnv({ ...validProdEnv, DATABASE_URL: undefined }),
      /Database configuration is required/
    );
  });

  test('production mode rejects missing or localhost CORS_ORIGIN', () => {
    assert.throws(
      () => validateEnv({ ...validProdEnv, CORS_ORIGIN: undefined }),
      /CORS_ORIGIN/
    );
    assert.throws(
      () => validateEnv({ ...validProdEnv, CORS_ORIGIN: 'http://localhost:5173' }),
      /CORS_ORIGIN/
    );
    assert.throws(
      () => validateEnv({ ...validProdEnv, CORS_ORIGIN: 'http://127.0.0.1:5173' }),
      /CORS_ORIGIN/
    );
  });
});
