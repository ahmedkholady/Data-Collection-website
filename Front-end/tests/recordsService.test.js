import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { recordsService } from '../src/services/recordsService.js';

describe('Frontend recordsService API methods', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  test('getContacts constructs correct URL with query parameters', async () => {
    let requestedUrl = '';
    globalThis.fetch = async (url) => {
      requestedUrl = url;
      return {
        ok: true,
        json: async () => ({ status: 'success', data: [], pagination: { total: 0 } }),
      };
    };

    await recordsService.getContacts({
      page: 2,
      limit: 25,
      search: '010123',
      city_id: 3,
      sortBy: 'name',
      sortOrder: 'asc',
    });

    assert.ok(requestedUrl.includes('/api/contacts'));
    assert.ok(requestedUrl.includes('page=2'));
    assert.ok(requestedUrl.includes('limit=25'));
    assert.ok(requestedUrl.includes('search=010123'));
    assert.ok(requestedUrl.includes('city_id=3'));
    assert.ok(requestedUrl.includes('sortBy=name'));
    assert.ok(requestedUrl.includes('sortOrder=asc'));
  });

  test('getContactById calls /api/contacts/:id', async () => {
    let requestedUrl = '';
    globalThis.fetch = async (url) => {
      requestedUrl = url;
      return {
        ok: true,
        json: async () => ({ status: 'success', data: { id: 42, name: 'سارة' } }),
      };
    };

    const contact = await recordsService.getContactById(42);

    assert.ok(requestedUrl.endsWith('/api/contacts/42'));
    assert.equal(contact.name, 'سارة');
  });

  test('createContact sends POST with valid payload and omits string lookup IDs', async () => {
    let capturedOptions = null;
    let requestedUrl = '';

    globalThis.fetch = async (url, options) => {
      requestedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: { id: 101, phone: '01012345678', name: 'أحمد' },
        }),
      };
    };

    const newContact = await recordsService.createContact({
      phone: ' 01012345678 ',
      name: ' أحمد ',
      city: 'القاهرة', // string - should not be sent as city_id
      city_id: null,
      source_id: 2, // valid integer - should be sent
      customValues: { col_1: 'val' },
    });

    assert.ok(requestedUrl.endsWith('/api/contacts'));
    assert.equal(capturedOptions.method, 'POST');
    const sentBody = JSON.parse(capturedOptions.body);
    assert.equal(sentBody.phone, '01012345678');
    assert.equal(sentBody.name, 'أحمد');
    assert.equal(sentBody.source_id, 2);
    assert.equal(sentBody.city_id, undefined);
    assert.equal(newContact.id, 101);
  });

  test('updateContact sends PUT with updated fields', async () => {
    let capturedOptions = null;
    let requestedUrl = '';

    globalThis.fetch = async (url, options) => {
      requestedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: { id: 15, name: 'محمد' },
        }),
      };
    };

    await recordsService.updateContact(15, {
      name: 'محمد',
      city_id: 1,
    });

    assert.ok(requestedUrl.endsWith('/api/contacts/15'));
    assert.equal(capturedOptions.method, 'PUT');
    const sentBody = JSON.parse(capturedOptions.body);
    assert.equal(sentBody.name, 'محمد');
    assert.equal(sentBody.city_id, 1);
  });

  test('deleteContact sends DELETE to /api/contacts/:id', async () => {
    let capturedOptions = null;
    let requestedUrl = '';

    globalThis.fetch = async (url, options) => {
      requestedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({ status: 'success', message: 'deleted' }),
      };
    };

    await recordsService.deleteContact(99);

    assert.ok(requestedUrl.endsWith('/api/contacts/99'));
    assert.equal(capturedOptions.method, 'DELETE');
  });

  test('lookup endpoints call /cities, /sources, /activity-types and return empty arrays if empty', async () => {
    const urls = [];
    globalThis.fetch = async (url) => {
      urls.push(url);
      return {
        ok: true,
        json: async () => ({ status: 'success', data: [] }),
      };
    };

    const cities = await recordsService.getCities();
    const sources = await recordsService.getSources();
    const activityTypes = await recordsService.getActivityTypes();

    assert.ok(urls.some((u) => u.endsWith('/api/cities')));
    assert.ok(urls.some((u) => u.endsWith('/api/sources')));
    assert.ok(urls.some((u) => u.endsWith('/api/activity-types')));
    assert.deepEqual(cities, []);
    assert.deepEqual(sources, []);
    assert.deepEqual(activityTypes, []);
  });

  test('createContact and updateContact handle all three lookup IDs as integers', async () => {
    let capturedOptions = null;
    globalThis.fetch = async (url, options) => {
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: { id: 200, phone: '01122334455', name: 'كريم', city_id: 3, source_id: 2, activity_type_id: 1 },
        }),
      };
    };

    await recordsService.createContact({
      name: 'كريم',
      phone: '01122334455',
      city_id: 3,
      source_id: 2,
      activity_type_id: 1,
    });

    let body = JSON.parse(capturedOptions.body);
    assert.equal(body.city_id, 3);
    assert.equal(body.source_id, 2);
    assert.equal(body.activity_type_id, 1);

    await recordsService.updateContact(200, {
      city_id: null,
      source_id: 4,
      activity_type_id: null,
    });

    body = JSON.parse(capturedOptions.body);
    assert.equal(body.city_id, null);
    assert.equal(body.source_id, 4);
    assert.equal(body.activity_type_id, null);
  });

  test('importContactsFromFile sends multipart POST to /api/contacts/import', async () => {
    let capturedUrl = '';
    let capturedOptions = null;
    let progressValues = [];

    globalThis.fetch = async (url, options) => {
      capturedUrl = url;
      capturedOptions = options;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: {
            batchId: 42,
            totalRows: 10,
            successful: 8,
            duplicates: 1,
            failed: 1,
            durationMs: 120,
            errorsSample: [],
          },
        }),
      };
    };

    // Mock a File-like object
    const mockFile = new Blob(['phone,name\n01012345678,أحمد'], { type: 'text/csv' });
    mockFile.name = 'contacts.csv';

    const result = await recordsService.importContactsFromFile(
      mockFile,
      { delimiter: ',', hasHeader: true },
      (pct) => progressValues.push(pct)
    );

    assert.ok(capturedUrl.endsWith('/api/contacts/import'));
    assert.equal(capturedOptions.method, 'POST');
    assert.ok(capturedOptions.body instanceof FormData);
    assert.equal(result.batchId, 42);
    assert.equal(result.totalRows, 10);
    assert.equal(result.successful, 8);
    assert.equal(result.duplicates, 1);
    assert.equal(result.failed, 1);
    // Progress callback should have been called at least once
    assert.ok(progressValues.length > 0);
    // Last progress value should be 100
    assert.equal(progressValues[progressValues.length - 1], 100);
  });

  test('checkReadiness returns verified database status from /api/ready', async () => {
    globalThis.fetch = async (url) => {
      assert.ok(url.endsWith('/api/ready'));
      return {
        ok: true,
        json: async () => ({
          status: 'ok',
          database: { ok: true, status: 'connected', latencyMs: 4 },
        }),
      };
    };

    const readiness = await recordsService.checkReadiness();
    assert.equal(readiness.apiOk, true);
    assert.equal(readiness.dbOk, true);
    assert.equal(readiness.dbStatus, 'connected');
    assert.equal(readiness.latencyMs, 4);
  });

  test('getImportHistory calls /api/contacts/import/history and returns array', async () => {
    let capturedUrl = '';
    globalThis.fetch = async (url) => {
      capturedUrl = url;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: [{ batchId: 12, fileName: 'test.csv', successful: 50, failed: 0 }],
        }),
      };
    };

    const history = await recordsService.getImportHistory(15);
    assert.ok(capturedUrl.endsWith('/api/contacts/import/history?limit=15'));
    assert.equal(history.length, 1);
    assert.equal(history[0].batchId, 12);
  });

  test('getContacts preserves pagination metadata for multi-page navigation', async () => {
    let capturedUrl = '';
    globalThis.fetch = async (url) => {
      capturedUrl = url;
      return {
        ok: true,
        json: async () => ({
          status: 'success',
          data: Array.from({ length: 50 }, (_, i) => ({ id: i + 51, name: `Contact ${i + 51}` })),
          pagination: { total: 30150, page: 2, limit: 50, totalPages: 603 },
        }),
      };
    };

    const res = await recordsService.getContacts({ page: 2, limit: 50, search: 'Khobar' });
    assert.ok(capturedUrl.includes('page=2'));
    assert.ok(capturedUrl.includes('limit=50'));
    assert.ok(capturedUrl.includes('search=Khobar'));
    assert.equal(res.data.length, 50);
    assert.equal(res.pagination.total, 30150);
    assert.equal(res.pagination.page, 2);
    assert.equal(res.pagination.totalPages, 603);
  });

  test('exportContactsCsv calls /api/contacts/export with filters and never sends page or limit', async () => {
    let capturedUrl = '';
    globalThis.fetch = async (url) => {
      capturedUrl = url;
      return {
        ok: true,
        headers: { get: () => 'attachment; filename="contacts_export_2026-12-01.csv"' },
        blob: async () => new Blob(['\uFEFF"#","Phone"\r\n'], { type: 'text/csv;charset=utf-8;' }),
      };
    };

    const { blob, filename } = await recordsService.exportContactsCsv({
      page: 2,
      limit: 10,
      search: 'Khobar',
      source_id: 4,
      columns: ['seq', 'phone', 'name'],
      lang: 'en',
    });

    assert.ok(capturedUrl.includes('/api/contacts/export?'));
    assert.ok(capturedUrl.includes('search=Khobar'));
    assert.ok(capturedUrl.includes('source_id=4'));
    assert.ok(capturedUrl.includes('columns=seq%2Cphone%2Cname'));
    assert.ok(!capturedUrl.includes('page='));
    assert.ok(!capturedUrl.includes('limit='));
    assert.equal(filename, 'contacts_export_2026-12-01.csv');
    assert.ok(blob instanceof Blob);
  });
});
