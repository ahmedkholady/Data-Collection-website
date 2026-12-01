import { apiClient } from './api.js';

export const authService = {
  /**
   * Authenticate with backend and receive HTTP-only session cookie
   */
  async login(username, password) {
    const res = await apiClient.post('/auth/login', {
      username: String(username).trim(),
      password: String(password),
    });
    return res?.data;
  },

  /**
   * Log out from server and clear session cookie
   */
  async logout() {
    try {
      await apiClient.post('/auth/logout', {});
    } catch {
      // Ignore network failures on logout
    }
  },

  /**
   * Fetch currently authenticated user from session cookie
   */
  async getMe() {
    const res = await apiClient.get('/auth/me');
    return res?.data?.user;
  },

  /**
   * Update credentials (username and password) on server
   */
  async changePassword(newUsername, newPassword) {
    const res = await apiClient.post('/auth/change-password', {
      newUsername: String(newUsername).trim(),
      newPassword: String(newPassword),
    });
    return res?.data?.user;
  },
};

export default authService;
