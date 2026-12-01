import React from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { useRecords } from '../../context/RecordsContext';
import { Button } from '../../components';
import {
  LayoutDashboard,
  Database,
  Upload,
  Download,
  ShieldCheck,
  Server,
  Layers,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Plus,
  Phone,
  User,
  MapPin,
  Clock,
} from 'lucide-react';
import './DashboardPage.css';

export const DashboardPage = () => {
  const { t, dir } = useLanguage();
  const { currentUser } = useAuth();
  const {
    records,
    pagination,
    customColumns,
    dataSources,
    isBackendHealthy,
    dbReadiness,
    importHistory,
  } = useRecords();

  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const totalRecordsCount = pagination?.total ?? records.length;

  // Recent 4 records (sorted newest first as returned by API)
  const recentRecords = records.slice(0, 4);

  // Operational import metrics from PostgreSQL import_batches
  const totalImports = importHistory.length;
  const successfulImports = importHistory.filter((b) => b.status === 'completed' && b.failed === 0).length;
  const attentionImports = importHistory.filter((b) => b.status === 'failed' || b.failed > 0).length;
  const recentImports = importHistory.slice(0, 3);

  return (
    <div className="page-container dashboard-container">
      {/* ── Welcome Header ── */}
      <div
        className="placeholder-card"
        style={{
          padding: '1.75rem',
          background: 'linear-gradient(135deg, var(--bg-surface), var(--bg-main))',
          border: '1px solid var(--border-color)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div className="placeholder-badge">
              <CheckCircle2 size={16} />
              <span>{t('demoMode')}</span>
            </div>
            <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.4rem' }}>
              {t('dashboardWelcome')} {currentUser?.username || 'admin'}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', maxWidth: '700px', lineHeight: 1.5 }}>
              {t('dashboardSubtitle')}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link to="/records">
              <Button variant="primary" icon={<Plus size={16} />}>
                {t('addRecord')}
              </Button>
            </Link>
            <Link to="/import">
              <Button variant="secondary" icon={<Upload size={16} />}>
                {t('import')}
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* ── Metric Cards Grid ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1.25rem',
        }}
      >
        {/* Total Records */}
        <div className="placeholder-card" style={{ padding: '1.25rem', borderLeft: dir === 'ltr' ? '4px solid var(--primary)' : undefined, borderRight: dir === 'rtl' ? '4px solid var(--primary)' : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {t('metricTotalRecords')}
            </span>
            <div style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
              <Database size={18} />
            </div>
          </div>
          <p style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {totalRecordsCount}
          </p>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {totalRecordsCount === 0 ? t('noRecordsYet') : `${totalRecordsCount} ${t('recordsCount')}`}
          </span>
        </div>

        {/* Data Sources */}
        <div className="placeholder-card" style={{ padding: '1.25rem', borderLeft: dir === 'ltr' ? '4px solid #10b981' : undefined, borderRight: dir === 'rtl' ? '4px solid #10b981' : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {t('metricDataSources')}
            </span>
            <div style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
              <Layers size={18} />
            </div>
          </div>
          <p style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {dataSources.length}
          </p>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {dataSources.length > 0 ? dataSources.join(' • ') : '—'}
          </span>
        </div>

        {/* Custom Columns */}
        <div className="placeholder-card" style={{ padding: '1.25rem', borderLeft: dir === 'ltr' ? '4px solid #8b5cf6' : undefined, borderRight: dir === 'rtl' ? '4px solid #8b5cf6' : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {t('metricCustomFields')}
            </span>
            <div style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6' }}>
              <Layers size={18} />
            </div>
          </div>
          <p style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            {customColumns.length}
          </p>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {customColumns.length > 0 ? customColumns.map((c) => c.name).join(' • ') : '0'}
          </span>
        </div>

        {/* API Backend Health */}
        <div className="placeholder-card" style={{ padding: '1.25rem', borderLeft: dir === 'ltr' ? `4px solid ${isBackendHealthy ? '#10b981' : '#f59e0b'}` : undefined, borderRight: dir === 'rtl' ? `4px solid ${isBackendHealthy ? '#10b981' : '#f59e0b'}` : undefined }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <span style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {t('metricSystemHealth')}
            </span>
            <div style={{ padding: '0.4rem', borderRadius: 'var(--radius-sm)', backgroundColor: isBackendHealthy ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)', color: isBackendHealthy ? '#10b981' : '#f59e0b' }}>
              <Server size={18} />
            </div>
          </div>
          <p style={{ fontSize: '1.35rem', fontWeight: 800, color: isBackendHealthy ? '#10b981' : '#f59e0b' }}>
            {isBackendHealthy ? t('backendConnected') : t('backendDisconnected')}
          </p>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Port 5000: {isBackendHealthy ? 'HTTP 200 OK' : 'Offline / Checking'}
          </span>
        </div>
      </div>

      {/* ── Quick Actions Grid ── */}
      <div>
        <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.85rem', color: 'var(--text-primary)' }}>
          {t('quickActions')}
        </h3>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1rem',
          }}
        >
          <Link to="/records" style={{ textDecoration: 'none' }}>
            <div className="placeholder-card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'transform 0.2s, box-shadow 0.2s' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ padding: '0.6rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
                  <Database size={20} />
                </div>
                <div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>{t('records')}</h4>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('navToRecords')}</p>
                </div>
              </div>
              <ArrowIcon size={18} style={{ color: 'var(--text-muted)' }} />
            </div>
          </Link>

          <Link to="/import" style={{ textDecoration: 'none' }}>
            <div className="placeholder-card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'transform 0.2s, box-shadow 0.2s' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ padding: '0.6rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(16, 185, 129, 0.1)', color: '#10b981' }}>
                  <Upload size={20} />
                </div>
                <div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>{t('import')}</h4>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('navToImport')}</p>
                </div>
              </div>
              <ArrowIcon size={18} style={{ color: 'var(--text-muted)' }} />
            </div>
          </Link>

          <Link to="/export" style={{ textDecoration: 'none' }}>
            <div className="placeholder-card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'transform 0.2s, box-shadow 0.2s' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ padding: '0.6rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(59, 130, 246, 0.1)', color: '#3b82f6' }}>
                  <Download size={20} />
                </div>
                <div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>{t('export')}</h4>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('navToExport')}</p>
                </div>
              </div>
              <ArrowIcon size={18} style={{ color: 'var(--text-muted)' }} />
            </div>
          </Link>

          <Link to="/backup" style={{ textDecoration: 'none' }}>
            <div className="placeholder-card" style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'transform 0.2s, box-shadow 0.2s' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{ padding: '0.6rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'rgba(139, 92, 246, 0.1)', color: '#8b5cf6' }}>
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>{t('backup')}</h4>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{t('navToBackup')}</p>
                </div>
              </div>
              <ArrowIcon size={18} style={{ color: 'var(--text-muted)' }} />
            </div>
          </Link>
        </div>
      </div>

      {/* ── Recent Records Section & Architectural Status ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
        {/* Recent Records */}
        <div className="placeholder-card" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={18} style={{ color: 'var(--primary)' }} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {t('recentRecordsTitle')}
              </h3>
            </div>
            {records.length > 0 && (
              <Link to="/records" style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 600 }}>
                {t('viewAllRecords')}
              </Link>
            )}
          </div>

          {recentRecords.length === 0 ? (
            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Database size={32} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
              <p style={{ fontSize: '0.9rem', marginBottom: '1rem' }}>{t('noRecentRecords')}</p>
              <Link to="/records">
                <Button variant="outline" size="sm" icon={<Plus size={14} />}>
                  {t('addRecord')}
                </Button>
              </Link>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {recentRecords.map((r) => (
                <div
                  key={r.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.75rem 1rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-main)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--primary-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--primary)' }}>
                      <User size={16} />
                    </div>
                    <div>
                      <h5 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>{r.name}</h5>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', direction: 'ltr' }}>
                        <Phone size={12} /> {r.phone}
                      </span>
                    </div>
                  </div>
                  <div style={{ textAlign: dir === 'rtl' ? 'left' : 'right' }}>
                    <span style={{ fontSize: '0.75rem', padding: '0.15rem 0.5rem', borderRadius: '9999px', backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-color)', fontWeight: 500 }}>
                      {r.source || '—'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Operational Import Overview & Verified Connectivity */}
        <div className="placeholder-card" style={{ padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Upload size={18} style={{ color: 'var(--primary)' }} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {t('importOverviewTitle')}
              </h3>
            </div>
            <Link to="/import" style={{ fontSize: '0.85rem', color: 'var(--primary)', fontWeight: 600 }}>
              {t('import')}
            </Link>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>{t('totalImportsLabel')}</span>
              <p style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)' }}>{totalImports}</p>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>{t('successfulImportsLabel')}</span>
              <p style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981' }}>{successfulImports}</p>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block' }}>{t('attentionImportsLabel')}</span>
              <p style={{ fontSize: '1.25rem', fontWeight: 800, color: attentionImports > 0 ? '#f59e0b' : 'var(--text-secondary)' }}>{attentionImports}</p>
            </div>
          </div>

          {recentImports.length === 0 ? (
            <div style={{ padding: '1.25rem 1rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-color)' }}>
              <p style={{ fontSize: '0.85rem' }}>{t('noImportHistory')}</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
              {recentImports.map((batch) => {
                const isFailed = batch.status === 'failed';
                const hasErrors = batch.failed > 0;
                const badgeColor = isFailed ? '#ef4444' : hasErrors ? '#f59e0b' : '#10b981';
                return (
                  <div
                    key={batch.batchId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.65rem 0.9rem',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-main)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {batch.fileName}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {t('successfulRows')}: {batch.successful} • {t('skippedDuplicates')}: {batch.duplicates}
                        {batch.failed > 0 ? ` • ${t('failedRowsLabel')}: ${batch.failed}` : ''}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        color: badgeColor,
                        padding: '0.15rem 0.5rem',
                        borderRadius: '9999px',
                        border: `1px solid ${badgeColor}`,
                        backgroundColor: 'var(--bg-surface)',
                        flexShrink: 0,
                      }}
                    >
                      {batch.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Verified PostgreSQL & API Status */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 0.9rem', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', border: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              {t('dbConnectionLabel')}
            </span>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: dbReadiness.dbOk ? '#10b981' : '#f59e0b', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
              {dbReadiness.dbOk ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              {dbReadiness.dbOk
                ? `${t('dbConnected')}${dbReadiness.latencyMs !== null ? ` (${dbReadiness.latencyMs}ms)` : ''}`
                : t('dbDisconnected')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardPage;
