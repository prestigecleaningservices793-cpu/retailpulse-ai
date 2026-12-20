import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Upload, FileSpreadsheet, Download, Check, AlertCircle, X } from 'lucide-react';
import { downloadBlankTemplate } from '@/src/lib/excelIngestion';
import { ThemeToggleButton } from '@/src/lib/theme';

interface WorkbookUploadViewProps {
  onFileSelected: (file: File) => Promise<void>;
  isLoading: boolean;
  error: string | null;
  onDismissError: () => void;
  isModal?: boolean;
  onCloseModal?: () => void;
}

const EXPECTED_SHEETS = [
  { name: 'Sales', role: 'Order lines, dates, prices, unit costs, discounts, statuses' },
  { name: 'Products', role: 'SKUs, categories, subcategories, catalog price & cost' },
  { name: 'Customers', role: 'Customer profiles, segments, acquisition sources' },
  { name: 'Locations', role: 'Store names, cities, regions, primary channels' },
  { name: 'Targets', role: 'Monthly revenue, margin & order targets by location' },
  { name: 'Returns', role: 'Return lines linked back to original sales & dates' },
  { name: 'Dictionary', role: 'Field definitions and metric governance notes' },
  { name: 'Start Here', role: 'Workbook orientation and project brief context' },
];

const PIPELINE_STEPS = [
  'Reads and validates all six business tables plus Dictionary and Start Here',
  'Identifies and removes duplicate sales rows with full row-level audit logging',
  'Standardises inconsistent casing, spacing, channels, statuses, and labels',
  'Replaces missing acquisition sources with Unknown for honest attribution',
  'Preserves cancelled orders while excluding them from completed-order KPIs',
  'Allocates returns to original sales records, dates, and transaction unit costs',
  'Maintains grain-safe joins so sales, returns, and targets are never duplicated',
];

export function WorkbookUploadView({
  onFileSelected,
  isLoading,
  error,
  onDismissError,
  isModal = false,
  onCloseModal,
}: WorkbookUploadViewProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    await onFileSelected(file);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await handleFiles(e.dataTransfer.files);
  };

  const handleInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    await handleFiles(e.target.files);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  return (
    <div className={isModal ? 'w-full text-[var(--rp-text-primary)]' : 'min-h-screen bg-[var(--rp-bg-canvas)] text-[var(--rp-text-primary)] flex flex-col transition-colors duration-200'}>
      {!isModal && (
        <header className="w-full border-b border-[var(--rp-border)] bg-[var(--rp-bg-card)] transition-colors duration-200">
          <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <span className="font-display text-lg font-bold tracking-tight text-[var(--rp-text-primary)] whitespace-nowrap shrink-0">
              RetailPulse <span className="text-[var(--rp-champagne)]">AI</span>
            </span>
            <nav className="hidden md:flex items-center gap-6 text-sm text-[var(--rp-text-secondary)]">
              <a href="#upload" className="hover:text-[var(--rp-text-primary)] whitespace-nowrap shrink-0">
                Data Import
              </a>
              <a href="#worksheets" className="hover:text-[var(--rp-text-primary)] whitespace-nowrap shrink-0">
                Worksheets
              </a>
              <a href="#pipeline" className="hover:text-[var(--rp-text-primary)] whitespace-nowrap shrink-0">
                Preparation Rules
              </a>
            </nav>
            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggleButton />
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={isLoading}
                className="px-4 py-2 text-xs font-semibold rp-btn-primary rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {isLoading ? 'Processing…' : 'Upload Workbook'}
              </button>
            </div>
          </div>
        </header>
      )}

      <div className={isModal ? 'p-6' : 'max-w-[1200px] w-full mx-auto px-6 py-12 flex-1'}>
        {isModal && (
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="text-xl font-semibold text-[var(--rp-text-primary)]">Replace Active Workbook</h2>
              <p className="text-sm text-[var(--rp-text-secondary)] mt-1">
                Upload an updated Excel file to re-run cleaning, validation, and all KPI calculations.
              </p>
            </div>
            {onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                className="p-2 text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)] rounded-lg hover:bg-[var(--rp-bg-raised)] cursor-pointer"
                aria-label="Close upload dialog"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {!isModal && (
          <div className="mb-10 max-w-2xl">
            <p className="text-xs font-medium text-[var(--rp-champagne)] tracking-wide mb-3">
              BrightMart Retail · UK Operational Intelligence
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--rp-text-primary)] leading-tight">
              Upload your retail workbook to run live revenue intelligence
            </h1>
            <p className="mt-4 text-base text-[var(--rp-text-secondary)] leading-relaxed">
              Every chart, KPI, benchmark reconciliation, and AI recommendation is calculated directly
              from your uploaded <span className="font-mono text-sm text-[var(--rp-text-primary)]">RetailPulse_AI_Sample_Dataset.xlsx</span>{' '}
              workbook in browser memory. No fabricated figures or placeholder dashboards are substituted.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start justify-between gap-4 p-4 rounded-xl bg-[var(--rp-negative-soft)] border border-[var(--rp-negative-border)] text-[var(--rp-text-primary)]"
          >
            <div className="flex items-start gap-3 text-sm">
              <AlertCircle className="w-4 h-4 text-[var(--rp-negative-text)] shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-[var(--rp-negative-text)]">Workbook import error</p>
                <p className="text-[var(--rp-text-primary)] mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="text-[var(--rp-negative-text)] hover:opacity-80 p-1 cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          id="upload"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`rp-card rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
            isDragging
              ? 'border-[var(--rp-accent)] bg-[var(--rp-accent-soft)]'
              : 'border-[var(--rp-border-strong)] hover:border-[var(--rp-accent)]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.xlsm,.xls"
            className="hidden"
            onChange={handleInputChange}
          />
          <div className="w-12 h-12 rounded-xl bg-[var(--rp-accent-soft)] text-[var(--rp-accent)] border border-[var(--rp-accent)]/25 flex items-center justify-center mx-auto mb-4">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-semibold text-[var(--rp-text-primary)]">
            {isLoading ? 'Parsing and cleaning workbook…' : 'Drop RetailPulse_AI_Sample_Dataset.xlsx here'}
          </h2>
          <p className="text-sm text-[var(--rp-text-secondary)] mt-1.5 max-w-md mx-auto">
            Accepts standard Excel workbooks (.xlsx, .xlsm, .xls). All eight expected worksheets are
            validated and processed locally inside your browser.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rp-btn-primary rounded-lg whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              {isLoading ? 'Processing Workbook…' : 'Select Excel File'}
            </button>
            <button
              type="button"
              onClick={() => {
                void downloadBlankTemplate();
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rp-btn-secondary rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Blank Template
            </button>
          </div>
        </div>

        {!isModal && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mt-10 items-stretch">
            <section id="worksheets" className="lg:col-span-7 rp-card rounded-xl p-6">
              <div className="flex items-baseline justify-between gap-4 mb-4">
                <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Expected Workbook Worksheets</h3>
                <span className="text-xs text-[var(--rp-text-secondary)]">6 business tables · 2 reference tabs</span>
              </div>
              <div className="divide-y divide-[var(--rp-border)]">
                {EXPECTED_SHEETS.map((s, idx) => (
                  <div key={s.name} className="py-2.5 flex items-baseline justify-between gap-4 text-sm">
                    <div className="flex items-baseline gap-3 shrink-0">
                      <span className="font-mono text-xs text-[var(--rp-champagne)] tabular-nums w-5">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="font-medium text-[var(--rp-text-primary)]">{s.name}</span>
                    </div>
                    <span className="text-[var(--rp-text-secondary)] text-right text-xs sm:text-sm">{s.role}</span>
                  </div>
                ))}
              </div>
            </section>

            <section id="pipeline" className="lg:col-span-5 rp-card rounded-xl p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-base font-semibold text-[var(--rp-text-primary)] mb-4">Automated Data Preparation</h3>
                <ul className="space-y-2.5">
                  {PIPELINE_STEPS.map((step) => (
                    <li key={step} className="flex items-start gap-2.5 text-sm text-[var(--rp-text-secondary)]">
                      <Check className="w-4 h-4 text-[var(--rp-accent)] shrink-0 mt-0.5" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6 pt-4 border-t border-[var(--rp-border)] text-xs text-[var(--rp-text-secondary)]">
                Once loaded, the platform automatically reconciles September 2026 against the project
                brief validation benchmarks and logs every cleaning action transparently.
              </div>
            </section>
          </div>
        )}
      </div>

      {!isModal && (
        <footer className="border-t border-[var(--rp-border)] bg-[var(--rp-bg-card)] transition-colors duration-200">
          <div className="max-w-[1200px] mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--rp-text-secondary)]">
            <span>RetailPulse AI · BrightMart Retail (UK)</span>
            <span>Standalone browser-local analytics workbook processor</span>
          </div>
        </footer>
      )}
    </div>
  );
}
