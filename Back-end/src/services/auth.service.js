import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query, isDatabaseConfigured } from '../db/index.js';
import { env } from '../config/env.js';
import { UnauthorizedError, BadRequestError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'auth_token';

/**
 * Signs a JWT session token for an authenticated user
 */
export function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role || 'admin',
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

/**
 * Verifies a JWT token and returns payload
 */
export function verifyToken(token) {
  return jwt.verify(token, env.JWT_SECRET);
}

/**
 * Generates secure cookie options
 */
export function getCookieOptions() {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    path: '/',
  };
}

export function getClearCookieOptions() {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/',
  };
}

/**
 * Ensures an initial administrator account exists in PostgreSQL.
 * Safe to run repeatedly (idempotent).
 */
export async function ensureInitialAdmin() {
  if (!isDatabaseConfigured()) {
    return null;
  }

  const username = env.ADMIN_USERNAME.trim();
  const password = env.ADMIN_PASSWORD;

  try {
    // Only seed an initial admin if NO admin account exists yet (even if renamed from default)
    const checkRes = await query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");

    if (checkRes.rows.length > 0) {
      return checkRes.rows[0];
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const insertRes = await query(
      `INSERT INTO users (username, password_hash, role, is_active)
       VALUES ($1, $2, 'admin', true)
       ON CONFLICT (username) DO NOTHING
       RETURNING id, username, role;`,
      [username, passwordHash]
    );

    return insertRes.rows[0] || null;
  } catch (err) {
    console.warn('[auth.service] ensureInitialAdmin check failed (table may not exist yet):', err.message);
    return null;
  }
}

/**
 * Authenticates user credentials and returns session token
 */
export async function login({ username, password }) {
  if (!username || !password) {
    throw new BadRequestError('يرجى إدخال اسم المستخدم وكلمة المرور');
  }

  const cleanUser = String(username).trim();
  const cleanPass = String(password);

  // Lazy ensure initial admin exists before checking credentials
  await ensureInitialAdmin().catch(() => {});

  const res = await query(
    `SELECT id, username, password_hash, role, is_active
     FROM users
     WHERE username = $1
     LIMIT 1;`,
    [cleanUser]
  );

  const user = res.rows[0];

  // Constant-time check or generic error to prevent username enumeration
  if (!user || !user.is_active) {
    throw new UnauthorizedError('اسم المستخدم أو كلمة المرور غير صحيحة');
  }

  const isMatch = await bcrypt.compare(cleanPass, user.password_hash);
  if (!isMatch) {
    throw new UnauthorizedError('اسم المستخدم أو كلمة المرور غير صحيحة');
  }

  const token = generateToken(user);

  return {
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
    },
    token,
  };
}

/**
 * Updates credentials for authenticated user (e.g. from SettingsPage)
 */
export async function changePassword({ userId, newUsername, newPassword }) {
  if (!newUsername || !newPassword) {
    throw new BadRequestError('اسم المستخدم الجديد وكلمة المرور الجديدة مطلوبان');
  }

  if (newPassword.length < 6) {
    throw new BadRequestError('كلمة المرور يجب أن لا تقل عن 6 أحرف');
  }

  const cleanUser = String(newUsername).trim();
  if (!cleanUser) {
    throw new BadRequestError('اسم المستخدم الجديد مطلوب');
  }
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(newPassword, salt);

  let updateRes;
  try {
    updateRes = await query(
      `UPDATE users
       SET username = $1, password_hash = $2
       WHERE id = $3
       RETURNING id, username, role;`,
      [cleanUser, passwordHash, userId]
    );
  } catch (err) {
    if (err.code === '23505') {
      throw new BadRequestError('اسم المستخدم مستخدم بالفعل');
    }
    throw err;
  }

  if (updateRes.rows.length === 0) {
    throw new UnauthorizedError('المستخدم غير موجود');
  }

  const updatedUser = updateRes.rows[0];
  const token = generateToken(updatedUser);

  return {
    user: updatedUser,
    token,
  };
}

export default {
  AUTH_COOKIE_NAME,
  generateToken,
  verifyToken,
  getCookieOptions,
  getClearCookieOptions,
  ensureInitialAdmin,
  login,
  changePassword,
};
