import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authService } from '../services/authService.js';
import { setOnUnauthorized } from '../services/api.js';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);

  // Restore authenticated session on initial load or refresh
  const checkAuthStatus = useCallback(async () => {
    try {
      const user = await authService.getMe();
      if (user) {
        setCurrentUser(user);
        setIsAuthenticated(true);
      } else {
        setCurrentUser(null);
        setIsAuthenticated(false);
      }
    } catch {
      setCurrentUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    // Clean up any legacy plaintext credentials in client storage
    try {
      localStorage.removeItem('app-credentials');
      localStorage.removeItem('app-auth-session');
      sessionStorage.removeItem('app-auth-session');
    } catch {
      // Ignore storage errors
    }

    checkAuthStatus();

    // Register callback for 401 session expiration
    setOnUnauthorized(() => {
      setIsAuthenticated(false);
      setCurrentUser(null);
    });

    return () => {
      setOnUnauthorized(null);
    };
  }, [checkAuthStatus]);

  // Login handler
  const login = async (username, password) => {
    try {
      const data = await authService.login(username, password);
      if (data?.user) {
        setCurrentUser(data.user);
        setIsAuthenticated(true);
        return { success: true, user: data.user };
      }
      return { success: false, error: 'استجابة غير متوقعة من الخادم' };
    } catch (err) {
      return {
        success: false,
        error: err.message || 'اسم المستخدم أو كلمة المرور غير صحيحة',
      };
    }
  };

  // Logout handler
  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setIsAuthenticated(false);
      setCurrentUser(null);
    }
  };

  // Update credentials handler (replaces old localStorage method)
  const updateCredentials = async (newUsername, newPassword) => {
    try {
      const updatedUser = await authService.changePassword(newUsername, newPassword);
      if (updatedUser) {
        setCurrentUser(updatedUser);
      }
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err.message || 'فشل تحديث بيانات الحساب',
      };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        currentUser,
        isCheckingAuth,
        login,
        logout,
        updateCredentials,
        checkAuthStatus,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export default AuthContext;
