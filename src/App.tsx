/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Menu, Printer, Upload, X } from 'lucide-react';
import type { FilterState, RetailModel, ViewId } from '@/src/types/retail';
import { parseExcelBuffer } from '@/src/lib/excelIngestion';
import { buildCleanRetailModel } from '@/src/lib/cleaningPipeline';
import { computeAnalyticsSnapshot } from '@/src/lib/analyticsEngine';
import { downloadPrintableA4Report } from '@/src/lib/printReport';
import { ThemeToggleButton } from '@/src/lib/theme';
import {
  clearWorkbookLocally,
  loadWorkbookLocally,
  saveWorkbookLocally,
} from '@/src/lib/storage';
import { WorkbookUploadView } from '@/src/components/WorkbookUploadView';
import { SidebarNav } from '@/src/components/SidebarNav';
import { FilterBar } from '@/src/components/FilterBar';
import { ExecutiveOverviewView } from '@/src/components/views/ExecutiveOverviewView';
import { ProductLocationView } from '@/src/components/views/ProductLocationView';
import { CustomerIntelligenceView } from '@/src/components/views/CustomerIntelligenceView';
import { AiInsightCentreView } from '@/src/components/views/AiInsightCentreView';
import { DataQualityAuditView } from '@/src/components/views/DataQualityAuditView';

const VIEW_TITLES: Record<ViewId, string> = {
  overview: 'Executive Overview',
  products: 'Product & Location Explorer',
  customers: 'Customer Intelligence',
  insights: 'AI Insight Centre',
  quality: 'Data Quality & Audit',
};

const DEFAULT_FILTERS: FilterState = {
  month: 'all',
  locationId: 'all',
  category: 'all',
  channel: 'all',
};

export default function App() {
  const [model, setModel] = useState<RetailModel | null>(null);
  const [activeView, setActiveView] = useState<ViewId>('overview');
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [isLoading, setIsLoading] = useState(false);
  const [isRestoring, setIsRestoring] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);
  const printTimerRef = useRef<number | null>(null);

  const processBuffer = async (
    buffer: ArrayBuffer,
    fileName: string,
    fileSizeBytes: number,
    persist: boolean,
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const parsed = await parseExcelBuffer(buffer, fileName, fileSizeBytes);
      if (!parsed || !parsed.sheets || typeof parsed.sheets !== 'object') {
        throw new Error('Excel parser did not return a valid worksheet collection.');
      }
      if (!parsed.sheets.sales) {
        throw new Error(
          `Could not locate a "Sales" worksheet. Found tabs: ${parsed.allSheetNames.join(', ') || 'none'}.`,
        );
      }
      const cleaned = buildCleanRetailModel(parsed);
      setModel(cleaned);
      setFilters(DEFAULT_FILTERS);
      setUploadModalOpen(false);
      if (persist) {
        await saveWorkbookLocally({
          fileName,
          fileSizeBytes,
          savedAt: new Date().toISOString(),
          buffer,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to parse the selected Excel file. Please ensure it is a valid Excel workbook (.xlsx, .xlsm, or .xls).',
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    loadWorkbookLocally()
      .then((stored) => {
        if (!active || !stored) return;
        return processBuffer(stored.buffer, stored.fileName, stored.fileSizeBytes, false);
      })
      .finally(() => {
        if (active) setIsRestoring(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleFileSelected = async (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xlsm') && !lower.endsWith('.xls')) {
      setError('Please upload an Excel workbook ending in .xlsx, .xlsm, or .xls.');
      return;
    }
    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      setError('Workbook exceeds the 25 MB browser processing limit.');
      return;
    }
    const buffer = await file.arrayBuffer();
    await processBuffer(buffer, file.name, file.size, true);
  };

  const handleClearData = async () => {
    await clearWorkbookLocally();
    setModel(null);
    setFilters(DEFAULT_FILTERS);
    setActiveView('overview');
  };

  useEffect(() => {
    return () => {
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
      }
    };
  }, []);

  const handlePrintReport = () => {
    setPrintBlockedNotice(false);
    if (printTimerRef.current !== null) {
      window.clearTimeout(printTimerRef.current);
      printTimerRef.current = null;
    }

    let printEventFired = false;
    const onBeforePrint = () => {
      printEventFired = true;
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
        printTimerRef.current = null;
      }
      window.removeEventListener('beforeprint', onBeforePrint);
    };

    window.addEventListener('beforeprint', onBeforePrint);

    try {
      window.print();
    } catch {
      window.removeEventListener('beforeprint', onBeforePrint);
      setPrintBlockedNotice(true);
      return;
    }

    // In sandboxed preview iframes without allow-modals, Chromium silently
    // ignores window.print() without throwing and never fires beforeprint.
    printTimerRef.current = window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      printTimerRef.current = null;
      if (!printEventFired) {
        setPrintBlockedNotice(true);
      }
    }, 350);
  };

  const snapshot = useMemo(() => {
    if (!model) return null;
    return computeAnalyticsSnapshot(model, filters);
  }, [model, filters]);

  if (isRestoring) {
    return (
      <div className="min-h-screen bg-[var(--rp-bg-canvas)] flex items-center justify-center p-6">
        <div className="text-sm text-[var(--rp-text-secondary)]">Loading workspace…</div>
      </div>
    );
  }

  if (!model || !snapshot) {
    return (
      <WorkbookUploadView
        onFileSelected={handleFileSelected}
        isLoading={isLoading}
        error={error}
        onDismissError={() => setError(null)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[var(--rp-bg-canvas)] text-[var(--rp-text-primary)] flex transition-colors duration-200">
      <SidebarNav
        activeView={activeView}
        onSelectView={setActiveView}
        cleaningReport={model.cleaningReport}
        onOpenUploadModal={() => setUploadModalOpen(true)}
        onClearData={() => void handleClearData()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 lg:ml-[248px] flex flex-col min-w-0 print-shell-content">
        {/* Top Bar Contract: Breadcrumb + Theme Switch + Print/Upload actions */}
        <header className="sticky top-0 z-20 h-16 bg-[var(--rp-bg-card)] border-b border-[var(--rp-border)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 transition-colors duration-200 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)] hover:bg-[var(--rp-bg-raised)] rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-[var(--rp-text-secondary)] whitespace-nowrap hidden sm:inline">BrightMart Retail</span>
              <span className="text-[var(--rp-border-strong)] hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-display font-semibold text-[var(--rp-text-primary)] truncate">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton />
            <button
              type="button"
              onClick={handlePrintReport}
              aria-label="Print Report"
              title="Print Report"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rp-btn-secondary rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print Report</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rp-btn-primary rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload Workbook</span>
            </button>
          </div>
        </header>

        {activeView !== 'quality' && (
          <FilterBar model={model} filters={filters} onChange={setFilters} />
        )}

        {printBlockedNotice && (
          <div
            role="status"
            className="bg-[var(--rp-warning-soft)] border-b border-[var(--rp-warning-border)] px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--rp-text-primary)] no-print"
          >
            <div>
              <span className="font-semibold text-[var(--rp-warning-text)]">Print dialog blocked by this preview frame.</span>{' '}
              Open this app in a standalone browser tab to print directly, or download the formatted A4 report below.
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  downloadPrintableA4Report({
                    title: VIEW_TITLES[activeView],
                    sourceFileName: model.cleaningReport.fileName,
                    snapshot,
                    cleaningSummaryLine: `${model.cleaningReport.duplicateRowsRemoved} duplicates removed · ${model.cleaningReport.cancelledRowsPreserved} cancelled excl. · ${model.cleaningReport.matchedReturnsCount} returns allocated`,
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold rp-btn-primary rounded-lg whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Printable A4 Report
              </button>
              <button
                type="button"
                onClick={() => setPrintBlockedNotice(false)}
                className="p-1.5 text-[var(--rp-warning-text)] hover:opacity-80 rounded-lg cursor-pointer"
                aria-label="Dismiss print notice"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {/* Print-only report title banner so headings remain intact when header/sidebar are hidden */}
          <div className="hidden print-header">
            <div>
              <div className="text-xs font-medium text-[#087F78]">BrightMart Retail · RetailPulse AI</div>
              <h1 className="font-display text-xl font-bold text-[#172B2A] mt-0.5">
                {VIEW_TITLES[activeView]}
              </h1>
            </div>
            <div className="text-right text-[11px] text-[#627572] font-mono tabular-nums">
              <div>Source: {model.cleaningReport.fileName}</div>
              <div>
                Printed:{' '}
                {new Intl.DateTimeFormat('en-GB', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }).format(new Date())}
              </div>
            </div>
          </div>

          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2 text-xs text-[var(--rp-text-secondary)] print-meta-bar">
            <span>
              Reporting period: <span className="font-medium text-[var(--rp-text-primary)]">{snapshot.periodLabel}</span>
            </span>
            <span className="font-mono tabular-nums">
              {model.cleaningReport.duplicateRowsRemoved} duplicates removed ·{' '}
              {model.cleaningReport.cancelledRowsPreserved} cancelled excl. ·{' '}
              {model.cleaningReport.matchedReturnsCount} returns allocated
            </span>
          </div>

          {activeView === 'overview' && (
            <ExecutiveOverviewView
              snapshot={snapshot}
              filters={filters}
              onChangeFilters={setFilters}
              onNavigate={setActiveView}
            />
          )}
          {activeView === 'products' && <ProductLocationView model={model} snapshot={snapshot} />}
          {activeView === 'customers' && <CustomerIntelligenceView model={model} snapshot={snapshot} />}
          {activeView === 'insights' && <AiInsightCentreView model={model} snapshot={snapshot} />}
          {activeView === 'quality' && <DataQualityAuditView model={model} snapshot={snapshot} />}
        </main>
      </div>

      {/* Replace Workbook Modal */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 no-print">
          <div
            className="fixed inset-0 bg-[var(--rp-backdrop)]"
            onClick={() => setUploadModalOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-2xl rp-card rounded-xl max-h-[90vh] overflow-y-auto">
            <WorkbookUploadView
              onFileSelected={handleFileSelected}
              isLoading={isLoading}
              error={error}
              onDismissError={() => setError(null)}
              isModal
              onCloseModal={() => setUploadModalOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
