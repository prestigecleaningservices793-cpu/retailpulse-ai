import { RotateCcw } from 'lucide-react';
import type { FilterState, RetailModel } from '@/src/types/retail';
import { formatMonthLabel } from '@/src/lib/formatters';

interface FilterBarProps {
  model: RetailModel;
  filters: FilterState;
  onChange: (next: FilterState) => void;
}

export function FilterBar({ model, filters, onChange }: FilterBarProps) {
  const months = model.cleaningReport.availableMonths;
  const hasSept2026 = months.includes('2026-09');

  const categories = Array.from(new Set(model.sales.map((s) => s.category))).sort();
  const channels = Array.from(new Set(model.sales.map((s) => s.channel))).sort();
  const locationOptions = Array.from(
    new Map(model.sales.map((s) => [s.locationId, s.locationName])).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));

  const hasActiveFilters =
    filters.month !== 'all' ||
    filters.locationId !== 'all' ||
    filters.category !== 'all' ||
    filters.channel !== 'all';

  return (
    <div className="bg-[var(--rp-bg-card)] border-b border-[var(--rp-border)] transition-colors duration-200 no-print">
      <div className="px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-[var(--rp-text-secondary)]">
          <span>Period</span>
          <select
            value={filters.month}
            onChange={(e) => onChange({ ...filters, month: e.target.value })}
            className="text-xs font-medium rp-input rounded-lg px-2.5 py-1.5 cursor-pointer"
          >
            <option value="all">All periods</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-[var(--rp-text-secondary)]">
          <span>Location</span>
          <select
            value={filters.locationId}
            onChange={(e) => onChange({ ...filters, locationId: e.target.value })}
            className="text-xs font-medium rp-input rounded-lg px-2.5 py-1.5 max-w-[180px] cursor-pointer"
          >
            <option value="all">All locations</option>
            {locationOptions.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-[var(--rp-text-secondary)]">
          <span>Category</span>
          <select
            value={filters.category}
            onChange={(e) => onChange({ ...filters, category: e.target.value })}
            className="text-xs font-medium rp-input rounded-lg px-2.5 py-1.5 max-w-[180px] cursor-pointer"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <label className="flex items-center gap-2 text-xs text-[var(--rp-text-secondary)]">
          <span>Channel</span>
          <select
            value={filters.channel}
            onChange={(e) => onChange({ ...filters, channel: e.target.value })}
            className="text-xs font-medium rp-input rounded-lg px-2.5 py-1.5 cursor-pointer"
          >
            <option value="all">All channels</option>
            {channels.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center gap-2 ml-auto">
          {hasSept2026 && filters.month !== '2026-09' && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  month: '2026-09',
                  locationId: 'all',
                  category: 'all',
                  channel: 'all',
                })
              }
              className="px-3 py-1.5 text-xs font-medium text-[var(--rp-champagne)] bg-[var(--rp-champagne-soft)] border border-[var(--rp-champagne)]/30 hover:bg-[var(--rp-champagne)]/20 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              Focus Sep 2026
            </button>
          )}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  month: 'all',
                  locationId: 'all',
                  category: 'all',
                  channel: 'all',
                })
              }
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rp-btn-secondary rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
