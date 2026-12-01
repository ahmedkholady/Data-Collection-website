import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { authService } from '../src/services/authService.js';
import { apiClient, setOnUnauthorized } from '../src/services/api.js';

describe('Frontend authService & Credentials Handling', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setOnUnauthorized(null);
  });

  test('login sends credentials and returns authenticated user', async () => {
    let capturedUrl = '';
    let capturedOptions = null;

    globalThis.fetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: {
            user: { id: 1, username: 'admin', role: 'admin' },
            token: 'mock.jwt.token',
          },
        }),
      };
    };

    const data = await authService.login(' admin ', 'SecretPassword123');

    assert.ok(capturedUrl.endsWith('/api/auth/login'));
    assert.equal(capturedOptions.method, 'POST');
    assert.equal(capturedOptions.credentials, 'include'); // Cookie inclusion
    const sentBody = JSON.parse(capturedOptions.body);
    assert.equal(sentBody.username, 'admin');
    assert.equal(sentBody.password, 'SecretPassword123');
    assert.equal(data.user.username, 'admin');
  });

  test('logout sends POST to /api/auth/logout', async () => {
    let capturedUrl = '';
    let capturedOptions = null;

    globalThis.fetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({ status: 'success' }),
      };
    };

    await authService.logout();

    assert.ok(capturedUrl.endsWith('/api/auth/logout'));
    assert.equal(capturedOptions.method, 'POST');
    assert.equal(capturedOptions.credentials, 'include');
  });

  test('getMe retrieves currently authenticated user', async () => {
    let capturedUrl = '';
    let capturedOptions = null;

    globalThis.fetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: { user: { id: 5, username: 'operator', role: 'admin' } },
        }),
      };
    };

    const user = await authService.getMe();

    assert.ok(capturedUrl.endsWith('/api/auth/me'));
    assert.equal(capturedOptions.credentials, 'include');
    assert.equal(user.username, 'operator');
  });

  test('changePassword sends updated credentials to server', async () => {
    let capturedUrl = '';
    let capturedOptions = null;

    globalThis.fetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: { user: { id: 1, username: 'newadmin', role: 'admin' } },
        }),
      };
    };

    const user = await authService.changePassword('newadmin', 'NewSecurePass99');

    assert.ok(capturedUrl.endsWith('/api/auth/change-password'));
    assert.equal(capturedOptions.method, 'POST');
    assert.equal(capturedOptions.credentials, 'include');
    const sentBody = JSON.parse(capturedOptions.body);
    assert.equal(sentBody.newUsername, 'newadmin');
    assert.equal(sentBody.newPassword, 'NewSecurePass99');
    assert.equal(user.username, 'newadmin');
  });

  test('apiClient triggers onUnauthorized callback when receiving 401 on protected endpoint', async () => {
    let callbackCalled = false;
    setOnUnauthorized(() => {
      callbackCalled = true;
    });

    globalThis.fetch = async () => {
      return {
        ok: false,
        status: 401,
        json: async () => ({ status: 'error', message: 'Session expired' }),
      };
    };

    await assert.rejects(
      async () => {
        await apiClient.get('/contacts');
      },
      (err) => {
        assert.equal(err.status, 401);
        return true;
      }
    );

    assert.equal(callbackCalled, true);
  });
});
