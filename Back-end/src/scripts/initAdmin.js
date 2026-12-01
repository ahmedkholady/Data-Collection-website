import { ensureInitialAdmin } from '../services/auth.service.js';
import { isDatabaseConfigured, closePool } from '../db/index.js';

async function main() {
  console.log('[initAdmin] Initializing default administrator account...');

  if (!isDatabaseConfigured()) {
    console.warn('[initAdmin] Database is not configured. Set DB_NAME, DB_USER, etc. in .env');
    process.exit(1);
  }

  try {
    const admin = await ensureInitialAdmin();
    if (admin) {
      console.log(`[initAdmin] Admin user confirmed/created with ID: ${admin.id}`);
    } else {
      console.log('[initAdmin] Admin user already exists or could not be created.');
    }
  } catch (error) {
    console.error('[initAdmin] Failed to initialize admin account:', error.message);
    process.exit(1);
  } finally {
    await closePool();
  }
}

main();
