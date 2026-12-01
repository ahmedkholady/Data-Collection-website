import { query } from '../db/index.js';

/**
 * Retrieves all cities from the database
 * Ordered by id ASC
 */
export async function getCities() {
  const sql = `SELECT id, name FROM cities ORDER BY id ASC;`;
  const result = await query(sql);
  return result?.rows || [];
}

/**
 * Retrieves all sources from the database
 * Ordered by id ASC
 */
export async function getSources() {
  const sql = `SELECT id, name FROM sources ORDER BY id ASC;`;
  const result = await query(sql);
  return result?.rows || [];
}

/**
 * Retrieves all activity types from the database
 * Ordered by id ASC
 */
export async function getActivityTypes() {
  const sql = `SELECT id, name FROM activity_types ORDER BY id ASC;`;
  const result = await query(sql);
  return result?.rows || [];
}

export default {
  getCities,
  getSources,
  getActivityTypes,
};
