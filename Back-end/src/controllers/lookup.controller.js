import { asyncHandler } from '../utils/asyncHandler.js';
import * as lookupService from '../services/lookup.service.js';

/**
 * GET /api/cities
 * Retrieves the list of cities
 */
export const getCities = asyncHandler(async (req, res) => {
  const cities = await lookupService.getCities();

  return res.status(200).json({
    status: 'success',
    data: cities,
  });
});

/**
 * GET /api/sources
 * Retrieves the list of data sources
 */
export const getSources = asyncHandler(async (req, res) => {
  const sources = await lookupService.getSources();

  return res.status(200).json({
    status: 'success',
    data: sources,
  });
});

/**
 * GET /api/activity-types
 * Retrieves the list of activity types
 */
export const getActivityTypes = asyncHandler(async (req, res) => {
  const activityTypes = await lookupService.getActivityTypes();

  return res.status(200).json({
    status: 'success',
    data: activityTypes,
  });
});

export default {
  getCities,
  getSources,
  getActivityTypes,
};
