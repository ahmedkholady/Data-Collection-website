import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { recordsService } from '../services/recordsService';

const RecordsContext = createContext();

/**
 * Normalizes backend contact record to be compatible with frontend components
 */
export const normalizeContact = (c, lookups = {}) => {
  if (!c) return c;
  const { cities = [], sources = [], activityTypes = [] } = lookups;

  const cityName =
    c.city_name ||
    (c.city_id ? cities.find((x) => String(x.id) === String(c.city_id))?.name : null);
  const sourceName =
    c.source_name ||
    (c.source_id ? sources.find((x) => String(x.id) === String(c.source_id))?.name : null);
  const activityName =
    c.activity_type_name ||
    (c.activity_type_id ? activityTypes.find((x) => String(x.id) === String(c.activity_type_id))?.name : null);

  return {
    ...c,
    id: c.id,
    phone: c.original_phone || c.normalized_phone || c.phone || '',
    original_phone: c.original_phone,
    normalized_phone: c.normalized_phone,
    name: c.name || '',
    name_normalized: c.name_normalized,
    source: sourceName || (typeof c.source === 'string' && c.source !== '—' ? c.source : '—'),
    source_id: c.source_id ?? null,
    source_name: sourceName,
    city: cityName || (typeof c.city === 'string' && c.city !== '—' ? c.city : '—'),
    city_id: c.city_id ?? null,
    city_name: cityName,
    activity: activityName || (typeof c.activity === 'string' && c.activity !== '—' ? c.activity : '—'),
    activity_type_id: c.activity_type_id ?? null,
    activity_type_name: activityName,
    createdAt: c.created_at || c.createdAt || new Date().toISOString(),
    created_at: c.created_at,
  };
};

export const RecordsProvider = ({ children }) => {
  // Live records loaded from backend API (no silent sessionStorage fallback)
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 50, totalPages: 0 });
  const [totalDatabaseRecords, setTotalDatabaseRecords] = useState(0);
  const [activeFilters, setActiveFilters] = useState({
    search: '',
    city_id: '',
    source_id: '',
    activity_type_id: '',
    sortBy: 'created_at',
    sortOrder: 'DESC',
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Import history & last import result
  const [importHistory, setImportHistory] = useState([]);
  const [isImportHistoryLoading, setIsImportHistoryLoading] = useState(false);
  const [lastImportResult, setLastImportResult] = useState(null);

  // Lookups loaded from backend API (/api/cities, /api/sources, /api/activity-types)
  const [cities, setCities] = useState([]);
  const [sources, setSources] = useState([]);
  const [activityTypes, setActivityTypes] = useState([]);
  const [isLookupsLoading, setIsLookupsLoading] = useState(false);
  const [lookupsError, setLookupsError] = useState(null);
  const lookupsRef = useRef({ cities: [], sources: [], activityTypes: [] });

  // Dynamic custom columns with session persistence (UI preference)
  const [customColumns, setCustomColumns] = useState(() => {
    return recordsService.getSessionColumns();
  });

  // Backend & PostgreSQL connection status
  const [isBackendHealthy, setIsBackendHealthy] = useState(false);
  const [isCheckingBackend, setIsCheckingBackend] = useState(true);
  const [dbReadiness, setDbReadiness] = useState({
    apiOk: false,
    dbOk: false,
    dbStatus: 'checking',
    latencyMs: null,
  });

  // Save UI custom column definitions
  useEffect(() => {
    recordsService.saveSessionColumns(customColumns);
  }, [customColumns]);

  /**
   * Load lookup tables from backend API
   */
  const loadLookups = useCallback(async () => {
    setIsLookupsLoading(true);
    setLookupsError(null);
    try {
      const [citiesData, sourcesData, activitiesData] = await Promise.all([
        recordsService.getCities(),
        recordsService.getSources(),
        recordsService.getActivityTypes(),
      ]);

      const loadedCities = Array.isArray(citiesData) ? citiesData : [];
      const loadedSources = Array.isArray(sourcesData) ? sourcesData : [];
      const loadedActivities = Array.isArray(activitiesData) ? activitiesData : [];

      const loadedLookups = {
        cities: loadedCities,
        sources: loadedSources,
        activityTypes: loadedActivities,
      };
      lookupsRef.current = loadedLookups;

      setCities(loadedCities);
      setSources(loadedSources);
      setActivityTypes(loadedActivities);

      // Re-normalize already-loaded records if lookups arrived after contacts
      setRecords((prev) =>
        prev.length > 0 ? prev.map((item) => normalizeContact(item, loadedLookups)) : prev
      );

      return loadedLookups;
    } catch (err) {
      console.warn('[RecordsContext] Failed to load lookup tables:', err.message);
      setLookupsError(err.message || 'فشل تحميل بيانات الجداول المرجعية');
      return { cities: [], sources: [], activityTypes: [] };
    } finally {
      setIsLookupsLoading(false);
    }
  }, []);

  /**
   * Fetch import history from backend API
   */
  const fetchImportHistory = useCallback(async (limit = 20) => {
    setIsImportHistoryLoading(true);
    try {
      const history = await recordsService.getImportHistory(limit);
      setImportHistory(Array.isArray(history) ? history : []);
      return history;
    } catch (err) {
      console.warn('[RecordsContext] Failed to load import history:', err.message);
      return [];
    } finally {
      setIsImportHistoryLoading(false);
    }
  }, []);

  /**
   * Fetch contacts from backend API
   */
  const fetchRecords = useCallback(async (params = {}) => {
    setIsLoading(true);
    setError(null);
    const hasFilter = Boolean(
      (params.search && String(params.search).trim()) ||
        params.city_id ||
        params.source_id ||
        params.activity_type_id
    );
    setActiveFilters({
      search: params.search ? String(params.search).trim() : '',
      city_id: params.city_id || '',
      source_id: params.source_id || '',
      activity_type_id: params.activity_type_id || '',
      sortBy: params.sortBy || 'created_at',
      sortOrder: params.sortOrder || 'DESC',
    });

    try {
      const res = await recordsService.getContacts(params);
      if (res?.data && Array.isArray(res.data)) {
        const normalized = res.data.map((item) => normalizeContact(item, lookupsRef.current));
        setRecords(normalized);
        if (res.pagination) {
          setPagination(res.pagination);
          if (!hasFilter) {
            setTotalDatabaseRecords(res.pagination.total);
          }
        }
        return normalized;
      }
      setRecords([]);
      return [];
    } catch (err) {
      console.warn('[RecordsContext] Failed to load contacts from API:', err.message);
      setError(err.message || 'Failed to fetch contacts from server');
      setRecords([]);
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Check health/readiness and load lookups, contacts & import history once on mount
  useEffect(() => {
    let isMounted = true;

    const init = async () => {
      try {
        const [healthResult, readinessResult] = await Promise.all([
          recordsService.checkHealth(),
          recordsService.checkReadiness(),
        ]);
        if (isMounted) {
          setIsBackendHealthy(healthResult);
          setDbReadiness(readinessResult);
          setIsCheckingBackend(false);
        }
      } catch {
        if (isMounted) {
          setIsCheckingBackend(false);
        }
      }
    };

    init();
    Promise.allSettled([
      loadLookups(),
      fetchRecords(),
      fetchImportHistory(),
    ]);

    return () => {
      isMounted = false;
    };
  }, [loadLookups, fetchRecords, fetchImportHistory]);

  /**
   * Create contact via backend API
   */
  const addRecord = async (recordData) => {
    setIsLoading(true);
    setError(null);
    try {
      const created = await recordsService.createContact(recordData);
      const normalized = normalizeContact(
        {
          ...created,
          ...recordData.customValues,
          customValues: recordData.customValues,
        },
        { cities, sources, activityTypes }
      );
      // Prepend newly created contact to state using backend ID
      setRecords((prev) => [normalized, ...prev]);
      setPagination((prev) => ({ ...prev, total: prev.total + 1 }));
      return normalized;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Update contact via backend API
   */
  const updateRecord = async (id, updatedFields) => {
    setIsLoading(true);
    setError(null);
    try {
      const updated = await recordsService.updateContact(id, updatedFields);
      const normalized = normalizeContact(
        {
          ...updated,
          ...updatedFields,
        },
        { cities, sources, activityTypes }
      );
      setRecords((prev) =>
        prev.map((r) => (String(r.id) === String(id) ? { ...r, ...normalized } : r))
      );
      return normalized;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Delete contact via backend API
   */
  const deleteRecord = async (id) => {
    setIsLoading(true);
    setError(null);
    try {
      await recordsService.deleteContact(id);
      setRecords((prev) => prev.filter((r) => String(r.id) !== String(id)));
      setPagination((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Get single contact by ID from backend
   */
  const getContactById = async (id) => {
    return recordsService.getContactById(id);
  };

  // Custom column handlers (client-side UI preference)
  const addCustomColumn = (name) => {
    const trimmed = name.trim();
    if (!trimmed) return false;
    const exists = customColumns.some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) return false;

    const newCol = { id: `col_${Date.now()}`, name: trimmed };
    setCustomColumns((prev) => [...prev, newCol]);
    return true;
  };

  const removeCustomColumn = (id) => {
    setCustomColumns((prev) => prev.filter((c) => c.id !== id));
  };

  // Batch import helper (client-side import session helper)
  const importBatch = (newRecords) => {
    if (!Array.isArray(newRecords) || newRecords.length === 0) return 0;
    const formatted = newRecords.map((r, idx) => ({
      id: `imported_${Date.now()}_${idx}`,
      phone: String(r.phone || '').trim(),
      name: String(r.name || 'بدون اسم').trim(),
      source: r.source || 'استيراد ملف',
      city: r.city || '—',
      activity: r.activity || '—',
      createdAt: new Date().toISOString(),
      ...r.customValues,
    }));
    setRecords((prev) => [...prev, ...formatted]);
    return formatted.length;
  };

  /**
   * Import contacts from a File via backend API (Task 4).
   * On success, refreshes the contacts list and import history.
   */
  const importBatchFromFile = async (file, options = {}, onProgress) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await recordsService.importContactsFromFile(file, options, onProgress);
      setLastImportResult(result);
      // Refresh page 1 of the records list and import history
      await Promise.allSettled([
        fetchRecords({ page: 1 }),
        fetchImportHistory(),
      ]);
      return result;
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const clearAllRecords = () => {
    setRecords([]);
  };

  // Distinct sources derived from active records
  const dataSources = useMemo(() => {
    const sourcesSet = new Set(records.map((r) => r.source).filter((s) => s && s !== '—'));
    return Array.from(sourcesSet);
  }, [records]);

  return (
    <RecordsContext.Provider
      value={{
        records,
        pagination,
        totalDatabaseRecords,
        activeFilters,
        isLoading,
        error,
        cities,
        sources,
        activityTypes,
        isLookupsLoading,
        lookupsError,
        loadLookups,
        customColumns,
        isBackendHealthy,
        isCheckingBackend,
        dbReadiness,
        dataSources,
        importHistory,
        isImportHistoryLoading,
        lastImportResult,
        setLastImportResult,
        fetchImportHistory,
        fetchRecords,
        getContactById,
        addRecord,
        updateRecord,
        deleteRecord,
        addCustomColumn,
        removeCustomColumn,
        importBatch,
        importBatchFromFile,
        clearAllRecords,
      }}
    >
      {children}
    </RecordsContext.Provider>
  );
};

export const useRecords = () => {
  const context = useContext(RecordsContext);
  if (!context) {
    throw new Error('useRecords must be used within a RecordsProvider');
  }
  return context;
};

export default RecordsContext;
