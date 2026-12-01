import React, { useState, useRef, useEffect } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useRecords } from '../../context/RecordsContext';
import { Button } from '../../components';
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  X,
  Play,
  RotateCcw,
  Sliders,
  Database,
  ArrowRight,
  ArrowLeft,
  Info,
  Clock,
  RefreshCw,
} from 'lucide-react';
import './ImportPage.css';

const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 500 MB

export const ImportPage = () => {
  const { t, dir } = useLanguage();
  const {
    importBatchFromFile,
    importHistory,
    isImportHistoryLoading,
    fetchImportHistory,
    lastImportResult,
    setLastImportResult,
  } = useRecords();
  const fileInputRef = useRef(null);

  // File state
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Import options
  const [delimiter, setDelimiter] = useState(',');
  const [hasHeader, setHasHeader] = useState(true);

  // Preview & Processing state
  const [sampleLines, setSampleLines] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [importError, setImportError] = useState('');

  // Ensure import history is fresh when visiting ImportPage
  useEffect(() => {
    fetchImportHistory();
  }, [fetchImportHistory]);

  const importResult = lastImportResult;

  // Read first N lines from text files for preview without loading entire file
  const readSampleLines = (file, maxLines = 6) => {
    return new Promise((resolve, reject) => {
      const sliceSize = Math.min(file.size, 64 * 1024); // first 64KB only
      const reader = new FileReader();
      const blob = file.slice(0, sliceSize);
      reader.onload = (e) => {
        try {
          const text = e.target.result;
          const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
          resolve(lines.slice(0, maxLines));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob, 'utf-8');
    });
  };

  // File selection validator
  const handleFile = async (file) => {
    if (!file) return;

    setFileError('');
    setImportError('');
    setLastImportResult(null);
    setSampleLines([]);

    // Check size <= 500 MB
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError(t('fileSizeExceeded'));
      setSelectedFile(null);
      return;
    }

    // Check extension
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['csv', 'txt', 'xlsx', 'xls'].includes(ext)) {
      setFileError(t('unsupportedFileType'));
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);

    // Read sample lines if text/csv/txt for preview
    if (ext === 'csv' || ext === 'txt') {
      try {
        const lines = await readSampleLines(file, 6);
        setSampleLines(lines);
      } catch (e) {
        console.warn('Could not read sample lines:', e);
      }
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleReset = () => {
    setSelectedFile(null);
    setFileError('');
    setImportError('');
    setSampleLines([]);
    setLastImportResult(null);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Execute Import via backend
  const handleStartImport = async () => {
    if (!selectedFile || isProcessing) return;

    const ext = selectedFile.name.split('.').pop().toLowerCase();

    // XLSX/XLS: surface a clear limitation notice, do not attempt upload
    if (ext === 'xlsx' || ext === 'xls') {
      setImportError(
        'ملفات Excel (.xlsx/.xls) غير مدعومة حالياً للاستيراد المباشر. يرجى حفظ الملف بصيغة CSV أو TXT وإعادة المحاولة.'
      );
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setImportError('');
    setLastImportResult(null);

    try {
      const result = await importBatchFromFile(
        selectedFile,
        { delimiter, hasHeader },
        (pct) => setProgress(pct)
      );

      setLastImportResult(result);
      setProgress(100);
    } catch (err) {
      const msg = err?.message || 'حدث خطأ غير متوقع أثناء الاستيراد';
      setImportError(msg);
      setProgress(0);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="page-container import-page-container">
      {/* ── Page Header ── */}
      <div>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--text-primary)' }}>
          {t('importTitle')}
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {t('importSubtitle')}
        </p>
      </div>

      {/* ── Backend Notice ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          padding: '0.85rem 1.1rem',
          borderRadius: 'var(--radius-sm)',
          backgroundColor: 'rgba(59, 130, 246, 0.08)',
          border: '1px solid rgba(59, 130, 246, 0.25)',
          fontSize: '0.85rem',
          color: 'var(--text-primary)',
        }}
      >
        <Info size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
        <span>
          الاستيراد يتم عبر خادم API بمعالجة streaming للملفات الكبيرة. الملفات المدعومة: CSV, TXT
          (حتى 500 ميغابايت). ملفات Excel تحتاج إلى تحويلها لـ CSV أولاً.
        </span>
      </div>

      {/* ── File Upload Dropzone ── */}
      {!selectedFile && (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
          style={{
            border: `2px dashed ${isDragging ? 'var(--primary)' : 'var(--border-color)'}`,
            borderRadius: 'var(--radius-md)',
            padding: '3.5rem 2rem',
            textAlign: 'center',
            backgroundColor: isDragging ? 'var(--primary-light)' : 'var(--bg-surface)',
            cursor: 'pointer',
            transition: 'all 0.2s',
          }}
        >
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => handleFile(e.target.files?.[0])}
            accept=".csv,.txt,.xlsx,.xls"
            style={{ display: 'none' }}
          />

          <div
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '50%',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
            }}
          >
            <Upload size={28} />
          </div>

          <h3 style={{ fontSize: '1.2rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
            {t('dropzoneTitle')}
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '500px', margin: '0 auto 1.5rem' }}>
            {t('dropzoneSubtitle')}
          </p>

          <Button variant="outline" size="md">
            {t('selectRestoreFile') || 'اختر ملفاً من جهازك'}
          </Button>

          {fileError && (
            <div
              style={{
                marginTop: '1.25rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                color: '#ef4444',
                fontSize: '0.85rem',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                padding: '0.5rem 1rem',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <AlertCircle size={16} />
              <span>{fileError}</span>
            </div>
          )}
        </div>
      )}

      {/* ── Selected File Configuration & Preview ── */}
      {selectedFile && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* File Meta Card */}
          <div className="placeholder-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div
                  style={{
                    width: '46px',
                    height: '46px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'rgba(16, 185, 129, 0.1)',
                    color: '#10b981',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FileSpreadsheet size={24} />
                </div>
                <div>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {selectedFile.name}
                  </h4>
                  <span style={{ fontSize: '0.825rem', color: 'var(--text-muted)' }}>
                    {formatFileSize(selectedFile.size)} • {selectedFile.type || 'Text/Spreadsheet'}
                  </span>
                </div>
              </div>

              <Button variant="ghost" size="sm" icon={<RotateCcw size={15} />} onClick={handleReset} disabled={isProcessing}>
                {t('cancel')}
              </Button>
            </div>
          </div>

          {/* Configuration Options */}
          <div className="placeholder-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', color: 'var(--primary)' }}>
              <Sliders size={18} />
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>{t('importOptions')}</h3>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
                  {t('delimiter')}
                </label>
                <select
                  value={delimiter}
                  onChange={(e) => setDelimiter(e.target.value)}
                  disabled={isProcessing}
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.85rem',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                    fontFamily: 'inherit',
                  }}
                >
                  <option value=",">{t('delimiterComma')}</option>
                  <option value=";">{t('delimiterSemicolon')}</option>
                  <option value="\t">{t('delimiterTab')}</option>
                  <option value="|">{t('delimiterPipe')}</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', marginTop: '1.5rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', cursor: 'pointer', fontSize: '0.875rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={hasHeader}
                    onChange={(e) => setHasHeader(e.target.checked)}
                    disabled={isProcessing}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--primary)' }}
                  />
                  <span>{t('hasHeaderRow')}</span>
                </label>
              </div>
            </div>
          </div>

          {/* Sample Lines Preview */}
          {sampleLines.length > 0 && (
            <div className="placeholder-card" style={{ padding: '1.5rem' }}>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
                {t('samplePreviewTitle')}
              </h4>
              <div
                style={{
                  backgroundColor: 'var(--bg-main)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.75rem 1rem',
                  fontFamily: 'monospace',
                  fontSize: '0.85rem',
                  overflowX: 'auto',
                  direction: 'ltr',
                  textAlign: 'left',
                }}
              >
                {sampleLines.map((line, idx) => (
                  <div key={idx} style={{ padding: '0.2rem 0', color: idx === 0 && hasHeader ? 'var(--primary)' : 'var(--text-secondary)' }}>
                    <span style={{ color: 'var(--text-muted)', userSelect: 'none', marginRight: '0.75rem' }}>{idx + 1}:</span>
                    {line}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Excel format notice */}
          {['xlsx', 'xls'].includes(selectedFile.name.split('.').pop().toLowerCase()) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.85rem 1.1rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                fontSize: '0.85rem',
                color: 'var(--text-primary)',
              }}
            >
              <AlertCircle size={18} style={{ color: '#f59e0b', flexShrink: 0 }} />
              <span>
                ملفات Excel (.xlsx/.xls) غير مدعومة للاستيراد المباشر. يرجى فتح الملف في Excel وحفظه بصيغة
                "CSV (محدد بفاصلة)" ثم رفعه مجدداً.
              </span>
            </div>
          )}

          {/* Import error banner */}
          {importError && (
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.75rem',
                padding: '1rem 1.1rem',
                borderRadius: 'var(--radius-sm)',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.3)',
                fontSize: '0.875rem',
                color: '#dc2626',
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
              <div>
                <p style={{ fontWeight: 700, marginBottom: '0.25rem' }}>فشل الاستيراد</p>
                <p style={{ color: 'var(--text-secondary)' }}>{importError}</p>
              </div>
            </div>
          )}

          {/* Progress bar */}
          {isProcessing && (
            <div className="placeholder-card" style={{ padding: '1.5rem', textAlign: 'center' }}>
              <p style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '0.75rem', color: 'var(--text-primary)' }}>
                {t('importProgress')} ({progress}%)
              </p>
              <div style={{ width: '100%', height: '8px', backgroundColor: 'var(--bg-main)', borderRadius: '9999px', overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', backgroundColor: 'var(--primary)', transition: 'width 0.3s' }} />
              </div>
            </div>
          )}

          {/* Action Button */}
          {!importResult && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <Button variant="secondary" onClick={handleReset} disabled={isProcessing}>
                {t('cancel')}
              </Button>
              <Button
                variant="primary"
                icon={<Play size={16} />}
                onClick={handleStartImport}
                isLoading={isProcessing}
                disabled={isProcessing}
              >
                {t('startImportBtn')}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Import Result Summary (persists across navigation in session) */}
      {importResult && (
        <div
          className="placeholder-card"
          style={{
            padding: '1.5rem',
            backgroundColor:
              importResult.failed > 0 || importResult.duplicates > 0
                ? 'rgba(245, 158, 11, 0.04)'
                : 'rgba(16, 185, 129, 0.05)',
            border: `1px solid ${
              importResult.failed > 0 || importResult.duplicates > 0
                ? 'rgba(245, 158, 11, 0.3)'
                : 'rgba(16, 185, 129, 0.3)'
            }`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#10b981' }}>
              <CheckCircle2 size={22} />
              <h4 style={{ fontSize: '1.1rem', fontWeight: 700 }}>{t('importComplete')}</h4>
            </div>
            {importResult.fileName && (
              <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {importResult.fileName}
              </span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', marginTop: '0.5rem' }}>
            <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block' }}>{t('totalRowsRead')}</span>
              <p style={{ fontSize: '1.25rem', fontWeight: 800 }}>{importResult.totalRows}</p>
            </div>
            <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block' }}>{t('successfulRows')}</span>
              <p style={{ fontSize: '1.25rem', fontWeight: 800, color: '#10b981' }}>{importResult.successful}</p>
            </div>
            <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block' }}>{t('skippedDuplicates')}</span>
              <p style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-secondary)' }}>{importResult.duplicates}</p>
            </div>
            {importResult.failed > 0 && (
              <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', border: '1px solid rgba(239,68,68,0.3)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block' }}>{t('failedRowsLabel')}</span>
                <p style={{ fontSize: '1.25rem', fontWeight: 800, color: '#ef4444' }}>{importResult.failed}</p>
              </div>
            )}
          </div>

          {/* Validation Errors Sample */}
          {importResult.errorsSample && importResult.errorsSample.length > 0 && (
            <div style={{ marginTop: '1.25rem' }}>
              <p style={{ fontSize: '0.875rem', fontWeight: 700, color: '#dc2626', marginBottom: '0.5rem' }}>
                عينة من الأسطر التي فشل التحقق منها (أول {importResult.errorsSample.length} خطأ):
              </p>
              <div
                style={{
                  backgroundColor: 'rgba(239, 68, 68, 0.04)',
                  border: '1px solid rgba(239,68,68,0.2)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '0.75rem',
                  fontFamily: 'monospace',
                  fontSize: '0.8rem',
                  direction: 'ltr',
                  textAlign: 'left',
                  maxHeight: '200px',
                  overflowY: 'auto',
                }}
              >
                {importResult.errorsSample.map((e, idx) => (
                  <div key={idx} style={{ padding: '0.2rem 0', color: 'var(--text-secondary)' }}>
                    <span style={{ color: '#ef4444' }}>السطر {e.row}:</span>{' '}
                    {e.reason} — <span style={{ color: 'var(--text-muted)' }}>{e.raw}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Action after import completes */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
            <Button variant="outline" size="sm" icon={<RotateCcw size={15} />} onClick={handleReset}>
              {t('importAnotherFile')}
            </Button>
          </div>
        </div>
      )}

      {/* ── Persistent Import History (from PostgreSQL import_batches) ── */}
      <div className="placeholder-card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Clock size={18} style={{ color: 'var(--primary)' }} />
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {t('importHistoryTitle')}
            </h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw size={14} />}
            onClick={() => fetchImportHistory()}
            disabled={isImportHistoryLoading}
          >
            {t('refreshBtn')}
          </Button>
        </div>

        {isImportHistoryLoading && importHistory.length === 0 ? (
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', padding: '1rem 0' }}>
            {t('loadingData')}
          </p>
        ) : importHistory.length === 0 ? (
          <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', padding: '1rem 0' }}>
            {t('noImportHistory')}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {importHistory.map((batch) => {
              const isFailed = batch.status === 'failed';
              const isCompleted = batch.status === 'completed';
              const statusColor = isFailed ? '#ef4444' : isCompleted ? '#10b981' : '#f59e0b';
              return (
                <div
                  key={batch.batchId}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    padding: '0.85rem 1rem',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: 'var(--bg-main)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <FileText size={18} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                    <div>
                      <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block' }}>
                        {batch.fileName}
                      </span>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {batch.createdAt ? new Date(batch.createdAt).toLocaleString() : '—'}
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap', fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {t('totalRowsRead')}: <strong>{batch.totalRows}</strong>
                    </span>
                    <span style={{ color: '#10b981' }}>
                      {t('successfulRows')}: <strong>{batch.successful}</strong>
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {t('skippedDuplicates')}: <strong>{batch.duplicates}</strong>
                    </span>
                    {batch.failed > 0 && (
                      <span style={{ color: '#ef4444' }}>
                        {t('failedRowsLabel')}: <strong>{batch.failed}</strong>
                      </span>
                    )}
                    <span
                      style={{
                        padding: '0.15rem 0.55rem',
                        borderRadius: '9999px',
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        color: statusColor,
                        backgroundColor: 'var(--bg-surface)',
                        border: `1px solid ${statusColor}`,
                      }}
                    >
                      {batch.status}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ImportPage;
