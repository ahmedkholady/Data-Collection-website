import { asyncHandler } from '../utils/asyncHandler.js';
import * as authService from '../services/auth.service.js';
import { recordFailedLogin, clearLoginAttempts } from '../middlewares/auth.middleware.js';

export const login = asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  const ip = req.ip || req.connection?.remoteAddress || 'unknown-ip';

  try {
    const { user, token } = await authService.login({ username, password });

    clearLoginAttempts(ip);
    res.cookie(authService.AUTH_COOKIE_NAME, token, authService.getCookieOptions());

    return res.status(200).json({
      status: 'success',
      message: 'تم تسجيل الدخول بنجاح',
      data: {
        user,
        token, // provided for programmatic / API clients if needed
      },
    });
  } catch (err) {
    recordFailedLogin(ip);
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie(authService.AUTH_COOKIE_NAME, authService.getClearCookieOptions());
  return res.status(200).json({
    status: 'success',
    message: 'تم تسجيل الخروج بنجاح',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  return res.status(200).json({
    status: 'success',
    data: {
      user: req.user,
    },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { newUsername, newPassword } = req.body;
  const { user, token } = await authService.changePassword({
    userId: req.user.id,
    newUsername,
    newPassword,
  });

  res.cookie(authService.AUTH_COOKIE_NAME, token, authService.getCookieOptions());

  return res.status(200).json({
    status: 'success',
    message: 'تم تحديث بيانات الحساب بنجاح',
    data: {
      user,
    },
  });
});

export default {
  login,
  logout,
  getMe,
  changePassword,
};
