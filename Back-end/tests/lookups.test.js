import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { setPool } from '../src/db/index.js';
import { setAuthOverride } from '../src/middlewares/auth.middleware.js';

describe('Lookup APIs', () => {
  beforeEach(() => {
    setAuthOverride({ id: '1', username: 'admin', role: 'admin' });
  });

  afterEach(() => {
    setPool(null);
    setAuthOverride(null);
  });

  describe('GET /api/cities', () => {
    test('returns 200 and list of cities when query succeeds', async () => {
      const mockCities = [
        { id: 1, name: 'القاهرة' },
        { id: 2, name: 'الجيزة' },
        { id: 3, name: 'الإسكندرية' },
      ];

      const mockPool = {
        query: async (sql) => {
          assert.ok(sql.includes('FROM cities'));
          assert.ok(sql.includes('id, name'));
          return { rows: mockCities };
        },
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/cities');

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.deepEqual(res.body.data, mockCities);
    });

    test('returns 200 and empty array when cities table is empty', async () => {
      const mockPool = {
        query: async () => ({ rows: [] }),
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/cities');

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.deepEqual(res.body.data, []);
    });

    test('returns 500 when database query fails', async () => {
      const mockPool = {
        query: async () => {
          throw new Error('Database connection failed');
        },
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/cities');

      assert.equal(res.status, 500);
      assert.equal(res.body.status, 'error');
    });
  });

  describe('GET /api/sources', () => {
    test('returns 200 and list of sources when query succeeds', async () => {
      const mockSources = [
        { id: 1, name: 'Google Maps' },
        { id: 2, name: 'WhatsApp' },
        { id: 3, name: 'Manual' },
      ];

      const mockPool = {
        query: async (sql) => {
          assert.ok(sql.includes('FROM sources'));
          assert.ok(sql.includes('id, name'));
          return { rows: mockSources };
        },
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/sources');

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.deepEqual(res.body.data, mockSources);
    });

    test('returns 200 and empty array when sources table is empty', async () => {
      const mockPool = {
        query: async () => ({ rows: [] }),
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/sources');

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.deepEqual(res.body.data, []);
    });

    test('returns 500 when database query fails', async () => {
      const mockPool = {
        query: async () => {
          throw new Error('Database query timeout');
        },
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/sources');

      assert.equal(res.status, 500);
      assert.equal(res.body.status, 'error');
    });
  });

  describe('GET /api/activity-types', () => {
    test('returns 200 and list of activity types when query succeeds', async () => {
      const mockActivities = [
        { id: 1, name: 'مطاعم وكافيهات' },
        { id: 2, name: 'عقارات ومقاولات' },
        { id: 3, name: 'تجارة تجزئة' },
      ];

      const mockPool = {
        query: async (sql) => {
          assert.ok(sql.includes('FROM activity_types'));
          assert.ok(sql.includes('id, name'));
          return { rows: mockActivities };
        },
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/activity-types');

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.deepEqual(res.body.data, mockActivities);
    });

    test('returns 200 and empty array when activity_types table is empty', async () => {
      const mockPool = {
        query: async () => ({ rows: [] }),
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/activity-types');

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.deepEqual(res.body.data, []);
    });

    test('returns 500 when database query fails', async () => {
      const mockPool = {
        query: async () => {
          throw new Error('Database relation error');
        },
        end: async () => {},
      };

      setPool(mockPool);

      const res = await request(app).get('/api/activity-types');

      assert.equal(res.status, 500);
      assert.equal(res.body.status, 'error');
    });
  });
});
