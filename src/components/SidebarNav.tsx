import {
  LayoutDashboard,
  Package,
  Users,
  Sparkles,
  ShieldCheck,
  Upload,
  Trash2,
  X,
} from 'lucide-react';
import type { CleaningReport, ViewId } from '@/src/types/retail';
import { formatBytes, formatInteger } from '@/src/lib/formatters';

interface SidebarNavProps {
  activeView: ViewId;
  onSelectView: (view: ViewId) => void;
  cleaningReport: CleaningReport;
  onOpenUploadModal: () => void;
  onClearData: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: ViewId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Executive Overview', icon: LayoutDashboard },
  { id: 'products', label: 'Product & Location', icon: Package },
  { id: 'customers', label: 'Customer Intelligence', icon: Users },
  { id: 'insights', label: 'AI Insight Centre', icon: Sparkles },
  { id: 'quality', label: 'Data Quality & Audit', icon: ShieldCheck },
];

export function SidebarNav({
  activeView,
  onSelectView,
  cleaningReport,
  onOpenUploadModal,
  onClearData,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const handleSelect = (id: ViewId) => {
    onSelectView(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[var(--rp-bg-sidebar)] border-r border-[var(--rp-border)] transition-colors duration-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-[var(--rp-border)] shrink-0">
        <span className="font-display text-lg font-bold tracking-tight text-[var(--rp-text-primary)] whitespace-nowrap">
          RetailPulse <span className="text-[var(--rp-champagne)]">AI</span>
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)] hover:bg-[var(--rp-bg-raised)] rounded-lg cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-left whitespace-nowrap cursor-pointer border ${
                active
                  ? 'bg-[var(--rp-accent-soft)] text-[var(--rp-accent)] border-[var(--rp-accent)]/30'
                  : 'text-[var(--rp-text-secondary)] border-transparent hover:text-[var(--rp-text-primary)] hover:bg-[var(--rp-bg-raised)]'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--rp-accent)]' : ''}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[var(--rp-border)] shrink-0">
        <div className="text-xs text-[var(--rp-text-secondary)] mb-1">Active workbook</div>
        <div
          className="text-sm font-medium text-[var(--rp-text-primary)] truncate"
          title={cleaningReport.fileName}
        >
          {cleaningReport.fileName}
        </div>
        <div className="text-xs text-[var(--rp-text-secondary)] mt-1 font-mono tabular-nums">
          {formatInteger(cleaningReport.cleanSalesCount)} rows · {formatBytes(cleaningReport.fileSizeBytes)}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onOpenUploadModal();
            }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rp-btn-secondary rounded-lg whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Replace
          </button>
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onClearData();
            }}
            className="inline-flex items-center justify-center p-1.5 text-[var(--rp-text-secondary)] hover:text-[var(--rp-negative-text)] bg-[var(--rp-bg-card)] border border-[var(--rp-border)] hover:border-[var(--rp-negative-border)] hover:bg-[var(--rp-negative-soft)] rounded-lg cursor-pointer"
            title="Clear workbook from browser storage"
            aria-label="Clear workbook from browser storage"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-[248px] z-30">
        {navContent}
      </aside>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[var(--rp-backdrop)]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[85vw] h-full z-10">{navContent}</aside>
        </div>
      )}
    </>
  );
}
