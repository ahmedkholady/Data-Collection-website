import fs from 'node:fs';
import readline from 'node:readline';
import crypto from 'node:crypto';
import { query } from '../db/index.js';
import { normalizePhone, normalizeName } from '../utils/normalize.js';
import { BadRequestError } from '../utils/errors.js';

export const SUPPORTED_EXTENSIONS = ['csv', 'txt'];
export const UNSUPPORTED_SPREADSHEET_EXTENSIONS = ['xlsx', 'xls'];

/**
 * Computes MD5 dedup_hash matching the PostgreSQL generated column:
 * md5(normalized_phone || '|' || name_normalized || '|' || COALESCE(source_id::text, ''))
 */
export function computeDedupHash(normalizedPhone, nameNormalized, sourceId) {
  const sourcePart =
    sourceId !== null && sourceId !== undefined && sourceId !== '' ? String(sourceId) : '';
  const str = `${normalizedPhone}|${nameNormalized}|${sourcePart}`;
  return crypto.createHash('md5').update(str).digest('hex');
}

/**
 * Parses a single delimited line respecting double-quoted fields and escaped quotes
 */
export function parseDelimitedLine(line, delimiter = ',') {
  if (!line || typeof line !== 'string') return [];
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

/**
 * Maps column headers to contact fields based on Arabic & English keywords.
 * Supports standard contact-export CSVs (e.g. "First name", "Phone 1 - Label", "Phone 1 - Value").
 */
export function mapHeaders(headers) {
  const mapping = {
    phoneIdx: -1,
    phoneIndices: [],
    nameIdx: -1,
    middleNameIdx: -1,
    lastNameIdx: -1,
    cityIdx: -1,
    sourceIdx: -1,
    activityIdx: -1,
  };

  const phoneValueMatches = [];
  const phoneOtherMatches = [];

  headers.forEach((h, idx) => {
    const clean = String(h || '').toLowerCase().replace(/["'\s_-]/g, '');
    if (!clean) return;

    // 1. Phone columns: exclude label/type/note metadata columns (e.g. "Phone 1 - Label")
    const isPhoneKeyword = /(phone|mobile|tel|whatsapp|هاتف|جوال|موبايل|تليفون|رقم)/i.test(clean);
    const isPhoneMetadata = /(label|type|note|تسمية|ملاحظة)/i.test(clean);

    if (isPhoneKeyword && !isPhoneMetadata) {
      if (/value|قيمة|number|mobile|cell/i.test(clean)) {
        phoneValueMatches.push(idx);
      } else {
        phoneOtherMatches.push(idx);
      }
      return;
    }

    // 2. Name columns: avoid phonetic/file-as columns
    const isIgnoredName = /(phonetic|fileas|nickname|صوتي)/i.test(clean);
    if (!isIgnoredName) {
      if (
        mapping.nameIdx === -1 &&
        /^(name|fullname|displayname|clientname|الاسم|اسم|اسمالعميل|العميل)$/i.test(clean)
      ) {
        mapping.nameIdx = idx;
        return;
      }
      if (
        mapping.nameIdx === -1 &&
        /(firstname|givenname|الاسمالاول|اسماول)/i.test(clean)
      ) {
        mapping.nameIdx = idx;
        return;
      }
      if (mapping.middleNameIdx === -1 && /(middlename|additionalname|الاسمالاوسط)/i.test(clean)) {
        mapping.middleNameIdx = idx;
        return;
      }
      if (mapping.lastNameIdx === -1 && /(lastname|familyname|surname|اسمالاخير|اسمالعائلة)/i.test(clean)) {
        mapping.lastNameIdx = idx;
        return;
      }
      if (mapping.nameIdx === -1 && /(name|اسم|عميل)/i.test(clean)) {
        mapping.nameIdx = idx;
        return;
      }
    }

    if (mapping.cityIdx === -1 && /(city|مدينة|محافظة|منطقة)/i.test(clean)) {
      mapping.cityIdx = idx;
    } else if (mapping.sourceIdx === -1 && /(source|مصدر)/i.test(clean)) {
      mapping.sourceIdx = idx;
    } else if (mapping.activityIdx === -1 && /(activity|نشاط|مهنة|نوع)/i.test(clean)) {
      mapping.activityIdx = idx;
    }
  });

  mapping.phoneIndices = [...phoneValueMatches, ...phoneOtherMatches];
  if (mapping.phoneIndices.length > 0) {
    mapping.phoneIdx = mapping.phoneIndices[0];
  }

  // Fallbacks if not recognized by header name
  if (mapping.phoneIdx === -1) {
    mapping.phoneIdx = 0;
    mapping.phoneIndices = [0];
  }
  if (mapping.nameIdx === -1 && headers.length > 1) mapping.nameIdx = 1;
  if (mapping.cityIdx === -1 && headers.length > 2) mapping.cityIdx = 2;
  if (mapping.activityIdx === -1 && headers.length > 3) mapping.activityIdx = 3;
  if (mapping.sourceIdx === -1 && headers.length > 4) mapping.sourceIdx = 4;

  return mapping;
}

/**
 * Extracts the best phone candidate from a parsed CSV row,
 * supporting multiple phone columns (e.g. Phone 1 - Value, Phone 2 - Value)
 * and Google Contacts multi-value ":::" separator.
 */
function extractPhoneCandidate(parts, headerMapping) {
  const indices =
    Array.isArray(headerMapping.phoneIndices) && headerMapping.phoneIndices.length > 0
      ? headerMapping.phoneIndices
      : [headerMapping.phoneIdx];

  let firstNonEmpty = '';

  for (const idx of indices) {
    const cell = (parts[idx] || '').trim();
    if (!cell) continue;

    const candidates = cell.includes(':::')
      ? cell.split(':::').map((c) => c.trim()).filter(Boolean)
      : [cell];

    for (const candidate of candidates) {
      if (!firstNonEmpty) firstNonEmpty = candidate;
      const norm = normalizePhone(candidate);
      if (norm && norm.length >= 6 && norm.length <= 15) {
        return candidate;
      }
    }
  }

  return firstNonEmpty;
}

/**
 * Extracts the contact name from a parsed CSV row,
 * combining First/Middle/Last name columns when applicable.
 */
function extractNameCandidate(parts, headerMapping) {
  const primary = (parts[headerMapping.nameIdx] || '').trim();
  const extraParts = [];
  if (headerMapping.middleNameIdx >= 0) {
    const mid = (parts[headerMapping.middleNameIdx] || '').trim();
    if (mid) extraParts.push(mid);
  }
  if (headerMapping.lastNameIdx >= 0) {
    const last = (parts[headerMapping.lastNameIdx] || '').trim();
    if (last) extraParts.push(last);
  }

  if (primary && extraParts.length > 0) {
    return `${primary} ${extraParts.join(' ')}`.trim();
  }
  return primary || extraParts.join(' ').trim();
}

/**
 * Pre-fetches lookup tables (cities, sources, activity_types) for fast O(1) in-memory resolution
 */
async function loadLookupCaches() {
  try {
    const [citiesRes, sourcesRes, activitiesRes] = await Promise.all([
      query('SELECT id, name FROM cities'),
      query('SELECT id, name FROM sources'),
      query('SELECT id, name FROM activity_types'),
    ]);

    const cityMap = new Map();
    (citiesRes.rows || []).forEach((r) => {
      cityMap.set(String(r.id), r.id);
      cityMap.set(normalizeName(r.name), r.id);
    });

    const sourceMap = new Map();
    (sourcesRes.rows || []).forEach((r) => {
      sourceMap.set(String(r.id), r.id);
      sourceMap.set(normalizeName(r.name), r.id);
    });

    const activityMap = new Map();
    (activitiesRes.rows || []).forEach((r) => {
      activityMap.set(String(r.id), r.id);
      activityMap.set(normalizeName(r.name), r.id);
    });

    return { cityMap, sourceMap, activityMap };
  } catch {
    // If lookup tables don't exist yet or query fails, return empty maps
    return {
      cityMap: new Map(),
      sourceMap: new Map(),
      activityMap: new Map(),
    };
  }
}

/**
 * Inserts a batch of contact records using multi-row INSERT with ON CONFLICT (dedup_hash) DO NOTHING
 */
async function flushContactsBatch(batch, importBatchId) {
  if (!batch || batch.length === 0) return { inserted: 0, duplicates: 0 };

  const values = [];
  const valueClauses = [];

  batch.forEach((row, i) => {
    const offset = i * 8;
    valueClauses.push(
      `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4}, $${offset + 5}, $${offset + 6}, $${offset + 7}, $${offset + 8})`
    );
    values.push(
      row.original_phone,
      row.normalized_phone,
      row.name,
      row.name_normalized,
      row.city_id,
      row.source_id,
      row.activity_type_id,
      importBatchId
    );
  });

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
    ) VALUES ${valueClauses.join(', ')}
    ON CONFLICT (dedup_hash) DO NOTHING
    RETURNING id;
  `;

  const result = await query(insertSql, values);
  const insertedCount = result?.rowCount ?? (result?.rows ? result.rows.length : 0);
  const duplicateCount = Math.max(0, batch.length - insertedCount);

  return {
    inserted: insertedCount,
    duplicates: duplicateCount,
  };
}

/**
 * Inserts a batch of validation errors into import_errors
 */
async function flushErrorsBatch(errors, importBatchId) {
  if (!errors || errors.length === 0) return;

  const values = [];
  const valueClauses = [];

  errors.forEach((err, i) => {
    const offset = i * 4;
    valueClauses.push(`($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4})`);
    values.push(
      importBatchId,
      err.row_number,
      JSON.stringify(err.raw_data || {}),
      err.error_reason
    );
  });

  const insertSql = `
    INSERT INTO import_errors (
      import_batch_id,
      row_number,
      raw_data,
      error_reason
    ) VALUES ${valueClauses.join(', ')};
  `;

  try {
    await query(insertSql, values);
  } catch (err) {
    console.warn('[import.service] Failed to record batch errors into import_errors:', err.message);
  }
}

/**
 * Main streaming import pipeline for CSV & TXT files
 */
export async function importContactsStream({
  filePath,
  fileName,
  fileSize,
  delimiter = ',',
  hasHeader = true,
  defaultSourceId = null,
  batchSize = 500,
  uploadedBy = null,
}) {
  const startTime = Date.now();

  // 1. Validate file extension
  const ext = (fileName || '').split('.').pop().toLowerCase();
  if (UNSUPPORTED_SPREADSHEET_EXTENSIONS.includes(ext)) {
    throw new BadRequestError(
      'ملفات Excel (.xlsx, .xls) غير مدعومة حالياً للاستيراد المباشر بدون مكتبات خارجية؛ يرجى حفظ الملف كـ CSV أو TXT وإعادة المحاولة.'
    );
  }

  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new BadRequestError(
      `نوع الملف (${ext}) غير مدعوم. الأنواع المدعومة حالياً هي: CSV, TXT`
    );
  }

  if (fileSize !== undefined && fileSize === 0) {
    throw new BadRequestError('الملف فارغ ولا يحتوي على أي بيانات');
  }

  // 2. Pre-load lookups
  const { cityMap, sourceMap, activityMap } = await loadLookupCaches();

  // 3. Create entry in import_batches table (recording uploaded_by user if authenticated)
  let importBatchId = null;
  try {
    const batchRes = await query(
      `INSERT INTO import_batches (file_name, uploaded_by, status, started_at)
       VALUES ($1, $2, 'processing', now())
       RETURNING id;`,
      [fileName || 'imported_file.csv', uploadedBy || null]
    );
    importBatchId = batchRes.rows[0].id;
  } catch (err) {
    throw new Error(`فشل إنشاء سجل دفعة الاستيراد: ${err.message}`);
  }

  // 4. Set up streaming line reader
  let fileStream;
  try {
    fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  } catch (err) {
    await query(
      `UPDATE import_batches SET status = 'failed', completed_at = now() WHERE id = $1`,
      [importBatchId]
    ).catch(() => {});
    throw new BadRequestError(`تعذر قراءة ملف الاستيراد: ${err.message}`);
  }

  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity,
  });

  let totalLinesRead = 0;
  let totalDataRows = 0;
  let successCount = 0;
  let duplicateCount = 0;
  let failedCount = 0;

  const errorsSample = [];
  let contactsBatch = [];
  let errorsBatch = [];
  let batchHashes = new Set();
  let headerMapping = null;

  try {
    for await (let rawLine of rl) {
      totalLinesRead++;

      // Strip UTF-8 BOM if present on line 1
      if (totalLinesRead === 1 && rawLine.charCodeAt(0) === 0xfeff) {
        rawLine = rawLine.slice(1);
      }

      const trimmedLine = rawLine.trim();
      if (!trimmedLine) {
        continue; // skip blank lines
      }

      // Check header row
      if (totalLinesRead === 1 && hasHeader) {
        const headerParts = parseDelimitedLine(trimmedLine, delimiter);
        headerMapping = mapHeaders(headerParts);
        continue;
      }

      totalDataRows++;

      // If no header row was provided, initialize fallback column order
      if (!headerMapping) {
        headerMapping = {
          phoneIdx: 0,
          phoneIndices: [0],
          nameIdx: 1,
          middleNameIdx: -1,
          lastNameIdx: -1,
          cityIdx: 2,
          activityIdx: 3,
          sourceIdx: 4,
        };
      }

      const parts = parseDelimitedLine(trimmedLine, delimiter);
      const rawPhone = extractPhoneCandidate(parts, headerMapping);
      const rawName = extractNameCandidate(parts, headerMapping);
      const rawCity = (headerMapping.cityIdx >= 0 ? parts[headerMapping.cityIdx] : '') || '';
      const rawActivity =
        (headerMapping.activityIdx >= 0 ? parts[headerMapping.activityIdx] : '') || '';
      const rawSource = (headerMapping.sourceIdx >= 0 ? parts[headerMapping.sourceIdx] : '') || '';

      // Validate & normalize
      const normPhone = normalizePhone(rawPhone);
      const normName = normalizeName(rawName);

      let validationError = null;
      if (!rawPhone || !normPhone || normPhone.length < 6 || normPhone.length > 15) {
        validationError = 'رقم الهاتف غير صالح أو مفقود';
      } else if (!rawName || !normName) {
        validationError = 'اسم جهة الاتصال فارغ أو غير صالح';
      }

      if (validationError) {
        failedCount++;
        const errorItem = {
          row_number: totalDataRows + (hasHeader ? 1 : 0),
          raw_data: { rawPhone, rawName, rawCity, rawActivity, rawSource },
          error_reason: validationError,
        };

        if (errorsSample.length < 20) {
          errorsSample.push({
            row: errorItem.row_number,
            reason: validationError,
            raw: `${rawPhone || '—'} | ${rawName || '—'}`,
          });
        }

        errorsBatch.push(errorItem);
        if (errorsBatch.length >= batchSize) {
          await flushErrorsBatch(errorsBatch, importBatchId);
          errorsBatch = [];
        }
        continue;
      }

      // Resolve lookup IDs
      let resolvedCityId = null;
      if (rawCity) {
        const cleanCity = normalizeName(rawCity);
        resolvedCityId = cityMap.get(cleanCity) || cityMap.get(String(rawCity).trim()) || null;
      }

      let resolvedActivityId = null;
      if (rawActivity) {
        const cleanAct = normalizeName(rawActivity);
        resolvedActivityId =
          activityMap.get(cleanAct) || activityMap.get(String(rawActivity).trim()) || null;
      }

      let resolvedSourceId = defaultSourceId || null;
      if (rawSource) {
        const cleanSrc = normalizeName(rawSource);
        resolvedSourceId =
          sourceMap.get(cleanSrc) || sourceMap.get(String(rawSource).trim()) || resolvedSourceId;
      }

      // Compute dedup hash
      const dedupHash = computeDedupHash(normPhone, normName, resolvedSourceId);

      // Check intra-batch duplicate
      if (batchHashes.has(dedupHash)) {
        duplicateCount++;
        continue;
      }

      batchHashes.add(dedupHash);
      contactsBatch.push({
        original_phone: rawPhone,
        normalized_phone: normPhone,
        name: rawName,
        name_normalized: normName,
        city_id: resolvedCityId,
        source_id: resolvedSourceId,
        activity_type_id: resolvedActivityId,
      });

      // Flush batch when reaching batchSize
      if (contactsBatch.length >= batchSize) {
        const { inserted, duplicates } = await flushContactsBatch(contactsBatch, importBatchId);
        successCount += inserted;
        duplicateCount += duplicates;
        contactsBatch = [];
        batchHashes.clear();
      }
    }

    // Flush any remaining contacts and errors
    if (contactsBatch.length > 0) {
      const { inserted, duplicates } = await flushContactsBatch(contactsBatch, importBatchId);
      successCount += inserted;
      duplicateCount += duplicates;
      contactsBatch = [];
      batchHashes.clear();
    }

    if (errorsBatch.length > 0) {
      await flushErrorsBatch(errorsBatch, importBatchId);
      errorsBatch = [];
    }

    // Check if entire file had no data rows
    if (totalDataRows === 0) {
      throw new BadRequestError('الملف فارغ ولا يحتوي على أي بيانات صالحة للاستيراد');
    }

    // Update batch to completed
    await query(
      `UPDATE import_batches
       SET status = 'completed',
           total_rows = $1,
           success_count = $2,
           failed_count = $3,
           duplicate_count = $4,
           completed_at = now()
       WHERE id = $5;`,
      [totalDataRows, successCount, failedCount, duplicateCount, importBatchId]
    );

    const durationMs = Date.now() - startTime;

    return {
      batchId: importBatchId,
      fileName: fileName || 'imported_file.csv',
      totalRows: totalDataRows,
      successful: successCount,
      duplicates: duplicateCount,
      failed: failedCount,
      durationMs,
      errorsSample,
    };
  } catch (err) {
    if (importBatchId) {
      await query(
        `UPDATE import_batches SET status = 'failed', completed_at = now() WHERE id = $1;`,
        [importBatchId]
      ).catch(() => {});
    }
    throw err;
  }
}

/**
 * Import contacts from structured JSON records (e.g. API tests or direct integrations)
 */
export async function importContactsFromRecords({
  records = [],
  fileName = 'API_IMPORT',
  batchSize = 500,
  uploadedBy = null,
}) {
  const startTime = Date.now();

  if (!records || records.length === 0) {
    throw new BadRequestError('لم يتم إرسال أي سجلات للاستيراد');
  }

  const { cityMap, sourceMap, activityMap } = await loadLookupCaches();

  const batchRes = await query(
    `INSERT INTO import_batches (file_name, uploaded_by, status, started_at)
     VALUES ($1, $2, 'processing', now())
     RETURNING id;`,
    [fileName, uploadedBy || null]
  );
  const importBatchId = batchRes.rows[0].id;

  let successCount = 0;
  let duplicateCount = 0;
  let failedCount = 0;
  const errorsSample = [];
  let contactsBatch = [];
  let errorsBatch = [];
  let batchHashes = new Set();

  try {
    for (let idx = 0; idx < records.length; idx++) {
      const r = records[idx];
      const rawPhone = String(r.phone || '').trim();
      const rawName = String(r.name || '').trim();
      const normPhone = normalizePhone(rawPhone);
      const normName = normalizeName(rawName);

      if (!rawPhone || !normPhone || normPhone.length < 6 || normPhone.length > 15) {
        failedCount++;
        const errorItem = {
          row_number: idx + 1,
          raw_data: r,
          error_reason: 'رقم الهاتف غير صالح أو مفقود',
        };
        if (errorsSample.length < 20) {
          errorsSample.push({ row: idx + 1, reason: errorItem.error_reason, raw: rawPhone || '—' });
        }
        errorsBatch.push(errorItem);
        continue;
      }

      if (!rawName || !normName) {
        failedCount++;
        const errorItem = {
          row_number: idx + 1,
          raw_data: r,
          error_reason: 'اسم جهة الاتصال فارغ أو غير صالح',
        };
        if (errorsSample.length < 20) {
          errorsSample.push({ row: idx + 1, reason: errorItem.error_reason, raw: rawName || '—' });
        }
        errorsBatch.push(errorItem);
        continue;
      }

      const cityId = r.city_id || (r.city ? cityMap.get(normalizeName(r.city)) : null) || null;
      const sourceId =
        r.source_id || (r.source ? sourceMap.get(normalizeName(r.source)) : null) || null;
      const activityId =
        r.activity_type_id ||
        (r.activity ? activityMap.get(normalizeName(r.activity)) : null) ||
        null;

      const dedupHash = computeDedupHash(normPhone, normName, sourceId);

      if (batchHashes.has(dedupHash)) {
        duplicateCount++;
        continue;
      }

      batchHashes.add(dedupHash);
      contactsBatch.push({
        original_phone: rawPhone,
        normalized_phone: normPhone,
        name: rawName,
        name_normalized: normName,
        city_id: cityId,
        source_id: sourceId,
        activity_type_id: activityId,
      });

      if (contactsBatch.length >= batchSize) {
        const { inserted, duplicates } = await flushContactsBatch(contactsBatch, importBatchId);
        successCount += inserted;
        duplicateCount += duplicates;
        contactsBatch = [];
        batchHashes.clear();
      }
    }

    if (contactsBatch.length > 0) {
      const { inserted, duplicates } = await flushContactsBatch(contactsBatch, importBatchId);
      successCount += inserted;
      duplicateCount += duplicates;
      contactsBatch = [];
      batchHashes.clear();
    }

    if (errorsBatch.length > 0) {
      await flushErrorsBatch(errorsBatch, importBatchId);
      errorsBatch = [];
    }

    await query(
      `UPDATE import_batches
       SET status = 'completed',
           total_rows = $1,
           success_count = $2,
           failed_count = $3,
           duplicate_count = $4,
           completed_at = now()
       WHERE id = $5;`,
      [records.length, successCount, failedCount, duplicateCount, importBatchId]
    );

    return {
      batchId: importBatchId,
      fileName,
      totalRows: records.length,
      successful: successCount,
      duplicates: duplicateCount,
      failed: failedCount,
      durationMs: Date.now() - startTime,
      errorsSample,
    };
  } catch (err) {
    if (importBatchId) {
      await query(
        `UPDATE import_batches SET status = 'failed', completed_at = now() WHERE id = $1;`,
        [importBatchId]
      ).catch(() => {});
    }
    throw err;
  }
}

/**
 * Retrieves recent import batches from PostgreSQL (for persistent import history & dashboard overview)
 */
export async function getImportHistory({ limit = 20 } = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const res = await query(
    `SELECT
       id,
       file_name,
       uploaded_by,
       total_rows,
       success_count,
       failed_count,
       duplicate_count,
       status,
       started_at,
       completed_at,
       created_at
     FROM import_batches
     ORDER BY created_at DESC, id DESC
     LIMIT $1;`,
    [safeLimit]
  );

  return (res.rows || []).map((row) => ({
    batchId: row.id,
    fileName: row.file_name,
    uploadedBy: row.uploaded_by ?? null,
    totalRows: Number(row.total_rows ?? 0),
    successful: Number(row.success_count ?? 0),
    failed: Number(row.failed_count ?? 0),
    duplicates: Number(row.duplicate_count ?? 0),
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
  }));
}

export default {
  importContactsStream,
  importContactsFromRecords,
  getImportHistory,
  computeDedupHash,
  parseDelimitedLine,
  mapHeaders,
};
