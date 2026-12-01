import React, { useState, useMemo, useEffect, useRef } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecords } from '../../context/RecordsContext';
import { recordsService } from '../../services/recordsService';
import { Button, Input, SearchInput, Modal, Select, Table } from '../../components';
import {
  Plus,
  Download,
  Phone,
  User,
  SlidersHorizontal,
  Columns3,
  Save,
  MapPin,
  Edit2,
  Trash2,
  Database,
  Briefcase,
  Sparkles,
  AlertCircle,
  X,
  Info,
} from 'lucide-react';
import './RecordsPage.css';

export const RecordsPage = () => {
  const { t, dir, language } = useLanguage();
  const {
    records,
    pagination,
    isLoading,
    error: recordsError,
    cities,
    sources,
    activityTypes,
    isLookupsLoading,
    lookupsError,
    loadLookups,
    fetchRecords,
    customColumns,
    dataSources,
    isBackendHealthy,
    isCheckingBackend,
    dbReadiness,
    addRecord,
    updateRecord,
    deleteRecord,
    addCustomColumn,
    removeCustomColumn,
  } = useRecords();

  // Search & filter state
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [sourceFilter, setSourceFilter] = useState('');

  // Server-side pagination & sorting state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [sortConfig, setSortConfig] = useState({ sortBy: 'created_at', sortOrder: 'DESC' });
  const isInitialMountRef = useRef(true);

  useEffect(() => {
    setIsSearching(true);
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setIsSearching(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      if (!debouncedSearch && !sourceFilter && currentPage === 1 && pageSize === 50 && sortConfig.sortBy === 'created_at' && sortConfig.sortOrder === 'DESC') {
        return;
      }
    }

    const params = {
      page: currentPage,
      limit: pageSize,
      sortBy: sortConfig.sortBy,
      sortOrder: sortConfig.sortOrder,
    };
    if (debouncedSearch) params.search = debouncedSearch;
    if (sourceFilter && /^\d+$/.test(String(sourceFilter))) {
      params.source_id = Number(sourceFilter);
    }

    fetchRecords(params).catch(() => {});
  }, [currentPage, pageSize, debouncedSearch, sourceFilter, sortConfig, fetchRecords]);

  // Dynamic custom columns state
  const [newColumnName, setNewColumnName] = useState('');

  // Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);

  // Form state storing lookup foreign keys as integer/empty string
  const [formData, setFormData] = useState({
    phone: '',
    name: '',
    city_id: '',
    source_id: '',
    activity_type_id: '',
    customValues: {},
  });
  const [formErrors, setFormErrors] = useState({});
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState('');

  // Lookup options derived from backend lookup tables
  const cityOptions = useMemo(() => {
    if (isLookupsLoading && cities.length === 0) {
      return [{ value: '', label: 'جاري تحميل المدن...' }];
    }
    if (lookupsError && cities.length === 0) {
      return [{ value: '', label: 'تعذر تحميل المدن' }];
    }
    if (cities.length === 0) {
      return [{ value: '', label: '(لا توجد مدن مسجلة)' }];
    }

    const opts = [{ value: '', label: '-- بدون تحديد --' }];
    if (editingRecord?.city_id && !cities.some((c) => String(c.id) === String(editingRecord.city_id))) {
      opts.push({
        value: String(editingRecord.city_id),
        label: editingRecord.city_name || `مدينة #${editingRecord.city_id}`,
      });
    }
    cities.forEach((c) => {
      opts.push({ value: String(c.id), label: c.name });
    });
    return opts;
  }, [cities, isLookupsLoading, lookupsError, editingRecord]);

  const sourceOptions = useMemo(() => {
    if (isLookupsLoading && sources.length === 0) {
      return [{ value: '', label: 'جاري تحميل المصادر...' }];
    }
    if (lookupsError && sources.length === 0) {
      return [{ value: '', label: 'تعذر تحميل المصادر' }];
    }
    if (sources.length === 0) {
      return [{ value: '', label: '(لا توجد مصادر مسجلة)' }];
    }

    const opts = [{ value: '', label: '-- بدون تحديد --' }];
    if (editingRecord?.source_id && !sources.some((s) => String(s.id) === String(editingRecord.source_id))) {
      opts.push({
        value: String(editingRecord.source_id),
        label: editingRecord.source_name || `مصدر #${editingRecord.source_id}`,
      });
    }
    sources.forEach((s) => {
      opts.push({ value: String(s.id), label: s.name });
    });
    return opts;
  }, [sources, isLookupsLoading, lookupsError, editingRecord]);

  const activityOptions = useMemo(() => {
    if (isLookupsLoading && activityTypes.length === 0) {
      return [{ value: '', label: 'جاري تحميل أنواع النشاط...' }];
    }
    if (lookupsError && activityTypes.length === 0) {
      return [{ value: '', label: 'تعذر تحميل أنواع النشاط' }];
    }
    if (activityTypes.length === 0) {
      return [{ value: '', label: '(لا توجد أنشطة مسجلة)' }];
    }

    const opts = [{ value: '', label: '-- بدون تحديد --' }];
    if (editingRecord?.activity_type_id && !activityTypes.some((a) => String(a.id) === String(editingRecord.activity_type_id))) {
      opts.push({
        value: String(editingRecord.activity_type_id),
        label: editingRecord.activity_type_name || `نشاط #${editingRecord.activity_type_id}`,
      });
    }
    activityTypes.forEach((a) => {
      opts.push({ value: String(a.id), label: a.name });
    });
    return opts;
  }, [activityTypes, isLookupsLoading, lookupsError, editingRecord]);

  // ── Handlers ──────────────────────────────────────────────

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  const handleSortChange = (colKey, order) => {
    if (!colKey) {
      setSortConfig({ sortBy: 'created_at', sortOrder: 'DESC' });
    } else if (colKey === 'phone') {
      setSortConfig({ sortBy: 'normalized_phone', sortOrder: order.toUpperCase() });
    } else if (colKey === 'name') {
      setSortConfig({ sortBy: 'name', sortOrder: order.toUpperCase() });
    } else {
      setSortConfig({ sortBy: 'created_at', sortOrder: order.toUpperCase() });
    }
    setCurrentPage(1);
  };

  // Add custom column
  const handleAddColumn = (e) => {
    e.preventDefault();
    const trimmed = newColumnName.trim();
    if (!trimmed) return;
    const success = addCustomColumn(trimmed);
    if (!success) {
      alert(t('columnExistsError'));
      return;
    }
    setNewColumnName('');
  };

  // Open modal for add
  const handleOpenAdd = () => {
    setEditingRecord(null);
    setSaveError('');
    setFormData({
      phone: '',
      name: '',
      city_id: '',
      source_id: '',
      activity_type_id: '',
      customValues: {},
    });
    setFormErrors({});
    setIsAddModalOpen(true);
    if (cities.length === 0 && sources.length === 0 && activityTypes.length === 0 && !isLookupsLoading) {
      loadLookups();
    }
  };

  // Open modal for edit
  const handleOpenEdit = (record) => {
    setEditingRecord(record);
    setSaveError('');
    const customVals = {};
    customColumns.forEach((col) => {
      customVals[col.id] = record[col.id] || '';
    });
    setFormData({
      phone: record.phone || record.original_phone || '',
      name: record.name || '',
      city_id: record.city_id ? String(record.city_id) : '',
      source_id: record.source_id ? String(record.source_id) : '',
      activity_type_id: record.activity_type_id ? String(record.activity_type_id) : '',
      customValues: customVals,
    });
    setFormErrors({});
    setIsAddModalOpen(true);
    if (cities.length === 0 && sources.length === 0 && activityTypes.length === 0 && !isLookupsLoading) {
      loadLookups();
    }
  };

  // Delete record via backend API
  const handleDeleteRecord = async (id) => {
    if (window.confirm(t('confirmDelete'))) {
      try {
        await deleteRecord(id);
      } catch (err) {
        alert(err.message || 'فشل حذف جهة الاتصال');
      }
    }
  };

  // Form change
  const handleFormChange = (field) => (e) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    if (formErrors[field]) {
      setFormErrors((prev) => ({ ...prev, [field]: '' }));
    }
    if (saveError) {
      setSaveError('');
    }
  };

  // Custom field change
  const handleCustomFieldChange = (colKey) => (e) => {
    const val = e.target.value;
    setFormData((prev) => ({
      ...prev,
      customValues: { ...prev.customValues, [colKey]: val },
    }));
  };

  // Form validation for phone numbers (kept as string)
  const validateForm = () => {
    const errors = {};
    const cleanPhone = formData.phone.trim().replace(/[\s-()]/g, '');
    if (!cleanPhone) {
      errors.phone = t('errorInputMsg');
    } else if (!/^(?:\+?[0-9]{8,15})$/.test(cleanPhone)) {
      errors.phone = t('errorInputMsg');
    }
    if (!formData.name.trim()) {
      errors.name = t('nameRequired');
    }
    return errors;
  };

  // Save record (Add or Edit via backend API)
  const handleSave = async () => {
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setIsSaving(true);
    setSaveError('');

    try {
      const payload = {
        phone: formData.phone.trim(),
        name: formData.name.trim(),
        city_id: formData.city_id ? Number(formData.city_id) : null,
        source_id: formData.source_id ? Number(formData.source_id) : null,
        activity_type_id: formData.activity_type_id ? Number(formData.activity_type_id) : null,
        customValues: formData.customValues,
      };

      if (editingRecord) {
        await updateRecord(editingRecord.id, payload);
      } else {
        await addRecord(payload);
      }
      setIsAddModalOpen(false);
    } catch (err) {
      setSaveError(err.message || 'فشل حفظ جهة الاتصال');
    } finally {
      setIsSaving(false);
    }
  };

  // Streaming CSV export handler (exports ALL matching records from PostgreSQL, ignoring pagination)
  const handleExportCsv = async () => {
    const matchingTotal = pagination?.total ?? filteredRecords.length;
    if (matchingTotal === 0 && filteredRecords.length === 0) {
      alert(t('noDataToExport'));
      return;
    }

    setIsExporting(true);
    try {
      const exportParams = {
        sortBy: sortConfig.sortBy,
        sortOrder: sortConfig.sortOrder,
        columns: ['seq', 'phone', 'name', 'source', 'city', 'activity'],
        lang: language === 'en' ? 'en' : 'ar',
      };
      if (debouncedSearch) exportParams.search = debouncedSearch;
      if (sourceFilter && /^\d+$/.test(String(sourceFilter))) {
        exportParams.source_id = Number(sourceFilter);
      }

      const { blob, filename } = await recordsService.exportContactsCsv(exportParams);
      recordsService.triggerDownload(blob, filename);

      setExportMessage(t('exportSuccess'));
      setTimeout(() => setExportMessage(''), 4000);
    } catch (e) {
      alert('Error during export: ' + e.message);
    } finally {
      setIsExporting(false);
    }
  };

  // Records for the current page (server-side search & source_id filtering applied via API)
  const filteredRecords = useMemo(() => {
    if (sourceFilter && !/^\d+$/.test(String(sourceFilter))) {
      return records.filter((r) => r.source === sourceFilter);
    }
    return records;
  }, [records, sourceFilter]);

  // Table columns configuration
  const tableColumns = useMemo(() => {
    const base = [
      {
        key: 'seq',
        title: '#',
        sortable: false,
        render: (_val, _row, _idx, globalIndex) => (
          <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
            {globalIndex}
          </span>
        ),
      },
      {
        key: 'phone',
        title: t('phoneNumber'),
        sortable: true,
        render: (val) => (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              direction: 'ltr',
              fontWeight: 600,
              color: 'var(--primary)',
            }}
          >
            <Phone size={14} style={{ opacity: 0.7 }} />
            {val}
          </span>
        ),
      },
      {
        key: 'name',
        title: t('clientName'),
        sortable: true,
        render: (val) => <span style={{ fontWeight: 600 }}>{val}</span>,
      },
      {
        key: 'source',
        title: t('dataSource'),
        sortable: true,
        render: (val) => (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.2rem 0.65rem',
              borderRadius: '9999px',
              fontSize: '0.8rem',
              fontWeight: 500,
              backgroundColor: 'var(--bg-main)',
              border: '1px solid var(--border-color)',
            }}
          >
            <Database size={13} style={{ opacity: 0.6 }} />
            {val || '—'}
          </span>
        ),
      },
      {
        key: 'city',
        title: t('city'),
        sortable: true,
        render: (val) => (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              color: 'var(--text-secondary)',
            }}
          >
            <MapPin size={14} style={{ opacity: 0.6 }} />
            {val || '—'}
          </span>
        ),
      },
      {
        key: 'activity',
        title: t('activityType'),
        sortable: true,
        render: (val) => (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontWeight: 500,
            }}
          >
            <Briefcase size={14} style={{ opacity: 0.6, color: 'var(--primary)' }} />
            {val || '—'}
          </span>
        ),
      },
    ];

    // Dynamic custom columns
    customColumns.forEach((col) => {
      base.push({
        key: col.id,
        title: col.name,
        sortable: true,
        render: (val) => val || <span style={{ color: 'var(--text-muted)' }}>—</span>,
      });
    });

    // Actions column (Edit & Delete)
    base.push({
      key: 'actions',
      title: t('actions'),
      sortable: false,
      render: (_, row) => (
        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
          <Button
            variant="ghost"
            size="sm"
            icon={<Edit2 size={14} />}
            onClick={() => handleOpenEdit(row)}
            title={t('edit')}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2 size={14} style={{ color: '#ef4444' }} />}
            onClick={() => handleDeleteRecord(row.id)}
            title={t('delete')}
          />
        </div>
      ),
    });

    return base;
  }, [t, customColumns]);

  return (
    <div className="page-container records-page-container">
      {/* ── Database Connectivity Warning (only shown when PostgreSQL readiness check fails) ── */}
      {!isCheckingBackend && !dbReadiness.dbOk && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'rgba(245, 158, 11, 0.08)',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            fontSize: '0.85rem',
            color: 'var(--text-primary)',
          }}
        >
          <AlertCircle size={18} style={{ color: '#f59e0b', flexShrink: 0 }} />
          <span>{t('dbDisconnectedNotice')}</span>
        </div>
      )}

      {recordsError && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            fontSize: '0.85rem',
            color: '#ef4444',
          }}
        >
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span>{recordsError}</span>
        </div>
      )}

      {exportMessage && (
        <div
          style={{
            padding: '0.75rem 1rem',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            color: '#10b981',
            fontSize: '0.875rem',
            fontWeight: 600,
          }}
        >
          ✓ {exportMessage}
        </div>
      )}

      {/* ── Page Header & Top Actions ── */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <h2
            style={{
              fontSize: '1.5rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
            }}
          >
            {t('records')}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            {t('recordsSubtitle')}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Button
            variant="outline"
            icon={<Download size={18} />}
            onClick={handleExportCsv}
            isLoading={isExporting}
            disabled={isExporting}
          >
            {t('exportExcel')}
          </Button>
          <Button
            variant="primary"
            icon={<Plus size={18} />}
            onClick={handleOpenAdd}
          >
            {t('addRecord')}
          </Button>
        </div>
      </div>

      {/* ── Live Search & Filter Bar ── */}
      <div className="placeholder-card" style={{ padding: '1.25rem' }}>
        <div
          style={{
            display: 'flex',
            gap: '0.75rem',
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: '1', minWidth: '260px' }}>
            <SearchInput
              value={searchTerm}
              onChange={handleSearchChange}
              onClear={() => setSearchTerm('')}
              isLoading={isSearching}
              placeholder={t('searchPlaceholder')}
            />
          </div>

          {/* Source filter */}
          <div style={{ minWidth: '200px' }}>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                width: '100%',
                padding: '0.6rem 0.85rem',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                fontSize: '0.9rem',
                fontFamily: 'inherit',
              }}
            >
              <option value="">{t('allSources')}</option>
              {sources.length > 0
                ? sources.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))
                : dataSources.map((sourceName) => (
                    <option key={sourceName} value={sourceName}>
                      {sourceName}
                    </option>
                  ))}
            </select>
          </div>

          {(searchTerm || sourceFilter) && (
            <Button
              variant="ghost"
              size="sm"
              icon={<X size={16} />}
              onClick={() => {
                setSearchTerm('');
                setSourceFilter('');
              }}
            >
              {t('clearFilters')}
            </Button>
          )}
        </div>

        {searchTerm && (
          <p
            style={{
              marginTop: '0.75rem',
              fontSize: '0.85rem',
              color: 'var(--primary)',
            }}
          >
            🔍 {t('searchingFor')} <strong>"{searchTerm}"</strong>{' '}
            {t('clearSearchHint')}
          </p>
        )}
      </div>

      {/* ── Dynamic Custom Columns Creator ── */}
      <div className="placeholder-card" style={{ padding: '1.25rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginBottom: '0.75rem',
            color: 'var(--primary)',
          }}
        >
          <Columns3 size={18} />
          <h3 style={{ fontSize: '1rem', fontWeight: 600 }}>
            {t('customColumnsTitle')}
          </h3>
          <span
            style={{
              fontSize: '0.75rem',
              backgroundColor: 'var(--primary-light)',
              padding: '0.15rem 0.5rem',
              borderRadius: '9999px',
              fontWeight: 600,
            }}
          >
            {t('customBadge')}
          </span>
        </div>
        <p
          style={{
            color: 'var(--text-secondary)',
            fontSize: '0.85rem',
            marginBottom: '0.85rem',
          }}
        >
          {t('customColumnsDesc')}
        </p>

        <form
          onSubmit={handleAddColumn}
          style={{
            display: 'flex',
            gap: '0.5rem',
            maxWidth: '480px',
            marginBottom: '0.85rem',
          }}
        >
          <Input
            value={newColumnName}
            onChange={(e) => setNewColumnName(e.target.value)}
            placeholder={t('newColumnPlaceholder')}
            size="sm"
          />
          <Button type="submit" variant="primary" size="sm" icon={<Plus size={15} />}>
            {t('addColumnBtn')}
          </Button>
        </form>

        {customColumns.length > 0 && (
          <div
            style={{
              display: 'flex',
              gap: '0.4rem',
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            <span
              style={{
                fontSize: '0.825rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
              }}
            >
              {t('addedColumnsLabel')}
            </span>
            {customColumns.map((col) => (
              <span
                key={col.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  backgroundColor: 'var(--primary-light)',
                  color: 'var(--primary)',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '9999px',
                  fontSize: '0.8rem',
                  fontWeight: 500,
                  border: '1px solid var(--border-color)',
                }}
              >
                <Sparkles size={12} />
                {col.name}
                <button
                  type="button"
                  onClick={() => removeCustomColumn(col.id)}
                  style={{
                    cursor: 'pointer',
                    color: 'var(--text-muted)',
                    fontSize: '1rem',
                    lineHeight: 1,
                    display: 'flex',
                    alignItems: 'center',
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    marginInlineStart: '0.25rem',
                  }}
                  title={t('deleteColumnTitle')}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* ── Interactive Records Data Table ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <h3
            style={{
              fontSize: '1.15rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
            }}
          >
            {t('recordsTable')} ({(pagination?.total ?? filteredRecords.length).toLocaleString()})
          </h3>
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            {t('sortHint')}
          </span>
        </div>

        {recordsError && !isLoading && records.length === 0 ? (
          <div
            className="placeholder-card"
            style={{
              padding: '2.5rem 1.5rem',
              textAlign: 'center',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              backgroundColor: 'rgba(239, 68, 68, 0.04)',
            }}
          >
            <AlertCircle size={36} style={{ color: '#ef4444', margin: '0 auto 0.75rem' }} />
            <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
              {t('recordsLoadErrorTitle')}
            </h4>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
              {recordsError}
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => fetchRecords({ page: currentPage, limit: pageSize }).catch(() => {})}
            >
              {t('retryBtn')}
            </Button>
          </div>
        ) : (
          <Table
            columns={tableColumns}
            data={filteredRecords}
            isLoading={isLoading}
            emptyText={searchTerm || sourceFilter ? t('noRecordsFound') : t('noRecordsYet')}
            defaultPageSize={50}
            onSortChange={handleSortChange}
            serverPagination={{
              page: pagination?.page || currentPage,
              limit: pagination?.limit || pageSize,
              total: pagination?.total ?? filteredRecords.length,
              totalPages: pagination?.totalPages || 1,
              onPageChange: (nextPage) => setCurrentPage(nextPage),
              onLimitChange: (nextLimit) => {
                setPageSize(nextLimit);
                setCurrentPage(1);
              },
            }}
          />
        )}
      </div>

      {/* ── Add / Edit Record Modal ── */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => !isSaving && setIsAddModalOpen(false)}
        title={editingRecord ? t('editRecord') : t('addRecord')}
        subtitle={t('modalSubtitle')}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setIsAddModalOpen(false)}
              disabled={isSaving}
            >
              {t('cancel')}
            </Button>
            <Button
              variant="primary"
              icon={<Save size={16} />}
              isLoading={isSaving}
              onClick={handleSave}
            >
              {t('save')}
            </Button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          {saveError && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.75rem 1rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                color: '#ef4444',
                fontSize: '0.85rem',
                fontWeight: 500,
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0 }} />
              <span>{saveError}</span>
            </div>
          )}

          {lookupsError && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                padding: '0.65rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                color: '#d97706',
                fontSize: '0.8rem',
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>تنبيه: تعذر تحميل القوائم المرجعية من الخادم ({lookupsError}). يمكنك المتابعة بحفظ الاسم ورقم الهاتف.</span>
            </div>
          )}

          {/* 1. Phone Number */}
          <Input
            label={t('phoneNumber')}
            required
            placeholder={t('phonePlaceholder')}
            icon={<Phone size={16} />}
            helperText={t('phoneHelper')}
            value={formData.phone}
            onChange={handleFormChange('phone')}
            error={formErrors.phone}
          />

          {/* 2. Client Name */}
          <Input
            label={t('clientName')}
            required
            placeholder={t('clientPlaceholder')}
            icon={<User size={16} />}
            value={formData.name}
            onChange={handleFormChange('name')}
            error={formErrors.name}
          />

          {/* 3. Data Source (Lookup dropdown populated from /api/sources) */}
          <Select
            label={t('dataSource')}
            placeholder=""
            options={sourceOptions}
            value={formData.source_id}
            onChange={handleFormChange('source_id')}
            disabled={isLookupsLoading}
          />

          {/* 4. City (Lookup dropdown populated from /api/cities) */}
          <Select
            label={t('city')}
            placeholder=""
            options={cityOptions}
            value={formData.city_id}
            onChange={handleFormChange('city_id')}
            disabled={isLookupsLoading}
          />

          {/* 5. Activity Type (Lookup dropdown populated from /api/activity-types) */}
          <Select
            label={t('activityType')}
            placeholder=""
            options={activityOptions}
            value={formData.activity_type_id}
            onChange={handleFormChange('activity_type_id')}
            disabled={isLookupsLoading}
          />

          {/* Dynamic Inputs for custom columns */}
          {customColumns.map((col) => (
            <Input
              key={col.id}
              label={col.name}
              placeholder={`أدخل ${col.name}...`}
              value={formData.customValues[col.id] || ''}
              onChange={handleCustomFieldChange(col.id)}
            />
          ))}
        </div>
      </Modal>
    </div>
  );
};

export default RecordsPage;
