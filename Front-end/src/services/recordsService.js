import { apiClient } from './api.js';

const SESSION_STORAGE_RECORDS_KEY = 'app-session-records';
const SESSION_STORAGE_COLUMNS_KEY = 'app-session-columns';

export const recordsService = {
  /**
   * Check backend server health
   */
  async checkHealth() {
    try {
      const res = await apiClient.get('/health');
      return res?.status === 'ok';
    } catch {
      return false;
    }
  },

  /**
   * Check backend & PostgreSQL readiness via GET /api/ready
   */
  async checkReadiness() {
    try {
      const res = await apiClient.get('/ready');
      return {
        apiOk: true,
        dbOk: Boolean(res?.database?.ok),
        dbStatus: res?.database?.status || (res?.database?.ok ? 'connected' : 'disconnected'),
        latencyMs: res?.database?.latencyMs ?? null,
      };
    } catch (err) {
      return {
        apiOk: false,
        dbOk: false,
        dbStatus: 'disconnected',
        latencyMs: null,
        error: err?.message || null,
      };
    }
  },

  /**
   * Fetch recent import batches from backend
   */
  async getImportHistory(limit = 20) {
    const res = await apiClient.get(`/contacts/import/history?limit=${encodeURIComponent(limit)}`);
    return res?.data || [];
  },

  /**
   * Fetch contacts list with pagination, search, sorting, and filters from backend
   * @param {Object} params - { page, limit, search, city_id, source_id, activity_type_id, sortBy, sortOrder }
   */
  async getContacts(params = {}) {
    const query = new URLSearchParams();
    if (params.page) query.set('page', params.page);
    if (params.limit) query.set('limit', params.limit);
    if (params.search && String(params.search).trim()) {
      query.set('search', String(params.search).trim());
    }
    if (params.city_id) query.set('city_id', params.city_id);
    if (params.source_id) query.set('source_id', params.source_id);
    if (params.activity_type_id) query.set('activity_type_id', params.activity_type_id);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    if (params.sortOrder) query.set('sortOrder', params.sortOrder);

    const queryString = query.toString();
    const endpoint = queryString ? `/contacts?${queryString}` : '/contacts';
    return apiClient.get(endpoint);
  },

  /**
   * Stream-export ALL matching contacts as CSV from PostgreSQL (unpaginated).
   * Accepts the same search/filter/sort parameters as getContacts, without page/limit.
   */
  async exportContactsCsv(params = {}) {
    const query = new URLSearchParams();
    if (params.search && String(params.search).trim()) {
      query.set('search', String(params.search).trim());
    }
    if (params.city_id) query.set('city_id', params.city_id);
    if (params.source_id) query.set('source_id', params.source_id);
    if (params.activity_type_id) query.set('activity_type_id', params.activity_type_id);
    if (params.sortBy) query.set('sortBy', params.sortBy);
    if (params.sortOrder) query.set('sortOrder', params.sortOrder);
    if (Array.isArray(params.columns) && params.columns.length > 0) {
      query.set('columns', params.columns.join(','));
    } else if (typeof params.columns === 'string' && params.columns.trim()) {
      query.set('columns', params.columns.trim());
    }
    if (params.lang) query.set('lang', params.lang);

    const queryString = query.toString();
    const endpoint = queryString ? `/contacts/export?${queryString}` : '/contacts/export';
    const { blob, response } = await apiClient.download(endpoint);

    const disposition = response?.headers?.get?.('Content-Disposition') || '';
    const match = disposition.match(/filename="?([^"]+)"?/i);
    const filename = match?.[1] || `contacts_export_${new Date().toISOString().slice(0, 10)}.csv`;

    return { blob, filename };
  },

  /**
   * Fetch single contact details by ID
   */
  async getContactById(id) {
    const res = await apiClient.get(`/contacts/${id}`);
    return res?.data;
  },

  /**
   * Create a new contact via backend API
   */
  async createContact(contactData) {
    const payload = {
      phone: String(contactData.phone || '').trim(),
      name: String(contactData.name || '').trim(),
    };

    // Attach lookup IDs only if they are positive integers (do not send string names)
    if (contactData.city_id !== undefined && contactData.city_id !== null && contactData.city_id !== '') {
      const cid = Number(contactData.city_id);
      if (Number.isInteger(cid) && cid > 0) {
        payload.city_id = cid;
      }
    }
    if (contactData.source_id !== undefined && contactData.source_id !== null && contactData.source_id !== '') {
      const sid = Number(contactData.source_id);
      if (Number.isInteger(sid) && sid > 0) {
        payload.source_id = sid;
      }
    }
    if (contactData.activity_type_id !== undefined && contactData.activity_type_id !== null && contactData.activity_type_id !== '') {
      const aid = Number(contactData.activity_type_id);
      if (Number.isInteger(aid) && aid > 0) {
        payload.activity_type_id = aid;
      }
    }

    const res = await apiClient.post('/contacts', payload);
    return res?.data;
  },

  /**
   * Update an existing contact via backend API
   */
  async updateContact(id, updates) {
    const payload = {};

    if (updates.phone !== undefined) {
      payload.phone = String(updates.phone).trim();
    }
    if (updates.name !== undefined) {
      payload.name = String(updates.name).trim();
    }
    if (updates.city_id !== undefined) {
      if (updates.city_id === null || updates.city_id === '') {
        payload.city_id = null;
      } else {
        const cid = Number(updates.city_id);
        if (Number.isInteger(cid) && cid > 0) {
          payload.city_id = cid;
        }
      }
    }
    if (updates.source_id !== undefined) {
      if (updates.source_id === null || updates.source_id === '') {
        payload.source_id = null;
      } else {
        const sid = Number(updates.source_id);
        if (Number.isInteger(sid) && sid > 0) {
          payload.source_id = sid;
        }
      }
    }
    if (updates.activity_type_id !== undefined) {
      if (updates.activity_type_id === null || updates.activity_type_id === '') {
        payload.activity_type_id = null;
      } else {
        const aid = Number(updates.activity_type_id);
        if (Number.isInteger(aid) && aid > 0) {
          payload.activity_type_id = aid;
        }
      }
    }

    const res = await apiClient.put(`/contacts/${id}`, payload);
    return res?.data;
  },

  /**
   * Delete a contact by ID via backend API
   */
  async deleteContact(id) {
    return apiClient.delete(`/contacts/${id}`);
  },

  /**
   * Fetch lookup: cities
   */
  async getCities() {
    const res = await apiClient.get('/cities');
    return res?.data || [];
  },

  /**
   * Fetch lookup: sources
   */
  async getSources() {
    const res = await apiClient.get('/sources');
    return res?.data || [];
  },

  /**
   * Fetch lookup: activity types
   */
  async getActivityTypes() {
    const res = await apiClient.get('/activity-types');
    return res?.data || [];
  },

  /**
   * Import contacts from a file via backend streaming pipeline.
   * Sends multipart/form-data POST to POST /api/import.
   *
   * @param {File} file - The File object selected by the user.
   * @param {Object} options - { delimiter, hasHeader, source_id }
   * @param {Function} [onProgress] - Optional callback(percent:number) for simulated progress.
   * @returns {Promise<Object>} Import statistics: { batchId, totalRows, successful, duplicates, failed, errorsSample }
   */
  async importContactsFromFile(file, options = {}, onProgress) {
    const formData = new FormData();
    formData.append('file', file, file.name);

    if (options.delimiter !== undefined) {
      formData.append('delimiter', options.delimiter);
    }
    if (options.hasHeader !== undefined) {
      formData.append('hasHeader', String(options.hasHeader));
    }
    if (options.source_id) {
      formData.append('source_id', String(options.source_id));
    }

    // Simulated progress ticks while waiting for server response
    let progressInterval = null;
    let currentProgress = 10;
    if (typeof onProgress === 'function') {
      onProgress(currentProgress);
      progressInterval = setInterval(() => {
        currentProgress = Math.min(currentProgress + 15, 85);
        onProgress(currentProgress);
      }, 400);
    }

    try {
      const res = await apiClient.upload('/contacts/import', formData);
      if (typeof onProgress === 'function') onProgress(100);
      return res?.data;
    } finally {
      if (progressInterval) clearInterval(progressInterval);
    }
  },

  /**
   * Load custom columns from session cache
   */
  getSessionColumns() {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_COLUMNS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  /**
   * Save custom columns to session cache
   */
  saveSessionColumns(columns) {
    try {
      sessionStorage.setItem(SESSION_STORAGE_COLUMNS_KEY, JSON.stringify(columns));
    } catch (e) {
      console.warn('[recordsService] Failed to save session columns:', e);
    }
  },

  /**
   * Legacy session storage helper (retained for backward compatibility)
   */
  getSessionRecords() {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_RECORDS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  /**
   * Legacy session storage helper (retained for backward compatibility)
   */
  saveSessionRecords(records) {
    try {
      sessionStorage.setItem(SESSION_STORAGE_RECORDS_KEY, JSON.stringify(records));
    } catch (e) {
      console.warn('[recordsService] Failed to save session records:', e);
    }
  },

  /**
   * Export records array to a formatted CSV blob with UTF-8 BOM
   */
  generateCsvBlob(records, columns) {
    if (!records || records.length === 0) {
      throw new Error('NO_DATA');
    }

    const headers = columns.map((col) => `"${col.title.replace(/"/g, '""')}"`).join(',');
    const rows = records.map((record, index) => {
      return columns
        .map((col) => {
          let val = '';
          if (col.key === 'seq') {
            val = index + 1;
          } else {
            val = record[col.key] ?? record.customValues?.[col.key] ?? '';
          }
          const cleanVal = String(val).replace(/"/g, '""');
          return `"${cleanVal}"`;
        })
        .join(',');
    });

    // Add UTF-8 BOM (\uFEFF) to ensure Arabic text renders properly in Excel
    const csvContent = '\uFEFF' + [headers, ...rows].join('\r\n');
    return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  },

  /**
   * Trigger browser file download
   */
  triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  /**
   * Safely read sample lines from a file without loading entire large file into RAM
   */
  async readSampleLines(file, maxLines = 5) {
    return new Promise((resolve, reject) => {
      const sliceSize = Math.min(file.size, 64 * 1024); // read only first 64KB
      const reader = new FileReader();
      const blob = file.slice(0, sliceSize);

      reader.onload = (e) => {
        try {
          const text = e.target.result;
          const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
          resolve(lines.slice(0, maxLines));
        } catch (err) {
          reject(err);
        }
      };

      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob, 'utf-8');
    });
  },
};

export default recordsService;
