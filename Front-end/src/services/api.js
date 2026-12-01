/**
 * Base API client with standard fetch wrapper, credentials/cookie support, and error handling
 */
const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_URL) || '/api';

let onUnauthorizedCallback = null;

export const setOnUnauthorized = (callback) => {
  onUnauthorizedCallback = callback;
};

export const apiClient = {
  async get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  },

  async post(endpoint, data, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: 'POST',
      body: JSON.stringify(data),
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  },

  async put(endpoint, data, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: 'PUT',
      body: JSON.stringify(data),
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  },

  async delete(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  },

  async upload(endpoint, formData, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: 'POST',
      body: formData,
      headers: {
        ...(options.headers || {}),
        // Do NOT set Content-Type header so browser sets multipart boundary automatically
      },
    });
  },

  async download(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const response = await fetch(url, {
      credentials: 'include',
      method: 'GET',
      ...options,
      headers: {
        ...(options.headers || {}),
      },
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const err = new Error(errorData.message || `HTTP Error ${response.status}`);
      err.status = response.status;
      if (response.status === 401 && onUnauthorizedCallback) {
        onUnauthorizedCallback();
      }
      throw err;
    }

    const blob = await response.blob();
    return { blob, response };
  },

  async request(endpoint, options = {}) {
    const url = `${API_BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    try {
      const fetchOptions = {
        credentials: 'include', // Ensures HTTP-only auth cookies are sent across origins
        ...options,
        headers: {
          ...(options.headers || {}),
        },
      };

      const response = await fetch(url, fetchOptions);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const err = new Error(errorData.message || `HTTP Error ${response.status}`);
        err.status = response.status;
        err.data = errorData;
        err.errors = errorData.errors;

        if (response.status === 401 && onUnauthorizedCallback) {
          // Avoid triggering logout callback when the failed call was the login attempt itself
          if (!endpoint.includes('/auth/login')) {
            onUnauthorizedCallback();
          }
        }

        throw err;
      }

      return await response.json();
    } catch (err) {
      console.warn(`[API Client] Request to ${url} failed:`, err.message);
      throw err;
    }
  },
};

export default apiClient;
