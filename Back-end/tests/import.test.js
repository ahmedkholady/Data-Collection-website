import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import { setPool } from '../src/db/index.js';
import { setAuthOverride } from '../src/middlewares/auth.middleware.js';
import {
  computeDedupHash,
  parseDelimitedLine,
  mapHeaders,
} from '../src/services/import.service.js';

describe('Contact Import API & Processing (Task 4)', () => {
  beforeEach(() => {
    setAuthOverride({ id: '1', username: 'admin', role: 'admin' });
  });
  afterEach(() => {
    setPool(null);
    setAuthOverride(null);
  });

  describe('Unit Parsing & Hashing Utilities', () => {
    test('computeDedupHash matches MD5 formula with and without source_id', () => {
      const hash1 = computeDedupHash('01012345678', 'احمد علي', 2);
      const hash2 = computeDedupHash('01012345678', 'احمد علي', null);
      const hash3 = computeDedupHash('01012345678', 'احمد علي', '');

      assert.equal(hash1.length, 32);
      assert.notEqual(hash1, hash2);
      assert.equal(hash2, hash3);
    });

    test('parseDelimitedLine correctly handles comma, quotes, and pipe delimiters', () => {
      const csvLine = '"01012345678","أحمد, علي","القاهرة"';
      const parsedCsv = parseDelimitedLine(csvLine, ',');
      assert.deepEqual(parsedCsv, ['01012345678', 'أحمد, علي', 'القاهرة']);

      const pipeLine = '01122334455|محمد حسن|الجيزة|عقارات';
      const parsedPipe = parseDelimitedLine(pipeLine, '|');
      assert.deepEqual(parsedPipe, ['01122334455', 'محمد حسن', 'الجيزة', 'عقارات']);
    });

    test('mapHeaders identifies Arabic and English column names', () => {
      const headersAr = ['رقم الهاتف', 'الاسم', 'المحافظة', 'نوع النشاط', 'المصدر'];
      const mapAr = mapHeaders(headersAr);
      assert.equal(mapAr.phoneIdx, 0);
      assert.equal(mapAr.nameIdx, 1);
      assert.equal(mapAr.cityIdx, 2);
      assert.equal(mapAr.activityIdx, 3);
      assert.equal(mapAr.sourceIdx, 4);

      const headersEn = ['Phone', 'Name', 'City'];
      const mapEn = mapHeaders(headersEn);
      assert.equal(mapEn.phoneIdx, 0);
      assert.equal(mapEn.nameIdx, 1);
      assert.equal(mapEn.cityIdx, 2);
    });
  });

  describe('File Validation & Unsupported Formats', () => {
    test('returns 400 when XLSX file is uploaded', async () => {
      const mockPool = {
        query: async () => ({ rows: [] }),
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from('FAKE_EXCEL_BYTES'), 'contacts.xlsx');

      assert.equal(res.status, 400);
      assert.equal(res.body.status, 'error');
      assert.ok(res.body.message.includes('Excel'));
    });

    test('returns 400 for unsupported file extension (e.g. PDF)', async () => {
      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from('PDF content'), 'contacts.pdf');

      assert.equal(res.status, 400);
      assert.equal(res.body.status, 'error');
      assert.ok(res.body.message.includes('غير مدعوم'));
    });

    test('returns 400 for empty file (0 bytes)', async () => {
      const mockPool = {
        query: async () => ({ rows: [] }),
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from(''), 'empty.csv');

      assert.equal(res.status, 400);
      assert.equal(res.body.status, 'error');
      assert.ok(res.body.message.includes('فارغ'));
    });
  });

  describe('Valid CSV & TXT Streaming Imports', () => {
    test('successfully imports a valid small CSV with lookup resolution', async () => {
      const queries = [];
      const mockPool = {
        query: async (sql, values) => {
          queries.push({ sql, values });
          if (sql.includes('SELECT id, name FROM cities')) {
            return { rows: [{ id: 10, name: 'القاهرة' }] };
          }
          if (sql.includes('SELECT id, name FROM sources')) {
            return { rows: [{ id: 20, name: 'واتساب' }] };
          }
          if (sql.includes('SELECT id, name FROM activity_types')) {
            return { rows: [{ id: 30, name: 'عقارات' }] };
          }
          if (sql.includes('INSERT INTO import_batches')) {
            return { rows: [{ id: '101' }] };
          }
          if (sql.includes('INSERT INTO contacts')) {
            // simulate 2 rows inserted
            return { rowCount: 2, rows: [{ id: '1' }, { id: '2' }] };
          }
          if (sql.includes('UPDATE import_batches')) {
            return { rows: [] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const csvContent = [
        'phone,name,city,activity,source',
        '01012345678,أحمد علي,القاهرة,عقارات,واتساب',
        '01198765432,محمد حسن,القاهرة,عقارات,واتساب',
      ].join('\n');

      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from(csvContent, 'utf-8'), 'small_contacts.csv')
        .field('hasHeader', 'true')
        .field('delimiter', ',');

      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.equal(res.body.data.batchId, '101');
      assert.equal(res.body.data.totalRows, 2);
      assert.equal(res.body.data.successful, 2);
      assert.equal(res.body.data.duplicates, 0);
      assert.equal(res.body.data.failed, 0);

      // Verify parameters passed to contacts INSERT
      const contactInsert = queries.find((q) => q.sql.includes('INSERT INTO contacts'));
      assert.ok(contactInsert);
      assert.equal(contactInsert.values[0], '01012345678'); // original_phone
      assert.equal(contactInsert.values[1], '01012345678'); // normalized_phone
      assert.equal(contactInsert.values[2], 'أحمد علي'); // name
      assert.equal(contactInsert.values[3], 'احمد علي'); // name_normalized
      assert.equal(contactInsert.values[4], 10); // city_id resolved from 'القاهرة'
      assert.equal(contactInsert.values[5], 20); // source_id resolved from 'واتساب'
      assert.equal(contactInsert.values[6], 30); // activity_type_id resolved from 'عقارات'
    });

    test('supports TXT import with pipe delimiter and Arabic Indic phone digits', async () => {
      const queries = [];
      const mockPool = {
        query: async (sql, values) => {
          queries.push({ sql, values });
          if (sql.includes('INSERT INTO import_batches')) {
            return { rows: [{ id: '102' }] };
          }
          if (sql.includes('INSERT INTO contacts')) {
            return { rowCount: 1, rows: [{ id: '5' }] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      // Indic digits: ٠١٠١٢٣٤٥٦٧٨ -> 01012345678
      const txtContent = '٠١٠١٢٣٤٥٦٧٨|سارة إبراهيم|الرياض';

      const res = await request(app)
        .post('/api/import') // Testing alias route
        .attach('file', Buffer.from(txtContent, 'utf-8'), 'contacts.txt')
        .field('delimiter', '|')
        .field('hasHeader', 'false');

      assert.equal(res.status, 200);
      assert.equal(res.body.data.successful, 1);
      assert.equal(res.body.data.totalRows, 1);

      const contactInsert = queries.find((q) => q.sql.includes('INSERT INTO contacts'));
      assert.ok(contactInsert);
      assert.equal(contactInsert.values[1], '01012345678'); // normalized Western digits
      assert.equal(contactInsert.values[3], 'ساره ابراهيم'); // normalized Arabic name
    });
  });

  describe('Validation, Duplicates, and Error Handling', () => {
    test('records invalid phone numbers in failed count and import_errors', async () => {
      const queries = [];
      const mockPool = {
        query: async (sql, values) => {
          queries.push({ sql, values });
          if (sql.includes('INSERT INTO import_batches')) {
            return { rows: [{ id: '103' }] };
          }
          if (sql.includes('INSERT INTO contacts')) {
            return { rowCount: 1, rows: [{ id: '1' }] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const csvContent = [
        'phone,name',
        '01012345678,علي حسن',
        'invalid_phone,محمود سالم', // Invalid phone
        '01122334455,', // Missing name
      ].join('\n');

      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from(csvContent, 'utf-8'), 'mixed.csv');

      assert.equal(res.status, 200);
      assert.equal(res.body.data.totalRows, 3);
      assert.equal(res.body.data.successful, 1);
      assert.equal(res.body.data.failed, 2);
      assert.equal(res.body.data.errorsSample.length, 2);

      const errorsInsert = queries.find((q) => q.sql.includes('INSERT INTO import_errors'));
      assert.ok(errorsInsert);
    });

    test('detects intra-batch and database conflict duplicates', async () => {
      const mockPool = {
        query: async (sql) => {
          if (sql.includes('INSERT INTO import_batches')) {
            return { rows: [{ id: '104' }] };
          }
          if (sql.includes('INSERT INTO contacts')) {
            // Out of the 2 sent, database skipped 1 as duplicate via ON CONFLICT DO NOTHING
            return { rowCount: 1, rows: [{ id: '1' }] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const csvContent = [
        'phone,name',
        '01012345678,أحمد علي',
        '01012345678,أحمد علي', // Intra-file duplicate!
        '01299887766,خالد عمر', // Will be skipped by DB
      ].join('\n');

      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from(csvContent, 'utf-8'), 'dups.csv');

      assert.equal(res.status, 200);
      assert.equal(res.body.data.totalRows, 3);
      assert.equal(res.body.data.successful, 1);
      assert.equal(res.body.data.duplicates, 2); // 1 intra-file + 1 database conflict
    });

    test('marks batch failed when database error occurs during batch processing', async () => {
      const queries = [];
      const mockPool = {
        query: async (sql, values) => {
          queries.push({ sql, values });
          if (sql.includes('INSERT INTO import_batches')) {
            return { rows: [{ id: '105' }] };
          }
          if (sql.includes('INSERT INTO contacts')) {
            throw new Error('Connection terminated unexpectedly');
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const csvContent = ['phone,name', '01012345678,أحمد علي'].join('\n');

      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from(csvContent, 'utf-8'), 'fail.csv');

      assert.equal(res.status, 500);
      const updateBatchFailed = queries.find(
        (q) => q.sql.includes('UPDATE import_batches') && q.sql.includes("status = 'failed'")
      );
      assert.ok(updateBatchFailed);
    });
  });

  describe('Direct JSON Records Import', () => {
    test('successfully imports contacts sent as JSON array', async () => {
      const mockPool = {
        query: async (sql) => {
          if (sql.includes('INSERT INTO import_batches')) {
            return { rows: [{ id: '106' }] };
          }
          if (sql.includes('INSERT INTO contacts')) {
            return { rowCount: 2, rows: [{ id: '1' }, { id: '2' }] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app)
        .post('/api/contacts/import')
        .send({
          records: [
            { phone: '01012345678', name: 'سامي' },
            { phone: '01123456789', name: 'ياسر' },
          ],
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.successful, 2);
      assert.equal(res.body.data.totalRows, 2);
    });
  });

  describe('Contact-Export CSV & Saudi Numbers & Import History', () => {
    test('mapHeaders skips Phone Label columns and selects Phone Value columns', () => {
      const headers = ['Labels', 'First name', 'Phone 1 - Label', 'Phone 1 - Value', 'Phone 2 - Label', 'Phone 2 - Value'];
      const mapping = mapHeaders(headers);
      assert.equal(mapping.nameIdx, 1);
      assert.equal(mapping.phoneIdx, 3);
      assert.deepEqual(mapping.phoneIndices, [3, 5]);
    });

    test('imports Google Contacts style CSV with First name, Phone 1 - Label, Phone 1 - Value and Saudi 966 numbers', async () => {
      let insertedValues = [];
      const mockPool = {
        query: async (sql, values) => {
          if (sql.includes('SELECT id, name FROM')) {
            return { rows: [] };
          }
          if (sql.includes('INSERT INTO import_batches')) {
            return { rows: [{ id: '201' }] };
          }
          if (sql.includes('INSERT INTO contacts')) {
            insertedValues = values;
            return { rowCount: 2, rows: [{ id: '1' }, { id: '2' }] };
          }
          return { rows: [] };
        },
        end: async () => {},
      };
      setPool(mockPool);

      const csvContent = [
        'Labels,First name,Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value',
        'مطاعم,Station Day Khobar,Mobile,966500041499,,',
        'مقاهي,Roastery Alkhobar,Mobile,,Work,+966551234567 ::: 966551234567',
      ].join('\n');

      const res = await request(app)
        .post('/api/contacts/import')
        .attach('file', Buffer.from(csvContent, 'utf-8'), 'eastern_province.csv')
        .field('hasHeader', 'true')
        .field('delimiter', ',');

      assert.equal(res.status, 200);
      assert.equal(res.body.data.totalRows, 2);
      assert.equal(res.body.data.successful, 2);
      assert.equal(res.body.data.failed, 0);
      // Row 1: original_phone=966500041499, normalized_phone=0500041499, name=Station Day Khobar
      assert.equal(insertedValues[0], '966500041499');
      assert.equal(insertedValues[1], '0500041499');
      assert.equal(insertedValues[2], 'Station Day Khobar');
      // Row 2: fallback to Phone 2 - Value with ":::" split
      assert.equal(insertedValues[8], '+966551234567');
      assert.equal(insertedValues[9], '0551234567');
      assert.equal(insertedValues[10], 'Roastery Alkhobar');
    });

    test('GET /api/contacts/import/history returns recent import batches', async () => {
      const mockPool = {
        query: async () => ({
          rows: [
            {
              id: '55',
              file_name: 'sheet1.csv',
              uploaded_by: '1',
              total_rows: 100,
              success_count: 95,
              failed_count: 2,
              duplicate_count: 3,
              status: 'completed',
              started_at: '2026-12-01T10:00:00Z',
              completed_at: '2026-12-01T10:00:05Z',
              created_at: '2026-12-01T10:00:00Z',
            },
          ],
        }),
        end: async () => {},
      };
      setPool(mockPool);

      const res = await request(app).get('/api/contacts/import/history?limit=10');
      assert.equal(res.status, 200);
      assert.equal(res.body.status, 'success');
      assert.equal(res.body.data.length, 1);
      assert.equal(res.body.data[0].batchId, '55');
      assert.equal(res.body.data[0].fileName, 'sheet1.csv');
      assert.equal(res.body.data[0].successful, 95);
      assert.equal(res.body.data[0].failed, 2);
    });
  });
});
