import { Router } from 'express';
import { validate } from '../middlewares/validate.js';
import {
  createContactSchema,
  updateContactSchema,
  queryContactsSchema,
  exportContactsSchema,
  contactIdParamSchema,
} from '../validations/contact.validation.js';
import * as contactController from '../controllers/contact.controller.js';
import * as importController from '../controllers/import.controller.js';

const router = Router();

/**
 * Task 4: استيراد جهات الاتصال (ملفات CSV/TXT أو بيانات JSON)
 * POST /api/contacts/import
 */
router.post('/import', importController.importContacts);

/**
 * سجل عمليات الاستيراد السابقة
 * GET /api/contacts/import/history
 */
router.get('/import/history', importController.getImportHistory);

/**
 * Task 2, 4, 5: عرض جهات الاتصال، البحث، الفلترة، والـ Pagination
 * GET /api/contacts
 */
router.get('/', validate({ query: queryContactsSchema }), contactController.getContacts);

/**
 * تصدير جميع جهات الاتصال المطابقة للبحث والفلاتر بصيغة CSV (بدون Pagination)
 * GET /api/contacts/export
 */
router.get('/export', validate({ query: exportContactsSchema }), contactController.exportContacts);

/**
 * Task 2: عرض تفاصيل جهة اتصال محددة بواسطة الـ ID
 * GET /api/contacts/:id
 */
router.get('/:id', validate({ params: contactIdParamSchema }), contactController.getContactById);

/**
 * Task 1: إضافة جهة اتصال جديدة
 * POST /api/contacts
 */
router.post('/', validate(createContactSchema), contactController.createContact);

/**
 * Task 3: تعديل جهة اتصال محددة
 * PUT /api/contacts/:id
 */
router.put(
  '/:id',
  validate({ params: contactIdParamSchema, body: updateContactSchema }),
  contactController.updateContact
);

/**
 * Task 3: حذف جهة اتصال محددة
 * DELETE /api/contacts/:id
 */
router.delete('/:id', validate({ params: contactIdParamSchema }), contactController.deleteContact);

export default router;
