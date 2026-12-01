import React from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { MainLayout } from '../layouts';
import {
  DashboardPage,
  RecordsPage,
  ImportPage,
  ExportPage,
  BackupPage,
  SettingsPage,
  LoginPage,
} from '../pages';

/**
 * Route protection wrapper:
 * Waits for initial session verification, then blocks unauthenticated users and redirects to /login
 */
const ProtectedRoute = () => {
  const { isAuthenticated, isCheckingAuth } = useAuth();

  if (isCheckingAuth) {
    return (
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '100vh',
          backgroundColor: 'var(--bg-main)',
        }}
      >
        <div
          style={{
            width: '36px',
            height: '36px',
            border: '3px solid var(--border-color)',
            borderTopColor: 'var(--primary)',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }}
        />
      </div>
    );
  }

  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />;
};

/**
 * Public only route wrapper:
 * If the user is already logged in, redirect them directly to /dashboard
 */
const PublicOnlyRoute = ({ children }) => {
  const { isAuthenticated, isCheckingAuth } = useAuth();

  if (isCheckingAuth) {
    return null;
  }

  return isAuthenticated ? <Navigate to="/dashboard" replace /> : children;
};

export const AppRoutes = () => {
  const { isAuthenticated, isCheckingAuth } = useAuth();

  return (
    <Routes>
      {/* Root path '/' redirects to /dashboard if logged in, otherwise /login */}
      <Route
        path="/"
        element={
          isCheckingAuth ? null : (
            <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />
          )
        }
      />

      {/* Login Route (Public only - redirects inside to /dashboard if already logged in) */}
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />

      {/* Protected Routes (Must be logged in to access) */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/records" element={<RecordsPage />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/export" element={<ExportPage />} />
          <Route path="/backup" element={<BackupPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      {/* Fallback Route */}
      <Route
        path="*"
        element={
          isCheckingAuth ? null : (
            <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />
          )
        }
      />
    </Routes>
  );
};

export default AppRoutes;
