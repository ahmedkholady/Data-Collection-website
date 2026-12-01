import { verifyToken, AUTH_COOKIE_NAME } from '../services/auth.service.js';

let authOverride = null;

/**
 * Allows test suites to inject a mock authenticated user
 */
export function setAuthOverride(mockUser) {
  authOverride = mockUser;
}

/**
 * Authentication middleware.
 * Verifies HTTP-only cookie or Bearer token header.
 */
export function authenticate(req, res, next) {
  if (authOverride) {
    req.user = authOverride;
    return next();
  }

  let token = req.cookies?.[AUTH_COOKIE_NAME];

  if (!token && req.headers?.authorization) {
    const parts = req.headers.authorization.split(' ');
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
      token = parts[1];
    }
  }

  if (!token) {
    return res.status(401).json({
      status: 'error',
      message: 'يرجى تسجيل الدخول أولاً للوصول إلى هذا المورد',
    });
  }

  try {
    const decoded = verifyToken(token);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({
      status: 'error',
      message: 'جلسة تسجيل الدخول منتهية أو غير صالحة',
    });
  }
}

/**
 * Role-based authorization middleware
 */
export function requireRole(requiredRole) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'يرجى تسجيل الدخول أولاً',
      });
    }

    if (req.user.role !== requiredRole && req.user.role !== 'admin') {
      return res.status(403).json({
        status: 'error',
        message: 'غير مصرح لك بالوصول إلى هذا المورد',
      });
    }

    return next();
  };
}

/**
 * In-memory sliding window rate limiter for login attempts
 */
const loginAttempts = new Map(); // ip -> { count, resetAt }
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000; // 5 minutes

export function loginRateLimiter(req, res, next) {
  const ip = req.ip || req.connection?.remoteAddress || 'unknown-ip';
  const now = Date.now();
  const record = loginAttempts.get(ip);

  if (record) {
    if (now > record.resetAt) {
      loginAttempts.delete(ip);
    } else if (record.count >= MAX_ATTEMPTS) {
      const waitSeconds = Math.ceil((record.resetAt - now) / 1000);
      return res.status(429).json({
        status: 'error',
        message: `تم تجاوز الحد المسموح من محاولات تسجيل الدخول. يرجى المحاولة بعد ${waitSeconds} ثانية.`,
      });
    }
  }

  return next();
}

export function recordFailedLogin(ip) {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || now > record.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    record.count++;
  }
}

export function clearLoginAttempts(ip) {
  loginAttempts.delete(ip);
}

export function resetAllRateLimits() {
  loginAttempts.clear();
}

export default {
  authenticate,
  requireRole,
  loginRateLimiter,
  recordFailedLogin,
  clearLoginAttempts,
  resetAllRateLimits,
  setAuthOverride,
};
