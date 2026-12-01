import fs from 'node:fs';
import os from 'os';
import formidable from 'formidable';
import { asyncHandler } from '../utils/asyncHandler.js';
import { BadRequestError } from '../utils/errors.js';
import * as importService from '../services/import.service.js';

export const importContacts = asyncHandler(async (req, res) => {
  // 1. Direct JSON records import
  if (req.is('application/json') && req.body && Array.isArray(req.body.records)) {
    const { records, fileName = 'DIRECT_API_IMPORT', batchSize } = req.body;
    const result = await importService.importContactsFromRecords({
      records,
      fileName,
      batchSize: batchSize ? Number(batchSize) : 500,
    });

    return res.status(200).json({
      status: 'success',
      message: 'تم استيراد جهات الاتصال بنجاح',
      data: result,
    });
  }

  // 2. Multipart file upload
  const form = formidable({
    multiples: false,
    allowEmptyFiles: true,
    minFileSize: 0,
    maxFileSize: 500 * 1024 * 1024, // 500 MB limit
    uploadDir: os.tmpdir(),
    keepExtensions: true,
  });

  let fields, files;
  try {
    const parsed = await form.parse(req);
    fields = parsed[0];
    files = parsed[1];
  } catch (err) {
    if (err.message && err.message.includes('maxFileSize exceeded')) {
      throw new BadRequestError('حجم الملف يتجاوز الحد المسموح به (500 ميغابايت)');
    }
    if (err.message && (err.message.includes('minFileSize') || err.message.includes('0 bytes'))) {
      throw new BadRequestError('الملف فارغ ولا يحتوي على أي بيانات');
    }
    throw new BadRequestError(`فشل قراءة الملف المرفوع: ${err.message}`);
  }

  const rawFile = files.file || files.upload || files.attachment;
  const file = Array.isArray(rawFile) ? rawFile[0] : rawFile;

  if (!file) {
    throw new BadRequestError('يرجى اختيار ملف للاستيراد');
  }

  const tempFilePath = file.filepath || file.path;
  const fileName = file.originalFilename || file.name || 'imported_file.csv';
  const fileSize = file.size;

  if (fileSize === 0) {
    if (tempFilePath) await fs.promises.unlink(tempFilePath).catch(() => {});
    throw new BadRequestError('الملف فارغ ولا يحتوي على أي بيانات');
  }

  const getFieldValue = (field) => {
    if (!field) return undefined;
    return Array.isArray(field) ? field[0] : field;
  };

  const rawDelimiter = getFieldValue(fields.delimiter) || ',';
  const delimiter = rawDelimiter === '\\t' ? '\t' : rawDelimiter;
  const rawHasHeader = getFieldValue(fields.hasHeader);
  const hasHeader = rawHasHeader !== undefined ? String(rawHasHeader).toLowerCase() !== 'false' : true;
  const defaultSourceId = getFieldValue(fields.source_id) ? Number(getFieldValue(fields.source_id)) : null;

  try {
    const result = await importService.importContactsStream({
      filePath: tempFilePath,
      fileName,
      fileSize,
      delimiter,
      hasHeader,
      defaultSourceId,
      uploadedBy: req.user?.id || null,
    });

    return res.status(200).json({
      status: 'success',
      message: 'تم استيراد جهات الاتصال بنجاح',
      data: result,
    });
  } finally {
    // Always clean up temporary uploaded file from disk
    if (tempFilePath) {
      await fs.promises.unlink(tempFilePath).catch(() => {});
    }
  }
});

export const getImportHistory = asyncHandler(async (req, res) => {
  const limit = req.query.limit ? Number(req.query.limit) : 20;
  const history = await importService.getImportHistory({ limit });

  return res.status(200).json({
    status: 'success',
    data: history,
  });
});

export default {
  importContacts,
  getImportHistory,
};
