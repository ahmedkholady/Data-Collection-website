import 'dotenv/config';
import { z } from 'zod';

const DEV_JWT_SECRET = 'development-jwt-secret-key-32-chars-long!';
const DEV_ADMIN_PASSWORD = 'Admin@123456';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  JSON_LIMIT: z.string().default('10mb'),

  // Authentication & Security Configuration
  JWT_SECRET: z.string().min(16).default(DEV_JWT_SECRET),
  JWT_EXPIRES_IN: z.string().default('24h'),
  ADMIN_USERNAME: z.string().min(1).default('admin'),
  ADMIN_PASSWORD: z.string().min(6).default(DEV_ADMIN_PASSWORD),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // Database Connection URL
  DATABASE_URL: z.string().min(1).optional(),

  // Standard PG Connection Parameters
  PGHOST: z.string().min(1).optional(),
  PGPORT: z.coerce.number().int().positive().optional(),
  PGDATABASE: z.string().min(1).optional(),
  PGUSER: z.string().min(1).optional(),
  PGPASSWORD: z.string().optional(),

  // Pool Configuration
  PGMAX_CLIENTS: z.coerce.number().int().positive().default(10),
  PGIDLE_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  PGCONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
});

/**
 * Validates process.env without exposing sensitive credentials in error logs.
 * In production, fails fast if required secrets, database config, or CORS origin are missing or unsafe.
 */
export function validateEnv(rawEnv = process.env) {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Environment validation failed: ${errorDetails}`);
  }

  const data = result.data;

  if (data.NODE_ENV === 'production') {
    const prodErrors = [];

    if (!rawEnv.JWT_SECRET || !String(rawEnv.JWT_SECRET).trim() || data.JWT_SECRET === DEV_JWT_SECRET) {
      prodErrors.push('JWT_SECRET must be explicitly set to a strong non-default secret in production');
    }

    if (!rawEnv.ADMIN_PASSWORD || !String(rawEnv.ADMIN_PASSWORD).trim() || data.ADMIN_PASSWORD === DEV_ADMIN_PASSWORD) {
      prodErrors.push('ADMIN_PASSWORD must be explicitly set to a non-default password in production');
    }

    const hasDatabaseUrl = Boolean(data.DATABASE_URL && data.DATABASE_URL.trim());
    const hasPgParts = Boolean(data.PGHOST && data.PGDATABASE && data.PGUSER);
    if (!hasDatabaseUrl && !hasPgParts) {
      prodErrors.push('Database configuration is required in production (provide DATABASE_URL or PGHOST, PGDATABASE, and PGUSER)');
    }

    const corsOrigin = String(rawEnv.CORS_ORIGIN || '').trim();
    if (!corsOrigin || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(corsOrigin)) {
      prodErrors.push('CORS_ORIGIN must be explicitly set to a non-localhost origin in production');
    }

    if (prodErrors.length > 0) {
      throw new Error(`Production environment validation failed: ${prodErrors.join('; ')}`);
    }
  }

  return data;
}

export const env = validateEnv();

/**
 * Checks if database credentials or connection string are supplied.
 */
export function isDatabaseConfigured() {
  return Boolean(env.DATABASE_URL || env.PGDATABASE || env.PGHOST);
}

/**
 * Builds pg.Pool configuration object without exposing secrets.
 * Throws a descriptive error if database configuration is missing.
 */
export function getDbPoolConfig() {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'Database is not configured. Please define DATABASE_URL or standard PG* environment variables (PGHOST, PGDATABASE, PGUSER, PGPASSWORD).'
    );
  }

  const poolOptions = {
    max: env.PGMAX_CLIENTS,
    idleTimeoutMillis: env.PGIDLE_TIMEOUT_MS,
    connectionTimeoutMillis: env.PGCONNECTION_TIMEOUT_MS,
  };

  if (env.DATABASE_URL) {
    return {
      connectionString: env.DATABASE_URL,
      ...poolOptions,
    };
  }

  return {
    host: env.PGHOST || 'localhost',
    port: env.PGPORT || 5432,
    database: env.PGDATABASE,
    user: env.PGUSER,
    password: env.PGPASSWORD,
    ...poolOptions,
  };
}
