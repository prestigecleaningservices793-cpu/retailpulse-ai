import { useState, type FormEvent } from 'react';
import { Sparkles, Send, AlertCircle, Download, RefreshCw } from 'lucide-react';
import type {
  AiChatMessage,
  AiInsightItem,
  AiInsightResponse,
  AnalyticsSnapshot,
  RetailModel,
} from '@/src/types/retail';
import { buildVerifiedAiContext } from '@/src/lib/analyticsEngine';
import { downloadJson, formatGBP, formatPercent } from '@/src/lib/formatters';
import { MetricInlineIcon } from '@/src/components/MetricAccent';

interface AiInsightCentreViewProps {
  model: RetailModel;
  snapshot: AnalyticsSnapshot;
}

type FocusArea = 'overall' | 'revenue_gap' | 'margin_discounts' | 'returns' | 'customers';

const FOCUS_OPTIONS: Array<{ id: FocusArea; label: string }> = [
  { id: 'overall', label: 'Executive Summary' },
  { id: 'revenue_gap', label: 'Target Gap' },
  { id: 'margin_discounts', label: 'Margin & Discounts' },
  { id: 'returns', label: 'Returns Impact' },
  { id: 'customers', label: 'Customers & Retention' },
];

const SUGGESTED_QUESTIONS = [
  'Which locations drove the largest shortfall or surplus against target?',
  'How are discount bands affecting gross margin percentage?',
  'What are the largest return reasons by refund value and reversed cost?',
  'Which acquisition source generates the highest repeat customer rate?',
];

export function AiInsightCentreView({ model, snapshot }: AiInsightCentreViewProps) {
  const [focusArea, setFocusArea] = useState<FocusArea>('overall');
  const [typeFilter, setTypeFilter] = useState<'all' | AiInsightItem['type']>('all');
  const [report, setReport] = useState<AiInsightResponse | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<AiChatMessage[]>([]);
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const generateInsights = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const context = buildVerifiedAiContext(model, snapshot);
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ context, focusArea }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI insights.');
      }
      setReport(data as AiInsightResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI analysis endpoint.');
    } finally {
      setIsGenerating(false);
    }
  };

  const askQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 3 || isAsking) return;
    setIsAsking(true);
    setAskError(null);
    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };
    setChatHistory((prev) => [...prev, userMsg]);
    setQuestion('');

    try {
      const context = buildVerifiedAiContext(model, snapshot);
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context,
          question: trimmed,
          history: chatHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to answer question.');
      }
      setChatHistory((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: data.answer,
          citedMetrics: Array.isArray(data.citedMetrics) ? data.citedMetrics : [],
          timestamp: data.timestamp || new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to reach AI question endpoint.');
    } finally {
      setIsAsking(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void askQuestion(question);
  };

  const filteredInsights =
    report?.insights.filter((item) => typeFilter === 'all' || item.type === typeFilter) ?? [];

  const typeLabel = (t: AiInsightItem['type']) =>
    t === 'observation' ? 'Observation' : t === 'hypothesis' ? 'Hypothesis' : 'Recommendation';

  const typeTextClass = (t: AiInsightItem['type']) =>
    t === 'observation'
      ? 'text-[var(--rp-accent)]'
      : t === 'hypothesis'
        ? 'text-[var(--rp-warning-text)]'
        : 'text-[var(--rp-champagne)]';

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <section className="rp-card rounded-xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-base font-semibold text-[var(--rp-text-primary)]">
              Evidence-Backed AI Insight Centre
            </h2>
            <p className="text-xs text-[var(--rp-text-secondary)] mt-1 leading-relaxed">
              Analyses strictly the verified calculations for{' '}
              <span className="font-medium text-[var(--rp-text-primary)]">{snapshot.periodLabel}</span>{' '}
              (Net Revenue {formatGBP(snapshot.kpis.netRevenue, 0)},{' '}
              <span className="inline-flex items-center gap-1 align-middle">
                <MetricInlineIcon metric="grossMarginPct" className="w-3 h-3" />
                <span>
                  Gross Margin{' '}
                  <span className="font-medium text-[var(--rp-champagne)] tabular-nums">
                    {formatPercent(snapshot.kpis.grossMarginPct, 2)}
                  </span>
                </span>
              </span>,{' '}
              {snapshot.kpis.completedOrders} completed orders). Every finding cites its supporting
              metric, period, and separates observed facts from hypotheses.
            </p>
          </div>
          <div className="flex items-center gap-2 no-print">
            {report && (
              <button
                type="button"
                onClick={() => downloadJson(`retailpulse-ai-insights-${snapshot.filters.month}.json`, report)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rp-btn-secondary rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            )}
            <button
              type="button"
              onClick={() => void generateInsights()}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rp-btn-primary rounded-lg whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {isGenerating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {isGenerating ? 'Analysing Dataset…' : report ? 'Regenerate Brief' : 'Generate Insight Brief'}
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-[var(--rp-border)] flex flex-wrap items-center gap-2 no-print">
          <span className="text-xs text-[var(--rp-text-secondary)] mr-1">Focus:</span>
          {FOCUS_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFocusArea(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap border ${
                focusArea === opt.id
                  ? 'bg-[var(--rp-accent-soft)] text-[var(--rp-accent)] border-[var(--rp-accent)]/30'
                  : 'text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)] bg-[var(--rp-bg-raised)] border-transparent'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-xl bg-[var(--rp-negative-soft)] border border-[var(--rp-negative-border)] text-sm text-[var(--rp-text-primary)]"
        >
          <AlertCircle className="w-4 h-4 text-[var(--rp-negative-text)] shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-[var(--rp-negative-text)]">Unable to complete AI analysis</p>
            <p className="mt-0.5 text-xs">{error}</p>
          </div>
        </div>
      )}

      {/* Structured Findings */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-4">
          {!report && !isGenerating && (
            <section className="rp-card rounded-xl p-8 text-center">
              <Sparkles className="w-6 h-6 text-[var(--rp-champagne)] mx-auto mb-3" />
              <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Ready to analyse verified metrics</h3>
              <p className="text-sm text-[var(--rp-text-secondary)] mt-1.5 max-w-md mx-auto">
                Click <span className="font-medium text-[var(--rp-text-primary)]">Generate Insight Brief</span> to receive
                evidence-backed observations, testable hypotheses, and prioritised recommendations grounded
                exclusively in your uploaded workbook.
              </p>
            </section>
          )}

          {isGenerating && (
            <section className="rp-card rounded-xl p-6 space-y-4">
              <div className="h-4 bg-[var(--rp-bg-raised)] rounded w-1/3 animate-pulse" />
              <div className="h-3 bg-[var(--rp-bg-raised)] rounded w-full animate-pulse" />
              <div className="h-3 bg-[var(--rp-bg-raised)] rounded w-5/6 animate-pulse" />
              <div className="pt-4 grid grid-cols-1 gap-3">
                <div className="h-24 rp-raised rounded-lg animate-pulse" />
                <div className="h-24 rp-raised rounded-lg animate-pulse" />
              </div>
            </section>
          )}

          {report && !isGenerating && (
            <>
              <section className="rp-card rounded-xl p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Executive Summary</h3>
                  <span className="text-xs text-[var(--rp-text-secondary)]">Period: {report.reportingPeriod}</span>
                </div>
                <p className="text-sm text-[var(--rp-text-primary)] leading-relaxed">{report.executiveSummary}</p>
              </section>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 p-1 rp-raised rounded-xl no-print">
                  {(
                    [
                      { id: 'all', label: `All (${report.insights.length})` },
                      {
                        id: 'observation',
                        label: `Observations (${report.insights.filter((i) => i.type === 'observation').length})`,
                      },
                      {
                        id: 'hypothesis',
                        label: `Hypotheses (${report.insights.filter((i) => i.type === 'hypothesis').length})`,
                      },
                      {
                        id: 'recommendation',
                        label: `Recommendations (${report.insights.filter((i) => i.type === 'recommendation').length})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setTypeFilter(tab.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                        typeFilter === tab.id
                          ? 'bg-[var(--rp-accent-soft)] text-[var(--rp-accent)]'
                          : 'text-[var(--rp-text-secondary)] hover:text-[var(--rp-text-primary)]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {filteredInsights.map((item) => (
                  <article
                    key={item.id}
                    className="rp-card rounded-xl p-5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className={`font-semibold ${typeTextClass(item.type)}`}>
                          {typeLabel(item.type)}
                        </span>
                        <span aria-hidden="true" className="text-[var(--rp-border-strong)]">·</span>
                        <span className="text-[var(--rp-text-secondary)] capitalize">{item.priority} priority</span>
                      </div>
                      <span className="text-[var(--rp-text-secondary)]">{item.reportingPeriod}</span>
                    </div>
                    <h4 className="text-sm font-semibold text-[var(--rp-text-primary)]">{item.title}</h4>
                    <p className="text-sm text-[var(--rp-text-secondary)] leading-relaxed">{item.statement}</p>
                    <div className="pt-2.5 border-t border-[var(--rp-border)] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-[var(--rp-text-secondary)]">Supporting metric: </span>
                        <span className="font-mono font-medium text-[var(--rp-text-primary)]">{item.supportingMetric}</span>
                      </div>
                      <div>
                        <span className="text-[var(--rp-text-secondary)]">Next check: </span>
                        <span className="text-[var(--rp-text-primary)]">{item.investigationQuestion}</span>
                      </div>
                    </div>
                    <div className="text-xs text-[var(--rp-text-secondary)]">Basis: {item.evidenceBasis}</div>
                  </article>
                ))}
              </div>

              {report.dataLimitations.length > 0 && (
                <section className="rp-card rounded-xl p-5">
                  <h4 className="text-sm font-semibold text-[var(--rp-text-primary)] mb-2">
                    Data Scope &amp; Limitations
                  </h4>
                  <ul className="list-disc list-inside space-y-1 text-xs text-[var(--rp-text-secondary)]">
                    {report.dataLimitations.map((lim) => (
                      <li key={lim}>{lim}</li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        {/* Interactive Analyst Q&A */}
        <section className="xl:col-span-5 rp-card rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--rp-border)]">
            <h3 className="text-base font-semibold text-[var(--rp-text-primary)]">Ask About Verified Metrics</h3>
            <p className="text-xs text-[var(--rp-text-secondary)] mt-0.5">
              Answers are constrained strictly to the calculated workbook summary for {snapshot.periodLabel}.
            </p>
          </div>

          <div className="p-5 space-y-4 min-h-[260px] max-h-[520px] overflow-y-auto flex-1">
            {chatHistory.length === 0 && (
              <div className="space-y-2">
                <div className="text-xs text-[var(--rp-text-secondary)] mb-2">Suggested investigation questions:</div>
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void askQuestion(q)}
                    className="w-full text-left text-xs text-[var(--rp-text-primary)] hover:text-[var(--rp-accent)] p-2.5 rounded-lg rp-raised hover:bg-[var(--rp-accent-soft)] cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {chatHistory.map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-lg text-sm leading-relaxed border ${
                  msg.role === 'user'
                    ? 'bg-[var(--rp-accent-soft)] border-[var(--rp-accent)]/25 text-[var(--rp-text-primary)] ml-6'
                    : 'bg-[var(--rp-bg-raised)] border-[var(--rp-border)] text-[var(--rp-text-primary)] mr-2'
                }`}
              >
                <div className="text-[11px] font-medium text-[var(--rp-text-secondary)] mb-1">
                  {msg.role === 'user' ? 'Analyst' : 'RetailPulse Advisor'}
                </div>
                <p className="whitespace-pre-wrap text-xs sm:text-sm">{msg.content}</p>
                {msg.citedMetrics && msg.citedMetrics.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-[var(--rp-border)] text-[11px] font-mono text-[var(--rp-text-secondary)]">
                    Cited: {msg.citedMetrics.join(' · ')}
                  </div>
                )}
              </div>
            ))}

            {isAsking && (
              <div className="text-xs text-[var(--rp-text-secondary)] py-2">Checking verified dataset calculations…</div>
            )}
            {askError && (
              <div className="text-xs text-[var(--rp-negative-text)] bg-[var(--rp-negative-soft)] border border-[var(--rp-negative-border)] rounded-lg p-3">
                {askError}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-4 border-t border-[var(--rp-border)] flex items-center gap-2 no-print">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask a question about this period…"
              className="flex-1 px-3 py-2 text-xs rp-input rounded-lg"
              maxLength={600}
            />
            <button
              type="submit"
              disabled={isAsking || question.trim().length < 3}
              className="inline-flex items-center justify-center px-3 py-2 rp-btn-primary rounded-lg disabled:opacity-50 cursor-pointer"
              aria-label="Send question"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
