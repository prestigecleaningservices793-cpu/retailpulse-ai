import { CheckCircle2, AlertTriangle, MinusCircle } from 'lucide-react';
import type { BenchmarkRow } from '@/src/types/retail';
import { formatGBP, formatInteger, formatPercent } from '@/src/lib/formatters';
import { MetricIconBadge, type MetricAccentKind } from '@/src/components/MetricAccent';

const BENCHMARK_METRIC_ACCENT: Record<string, { kind: MetricAccentKind; valueClass: string }> = {
  grossMarginPct: { kind: 'grossMargin', valueClass: 'text-[var(--rp-champagne)]' },
  averageOrderValue: { kind: 'aov', valueClass: 'text-[var(--rp-accent)]' },
  gapToTarget: { kind: 'shortfall', valueClass: 'text-[var(--rp-negative-text)]' },
};

interface BenchmarkValidationPanelProps {
  rows: BenchmarkRow[];
  available: boolean;
  compact?: boolean;
}

function formatByKind(value: number | null, kind: BenchmarkRow['format']): string {
  if (value === null) return '—';
  switch (kind) {
    case 'currency':
      return formatGBP(value, 0);
    case 'currencyExact':
      return formatGBP(value, 2);
    case 'percent':
      return formatPercent(value, 2);
    case 'integer':
      return formatInteger(value);
  }
}

export function BenchmarkValidationPanel({
  rows,
  available,
  compact = false,
}: BenchmarkValidationPanelProps) {
  const matchCount = rows.filter((r) => r.status === 'match').length;
  const varianceCount = rows.filter((r) => r.status === 'variance').length;

  return (
    <section className="rp-card rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-[var(--rp-border)] flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">
            September 2026 Validation Benchmarks
          </h3>
          <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
            Live workbook calculations (all locations, unfiltered Sep 2026) compared against the project brief reference figures.
          </p>
        </div>
        <div className="text-xs font-medium text-[var(--rp-champagne)] tabular-nums">
          {available
            ? `${matchCount} of ${rows.length} matched${varianceCount > 0 ? ` · ${varianceCount} variance` : ''}`
            : 'No Sep 2026 data in workbook'}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[var(--rp-border)] bg-[var(--rp-bg-raised)] text-xs font-medium text-[var(--rp-text-secondary)]">
              <th className="text-left px-5 py-2.5">Metric</th>
              <th className="text-right px-4 py-2.5 whitespace-nowrap">Brief Reference</th>
              <th className="text-right px-4 py-2.5 whitespace-nowrap">Calculated</th>
              {!compact && <th className="text-right px-4 py-2.5 whitespace-nowrap">Variance</th>}
              <th className="text-left px-5 py-2.5 whitespace-nowrap">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rp-border)]">
            {rows.map((r) => {
              const accent = BENCHMARK_METRIC_ACCENT[r.key];
              const isShortfallGap =
                r.key === 'gapToTarget' && r.calculatedValue !== null && r.calculatedValue > 0;
              const valueTone =
                r.key === 'gapToTarget'
                  ? isShortfallGap
                    ? 'text-[var(--rp-negative-text)]'
                    : 'text-[var(--rp-text-primary)]'
                  : accent
                    ? accent.valueClass
                    : 'text-[var(--rp-text-primary)]';

              return (
                <tr key={r.key} className="rp-row-hover">
                  <td className="px-5 py-2.5 font-medium text-[var(--rp-text-primary)]">
                    <span className="inline-flex items-center gap-2">
                      {accent && (r.key !== 'gapToTarget' || isShortfallGap || r.calculatedValue === null) && (
                        <MetricIconBadge metric={accent.kind} size="xs" />
                      )}
                      <span>{r.metric}</span>
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-xs text-[var(--rp-text-secondary)] tabular-nums whitespace-nowrap">
                    {formatByKind(r.referenceValue, r.format)}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono text-xs font-medium tabular-nums whitespace-nowrap ${valueTone}`}>
                    {formatByKind(r.calculatedValue, r.format)}
                  </td>
                {!compact && (
                  <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums whitespace-nowrap text-[var(--rp-text-secondary)]">
                    {r.variance === null
                      ? '—'
                      : `${r.variance > 0 ? '+' : ''}${formatByKind(r.variance, r.format)}`}
                  </td>
                )}
                <td className="px-5 py-2.5 whitespace-nowrap">
                  {r.status === 'match' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rp-positive-text)]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Reconciled
                    </span>
                  ) : r.status === 'variance' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rp-warning-text)]">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Variance
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[var(--rp-text-secondary)]">
                      <MinusCircle className="w-3.5 h-3.5" />
                      Pending data
                    </span>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
