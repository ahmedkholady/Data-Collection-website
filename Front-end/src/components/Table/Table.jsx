import React, { useState, useMemo } from 'react';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import './Table.css';

/**
 * Reusable Table Component
 *
 * @param {Array<{key: string, title: string, render?: (val: any, row: any) => React.ReactNode, sortable?: boolean}>} columns
 * @param {Array<Object>} data - Array of record objects
 * @param {boolean} isLoading - Shows loading overlay/state
 * @param {string} emptyText - Text to show when no data
 * @param {number} defaultPageSize - Default rows per page (default 5)
 * @param {boolean} showPagination - Whether to display pagination controls
 */
export const Table = ({
  columns = [],
  data = [],
  isLoading = false,
  emptyText,
  defaultPageSize = 5,
  showPagination = true,
  serverPagination = null,
  onSortChange = null,
  className = '',
}) => {
  const { dir, t } = useLanguage();

  // Sorting state
  const [sortKey, setSortKey] = useState(null);
  const [sortOrder, setSortOrder] = useState('asc'); // 'asc' | 'desc'

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  // Sorting logic
  const handleSort = (key, sortable = true) => {
    if (!sortable) return;
    let nextKey = key;
    let nextOrder = 'asc';
    if (sortKey === key) {
      if (sortOrder === 'asc') {
        nextOrder = 'desc';
      } else {
        nextKey = null;
        nextOrder = 'asc';
      }
    }
    setSortKey(nextKey);
    setSortOrder(nextOrder);
    if (typeof onSortChange === 'function') {
      onSortChange(nextKey, nextOrder);
    }
  };

  const sortedData = useMemo(() => {
    if (!sortKey || typeof onSortChange === 'function') return data;
    return [...data].sort((a, b) => {
      const valA = a[sortKey] ?? '';
      const valB = b[sortKey] ?? '';
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortOrder === 'asc' ? valA - valB : valB - valA;
      }
      return sortOrder === 'asc'
        ? String(valA).localeCompare(String(valB), 'ar')
        : String(valB).localeCompare(String(valA), 'ar');
    });
  }, [data, sortKey, sortOrder, onSortChange]);

  // Pagination calculation (supports both server-side and client-side modes)
  const isServerPaginated = Boolean(serverPagination);
  const activePage = isServerPaginated ? serverPagination.page || 1 : currentPage;
  const activePageSize = isServerPaginated ? serverPagination.limit || defaultPageSize : pageSize;
  const totalRecordsCount = isServerPaginated
    ? serverPagination.total ?? sortedData.length
    : sortedData.length;
  const totalPages = isServerPaginated
    ? serverPagination.totalPages || Math.ceil(totalRecordsCount / activePageSize) || 1
    : Math.ceil(totalRecordsCount / activePageSize) || 1;

  const paginatedData = useMemo(() => {
    if (!showPagination || isServerPaginated) return sortedData;
    const start = (activePage - 1) * activePageSize;
    return sortedData.slice(start, start + activePageSize);
  }, [sortedData, activePage, activePageSize, showPagination, isServerPaginated]);

  const handlePrevPage = () => {
    const prev = Math.max(activePage - 1, 1);
    if (isServerPaginated) {
      serverPagination.onPageChange?.(prev);
    } else {
      setCurrentPage(prev);
    }
  };

  const handleNextPage = () => {
    const next = Math.min(activePage + 1, totalPages);
    if (isServerPaginated) {
      serverPagination.onPageChange?.(next);
    } else {
      setCurrentPage(next);
    }
  };

  // Adjust client-side page if data length shrank
  if (!isServerPaginated && currentPage > totalPages && totalPages > 0) {
    setCurrentPage(totalPages);
  }

  // RTL chevron icons
  const PrevIcon = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const NextIcon = dir === 'rtl' ? ChevronLeft : ChevronRight;

  return (
    <div className={`custom-table-wrapper ${className}`}>
      {/* Table Container */}
      <div className="table-responsive-container">
        <table className="custom-table">
          <thead>
            <tr>
              {columns.map((col) => {
                const isSorted = sortKey === col.key;
                const canSort = col.sortable !== false;
                return (
                  <th
                    key={col.key}
                    onClick={() => handleSort(col.key, canSort)}
                    className={canSort ? 'sortable-header' : ''}
                    title={canSort ? t('clickToSort') : undefined}
                  >
                    <div className="th-content">
                      <span>{col.title}</span>
                      {canSort && (
                        <span className="sort-icon-box">
                          {isSorted ? (
                            sortOrder === 'asc' ? (
                              <ArrowUp size={14} className="active-sort" />
                            ) : (
                              <ArrowDown size={14} className="active-sort" />
                            )
                          ) : (
                            <ArrowUpDown size={14} className="idle-sort" />
                          )}
                        </span>
                      )}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={columns.length} className="table-loading-cell">
                  <div className="loading-state">
                    <Loader2 size={24} className="table-spinner" />
                    <span>{t('loadingData')}</span>
                  </div>
                </td>
              </tr>
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="table-empty-cell">
                  <div className="empty-state">
                    <Inbox size={38} className="empty-icon" />
                    <p>{emptyText || t('noRecordsFound')}</p>
                  </div>
                </td>
              </tr>
            ) : (
              paginatedData.map((row, index) => (
                <tr key={row.id || index} className="table-row">
                  {columns.map((col) => (
                    <td key={col.key} className="table-cell">
                      {col.render
                        ? col.render(row[col.key], row, index, (activePage - 1) * activePageSize + index + 1)
                        : (row[col.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {showPagination && !isLoading && totalRecordsCount > 0 && (
        <div className="table-pagination">
          <div className="pagination-info">
            <span>
              {t('showingRows')} {Math.min((activePage - 1) * activePageSize + 1, totalRecordsCount).toLocaleString()} {t('to')}{' '}
              {Math.min((activePage - 1) * activePageSize + paginatedData.length, totalRecordsCount).toLocaleString()} {t('of')}{' '}
              <strong>{totalRecordsCount.toLocaleString()}</strong> {t('recordsCount')}
            </span>
          </div>

          <div className="pagination-controls">
            <div className="page-size-selector">
              <span>{t('perPage')}</span>
              <select
                value={activePageSize}
                onChange={(e) => {
                  const newLimit = Number(e.target.value);
                  if (isServerPaginated) {
                    serverPagination.onLimitChange?.(newLimit);
                  } else {
                    setPageSize(newLimit);
                    setCurrentPage(1);
                  }
                }}
                className="page-size-select"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
                <option value={100}>100</option>
              </select>
            </div>

            <div className="pagination-buttons">
              <button
                type="button"
                className="pagination-btn"
                onClick={handlePrevPage}
                disabled={activePage <= 1}
                title={t('prevPage')}
              >
                <PrevIcon size={16} />
              </button>

              <span className="current-page-badge">
                {activePage} / {totalPages}
              </span>

              <button
                type="button"
                className="pagination-btn"
                onClick={handleNextPage}
                disabled={activePage >= totalPages}
                title={t('nextPage')}
              >
                <NextIcon size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Table;
