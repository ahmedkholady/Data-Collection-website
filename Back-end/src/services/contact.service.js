import { query, getPool } from '../db/index.js';
import { normalizePhone, normalizeName } from '../utils/normalize.js';
import { AppError, BadRequestError, NotFoundError } from '../utils/errors.js';

let cachedManualBatchId = null;

/**
 * Retrieves or creates a default import batch for manual entries.
 * Necessary because import_batch_id has a NOT NULL constraint on contacts.
 */
async function getOrCreateManualBatchId() {
  if (cachedManualBatchId) {
    return cachedManualBatchId;
  }

  const checkRes = await query(
    `SELECT id FROM import_batches WHERE file_name = 'MANUAL_ENTRY' LIMIT 1`
  );

  if (checkRes.rows.length > 0) {
    cachedManualBatchId = checkRes.rows[0].id;
    return cachedManualBatchId;
  }

  const createRes = await query(
    `INSERT INTO import_batches (file_name, status, total_rows, success_count)
     VALUES ('MANUAL_ENTRY', 'completed', 0, 0)
     RETURNING id`
  );

  cachedManualBatchId = createRes.rows[0].id;
  return cachedManualBatchId;
}

/**
 * Task 1: Create a single contact record
 */
export async function createContact({
  phone,
  name,
  city_id = null,
  source_id = null,
  activity_type_id = null,
}) {
  const original_phone = phone.trim();
  const normalized_phone = normalizePhone(original_phone);
  const contactName = name.trim();
  const name_normalized = normalizeName(contactName);

  if (!normalized_phone) {
    throw new BadRequestError('رقم الهاتف غير صالح بعد التنقية');
  }

  if (!name_normalized) {
    throw new BadRequestError('الاسم غير صالح بعد التنقية');
  }

  const import_batch_id = await getOrCreateManualBatchId();

  const insertSql = `
    INSERT INTO contacts (
      original_phone,
      normalized_phone,
      name,
      name_normalized,
      city_id,
      source_id,
      activity_type_id,
      import_batch_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, original_phone, normalized_phone, name, name_normalized,
              city_id, source_id, activity_type_id, import_batch_id, dedup_hash, created_at;
  `;

  const values = [
    original_phone,
    normalized_phone,
    contactName,
    name_normalized,
    city_id || null,
    source_id || null,
    activity_type_id || null,
    import_batch_id,
  ];

  try {
    const result = await query(insertSql, values);
    return result.rows[0];
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('هذا السجل مسجل مسبقاً بنفس الرقم والاسم والمصدر', 409);
    }
    if (err.code === '23503') {
      throw new BadRequestError('المدينة أو المصدر أو نوع النشاط المختار غير صحيح');
    }
    throw err;
  }
}

/**
 * Shared filter and sort builder used by both paginated listing (getContacts)
 * and unpaginated streaming export (streamContactsExport) so both always match.
 */
export function buildContactsQueryParts({
  search,
  city_id,
  source_id,
  activity_type_id,
  sortBy = 'created_at',
  sortOrder = 'DESC',
} = {}) {
  const conditions = [];
  const values = [];
  let paramIndex = 1;

  if (search && String(search).trim()) {
    const trimmedSearch = String(search).trim();
    const normalizedSearchName = normalizeName(trimmedSearch);
    const normalizedSearchPhone = normalizePhone(trimmedSearch);

    const searchClauses = [];

    if (normalizedSearchName) {
      searchClauses.push(`contacts.name_normalized LIKE $${paramIndex}`);
      values.push(`%${normalizedSearchName}%`);
      paramIndex++;
    }

    if (normalizedSearchPhone) {
      searchClauses.push(`contacts.normalized_phone LIKE $${paramIndex}`);
      values.push(`%${normalizedSearchPhone}%`);
      paramIndex++;
    }

    if (searchClauses.length > 0) {
      conditions.push(`(${searchClauses.join(' OR ')})`);
    }
  }

  if (city_id) {
    conditions.push(`contacts.city_id = $${paramIndex}`);
    values.push(city_id);
    paramIndex++;
  }

  if (source_id) {
    conditions.push(`contacts.source_id = $${paramIndex}`);
    values.push(source_id);
    paramIndex++;
  }

  if (activity_type_id) {
    conditions.push(`contacts.activity_type_id = $${paramIndex}`);
    values.push(activity_type_id);
    paramIndex++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const allowedSortColumns = {
    created_at: 'contacts.created_at',
    name: 'contacts.name',
    normalized_phone: 'contacts.normalized_phone',
    id: 'contacts.id',
  };
  const safeSortColumn = allowedSortColumns[sortBy] || 'contacts.created_at';
  const safeSortOrder = String(sortOrder).toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
  const orderByClause =
    safeSortColumn === 'contacts.id'
      ? `ORDER BY contacts.id ${safeSortOrder}`
      : `ORDER BY ${safeSortColumn} ${safeSortOrder}, contacts.id ${safeSortOrder}`;

  return {
    whereClause,
    orderByClause,
    values,
    nextParamIndex: paramIndex,
  };
}

/**
 * Task 2, 4, 5: Get paginated list of contacts with search and filters
 */
export async function getContacts({
  page = 1,
  limit = 50,
  search,
  city_id,
  source_id,
  activity_type_id,
  sortBy = 'created_at',
  sortOrder = 'DESC',
}) {
  const { whereClause, orderByClause, values, nextParamIndex } = buildContactsQueryParts({
    search,
    city_id,
    source_id,
    activity_type_id,
    sortBy,
    sortOrder,
  });

  const offset = (page - 1) * limit;

  const sql = `
    SELECT
      contacts.id,
      contacts.original_phone,
      contacts.normalized_phone,
      contacts.name,
      contacts.name_normalized,
      contacts.city_id,
      c.name AS city_name,
      contacts.source_id,
      s.name AS source_name,
      contacts.activity_type_id,
      a.name AS activity_type_name,
      contacts.import_batch_id,
      contacts.created_at,
      COUNT(*) OVER() AS full_count
    FROM contacts
    LEFT JOIN cities c ON contacts.city_id = c.id
    LEFT JOIN sources s ON contacts.source_id = s.id
    LEFT JOIN activity_types a ON contacts.activity_type_id = a.id
    ${whereClause}
    ${orderByClause}
    LIMIT $${nextParamIndex} OFFSET $${nextParamIndex + 1}
  `;

  values.push(limit, offset);

  const result = await query(sql, values);

  if (result.rows.length === 0) {
    return {
      data: [],
      pagination: {
        total: 0,
        page,
        limit,
        totalPages: 0,
      },
    };
  }

  const total = parseInt(result.rows[0].full_count, 10);
  const totalPages = Math.ceil(total / limit);

  const data = result.rows.map(({ full_count, ...contact }) => contact);

  return {
    data,
    pagination: {
      total,
      page,
      limit,
      totalPages,
    },
  };
}

/**
 * Task 2: Get a single contact details by ID
 */
export async function getContactById(id) {
  const sql = `
    SELECT
      contacts.id,
      contacts.original_phone,
      contacts.normalized_phone,
      contacts.name,
      contacts.name_normalized,
      contacts.city_id,
      c.name AS city_name,
      contacts.source_id,
      s.name AS source_name,
      contacts.activity_type_id,
      a.name AS activity_type_name,
      contacts.import_batch_id,
      contacts.created_at
    FROM contacts
    LEFT JOIN cities c ON contacts.city_id = c.id
    LEFT JOIN sources s ON contacts.source_id = s.id
    LEFT JOIN activity_types a ON contacts.activity_type_id = a.id
    WHERE contacts.id = $1
    LIMIT 1;
  `;

  const result = await query(sql, [id]);

  if (result.rows.length === 0) {
    throw new NotFoundError('جهة الاتصال غير موجودة');
  }

  return result.rows[0];
}

/**
 * Task 3: Update an existing contact record
 */
export async function updateContact(id, updates) {
  // First ensure contact exists
  await getContactById(id);

  const setClauses = [];
  const values = [];
  let paramIndex = 1;

  if (updates.phone !== undefined) {
    const original_phone = updates.phone.trim();
    const normalized_phone = normalizePhone(original_phone);
    if (!normalized_phone) {
      throw new BadRequestError('رقم الهاتف الجديد غير صالح بعد التنقية');
    }
    setClauses.push(`original_phone = $${paramIndex}`);
    values.push(original_phone);
    paramIndex++;

    setClauses.push(`normalized_phone = $${paramIndex}`);
    values.push(normalized_phone);
    paramIndex++;
  }

  if (updates.name !== undefined) {
    const contactName = updates.name.trim();
    const name_normalized = normalizeName(contactName);
    if (!name_normalized) {
      throw new BadRequestError('الاسم الجديد غير صالح بعد التنقية');
    }
    setClauses.push(`name = $${paramIndex}`);
    values.push(contactName);
    paramIndex++;

    setClauses.push(`name_normalized = $${paramIndex}`);
    values.push(name_normalized);
    paramIndex++;
  }

  if (updates.city_id !== undefined) {
    setClauses.push(`city_id = $${paramIndex}`);
    values.push(updates.city_id || null);
    paramIndex++;
  }

  if (updates.source_id !== undefined) {
    setClauses.push(`source_id = $${paramIndex}`);
    values.push(updates.source_id || null);
    paramIndex++;
  }

  if (updates.activity_type_id !== undefined) {
    setClauses.push(`activity_type_id = $${paramIndex}`);
    values.push(updates.activity_type_id || null);
    paramIndex++;
  }

  if (setClauses.length === 0) {
    throw new BadRequestError('لم يتم تقديم أي حقول لتحديثها');
  }

  values.push(id);
  const sql = `
    UPDATE contacts
    SET ${setClauses.join(', ')}
    WHERE id = $${paramIndex}
    RETURNING id, original_phone, normalized_phone, name, name_normalized,
              city_id, source_id, activity_type_id, import_batch_id, dedup_hash, created_at;
  `;

  try {
    const result = await query(sql, values);
    return result.rows[0];
  } catch (err) {
    if (err.code === '23505') {
      throw new AppError('تعديل البيانات يتعارض مع سجل آخر مسجل مسبقاً بنفس الرقم والاسم والمصدر', 409);
    }
    if (err.code === '23503') {
      throw new BadRequestError('المدينة أو المصدر أو نوع النشاط المختار غير صحيح');
    }
    throw err;
  }
}

/**
 * Task 3: Delete a contact record by ID
 */
export async function deleteContact(id) {
  const sql = `DELETE FROM contacts WHERE id = $1 RETURNING id;`;
  const result = await query(sql, [id]);

  if (result.rows.length === 0) {
    throw new NotFoundError('جهة الاتصال غير موجودة أو تم حذفها مسبقاً');
  }

  return { id: result.rows[0].id };
}

const EXPORT_COLUMN_DEFS = {
  seq: { ar: '#', en: '#' },
  phone: { ar: 'رقم الهاتف', en: 'Phone Number' },
  name: { ar: 'اسم العميل', en: 'Client Name' },
  source: { ar: 'مصدر البيانات', en: 'Data Source' },
  city: { ar: 'المدينة', en: 'City' },
  activity: { ar: 'نوع النشاط', en: 'Activity Type' },
  created_at: { ar: 'تاريخ الإضافة', en: 'Created At' },
};

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  return `"${str.replace(/"/g, '""')}"`;
}

function resolveExportColumns(columnsParam, lang = 'ar') {
  const defaultKeys = ['seq', 'phone', 'name', 'source', 'city', 'activity'];
  const requested = columnsParam
    ? String(columnsParam)
        .split(',')
        .map((c) => c.trim())
        .filter((c) => Boolean(EXPORT_COLUMN_DEFS[c]))
    : defaultKeys;

  const keys = requested.length > 0 ? requested : defaultKeys;
  const safeLang = lang === 'en' ? 'en' : 'ar';

  return keys.map((key) => ({
    key,
    title: EXPORT_COLUMN_DEFS[key][safeLang],
  }));
}

function formatContactCsvRow(row, seqNumber, columns) {
  return columns
    .map((col) => {
      let val = '';
      if (col.key === 'seq') {
        val = seqNumber;
      } else if (col.key === 'phone') {
        val = row.original_phone || row.normalized_phone || '';
      } else if (col.key === 'name') {
        val = row.name || '';
      } else if (col.key === 'source') {
        val = row.source_name || '—';
      } else if (col.key === 'city') {
        val = row.city_name || '—';
      } else if (col.key === 'activity') {
        val = row.activity_type_name || '—';
      } else if (col.key === 'created_at') {
        val = row.created_at ? new Date(row.created_at).toISOString() : '';
      }
      return escapeCsvCell(val);
    })
    .join(',');
}

/**
 * Streams ALL matching contacts as UTF-8 BOM CSV without any LIMIT/OFFSET pagination.
 * Uses a PostgreSQL CURSOR when a pooled client is available so large datasets stream in O(1) memory.
 */
export async function streamContactsExport({
  search,
  city_id,
  source_id,
  activity_type_id,
  sortBy = 'created_at',
  sortOrder = 'DESC',
  columns,
  lang = 'ar',
  onChunk,
  batchSize = 1000,
}) {
  const { whereClause, orderByClause, values } = buildContactsQueryParts({
    search,
    city_id,
    source_id,
    activity_type_id,
    sortBy,
    sortOrder,
  });

  const exportCols = resolveExportColumns(columns, lang);
  const headerLine = exportCols.map((c) => escapeCsvCell(c.title)).join(',');
  onChunk('\uFEFF' + headerLine + '\r\n');

  const selectSql = `
    SELECT
      contacts.id,
      contacts.original_phone,
      contacts.normalized_phone,
      contacts.name,
      contacts.city_id,
      c.name AS city_name,
      contacts.source_id,
      s.name AS source_name,
      contacts.activity_type_id,
      a.name AS activity_type_name,
      contacts.created_at
    FROM contacts
    LEFT JOIN cities c ON contacts.city_id = c.id
    LEFT JOIN sources s ON contacts.source_id = s.id
    LEFT JOIN activity_types a ON contacts.activity_type_id = a.id
    ${whereClause}
    ${orderByClause}
  `;

  let exportedCount = 0;
  const pool = getPool();

  if (pool && typeof pool.connect === 'function') {
    const client = await pool.connect();
    try {
      await client.query('BEGIN READ ONLY');
      await client.query(`DECLARE contacts_export_cursor NO SCROLL CURSOR FOR ${selectSql}`, values);

      while (true) {
        const res = await client.query(`FETCH ${Number(batchSize) || 1000} FROM contacts_export_cursor`);
        if (!res.rows || res.rows.length === 0) {
          break;
        }
        const lines = res.rows.map((row) => {
          exportedCount++;
          return formatContactCsvRow(row, exportedCount, exportCols);
        });
        onChunk(lines.join('\r\n') + '\r\n');
      }

      await client.query('CLOSE contacts_export_cursor');
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } else {
    const res = await query(selectSql, values);
    const rows = res.rows || [];
    if (rows.length > 0) {
      const lines = rows.map((row) => {
        exportedCount++;
        return formatContactCsvRow(row, exportedCount, exportCols);
      });
      onChunk(lines.join('\r\n') + '\r\n');
    }
  }

  return { exportedCount };
}

export default {
  createContact,
  getContacts,
  getContactById,
  updateContact,
  deleteContact,
  buildContactsQueryParts,
  streamContactsExport,
};
