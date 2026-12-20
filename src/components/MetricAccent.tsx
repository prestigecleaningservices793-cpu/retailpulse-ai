import {
  Ban,
  ChartNoAxesCombined,
  Percent,
  RotateCcw,
  ShoppingBasket,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react';

export type MetricAccentKind =
  | 'returns'
  | 'grossMargin'
  | 'grossMarginPct'
  | 'shortfall'
  | 'aov'
  | 'cancelled';

interface MetricStyleConfig {
  icon: LucideIcon;
  iconColorClass: string;
  textColorClass: string;
  chipClass: string;
}

export const METRIC_ACCENT_STYLES: Record<MetricAccentKind, MetricStyleConfig> = {
  returns: {
    icon: RotateCcw,
    iconColorClass: 'text-[var(--rp-metric-coral)]',
    textColorClass: 'text-[var(--rp-negative-text)]',
    chipClass:
      'bg-transparent border-[var(--rp-metric-coral-border)] text-[var(--rp-metric-coral)]',
  },
  grossMargin: {
    icon: ChartNoAxesCombined,
    iconColorClass: 'text-[var(--rp-metric-champagne)]',
    textColorClass: 'text-[var(--rp-champagne)]',
    chipClass:
      'bg-transparent border-[var(--rp-metric-champagne-border)] text-[var(--rp-metric-champagne)]',
  },
  grossMarginPct: {
    icon: Percent,
    iconColorClass: 'text-[var(--rp-metric-champagne)]',
    textColorClass: 'text-[var(--rp-champagne)]',
    chipClass:
      'bg-transparent border-[var(--rp-metric-champagne-border)] text-[var(--rp-metric-champagne)]',
  },
  shortfall: {
    icon: TrendingDown,
    iconColorClass: 'text-[var(--rp-metric-coral)]',
    textColorClass: 'text-[var(--rp-negative-text)]',
    chipClass:
      'bg-transparent border-[var(--rp-metric-coral-border)] text-[var(--rp-metric-coral)]',
  },
  aov: {
    icon: ShoppingBasket,
    iconColorClass: 'text-[var(--rp-metric-teal)]',
    textColorClass: 'text-[var(--rp-accent)]',
    chipClass:
      'bg-transparent border-[var(--rp-metric-teal-border)] text-[var(--rp-metric-teal)]',
  },
  cancelled: {
    icon: Ban,
    iconColorClass: 'text-[var(--rp-metric-amber)]',
    textColorClass: 'text-[var(--rp-warning-text)]',
    chipClass:
      'bg-transparent border-[var(--rp-metric-amber-border)] text-[var(--rp-metric-amber)]',
  },
};

export function MetricIconBadge({
  metric,
  size = 'sm',
  className = '',
}: {
  metric: MetricAccentKind;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const { icon: Icon, chipClass } = METRIC_ACCENT_STYLES[metric];
  const dims =
    size === 'xs'
      ? 'w-4 h-4 rounded-[4px]'
      : size === 'md'
        ? 'w-6 h-6 rounded-md'
        : 'w-5 h-5 rounded-md';
  const iconDims =
    size === 'xs' ? 'w-2.5 h-2.5' : size === 'md' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <span
      aria-hidden="true"
      className={`rp-metric-chip inline-flex items-center justify-center shrink-0 border ${dims} ${chipClass} ${className}`}
    >
      <Icon className={iconDims} strokeWidth={2.1} />
    </span>
  );
}

export function MetricInlineIcon({
  metric,
  className = '',
}: {
  metric: MetricAccentKind;
  className?: string;
}) {
  const { icon: Icon, iconColorClass } = METRIC_ACCENT_STYLES[metric];
  return (
    <Icon
      aria-hidden="true"
      className={`w-3.5 h-3.5 shrink-0 ${iconColorClass} ${className}`}
      strokeWidth={2}
    />
  );
}
