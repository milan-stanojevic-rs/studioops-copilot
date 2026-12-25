import type { BlockerCategory, DashboardMetrics, ReadinessStatus } from '@studioops/shared';
import { categoryLabel, readinessLabel } from '../format';
import { readinessIcon } from './ui';

const STATUSES: ReadinessStatus[] = ['BLOCKED', 'NEEDS_REVIEW', 'READY'];
const fill: Record<ReadinessStatus, string> = { BLOCKED: 'bg-blocked', NEEDS_REVIEW: 'bg-review-mark', READY: 'bg-ready' };
const iconColor: Record<ReadinessStatus, string> = { BLOCKED: 'text-blocked', NEEDS_REVIEW: 'text-review', READY: 'text-ready' };

export function Kpis({
  metrics,
  selected,
  onSelect,
}: {
  metrics: DashboardMetrics;
  selected: ReadinessStatus | null;
  onSelect: (status: ReadinessStatus | null) => void;
}) {
  const { readiness, openBlockersByCategory, aiValidation } = metrics;
  const categories = (Object.entries(openBlockersByCategory) as [BlockerCategory, number][]).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...categories.map(([, count]) => count));
  const openBlockers = categories.reduce((sum, [, count]) => sum + count, 0);

  return (
    <section aria-label="Key figures" className="panel grid divide-line max-lg:divide-y lg:grid-cols-[1.3fr_1.3fr_1fr] lg:divide-x">
      <div className="p-5">
        <h2 className="text-sm font-semibold">Titles by readiness</h2>
        <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded" aria-hidden>
          {STATUSES.filter((s) => readiness[s] > 0).map((s) => (
            <div key={s} className={fill[s]} style={{ flexGrow: readiness[s] }} />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {STATUSES.map((status) => {
            const Icon = readinessIcon[status];
            const isSelected = selected === status;
            return (
              <button
                key={status}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelect(isSelected ? null : status)}
                className={`flex flex-col rounded border px-2.5 py-2 text-left ${isSelected ? 'border-accent bg-accent-wash' : 'border-transparent hover:border-line'}`}
              >
                <span className="block text-2xl leading-none font-semibold">{readiness[status]}</span>
                <span className="mt-1.5 flex items-center gap-1 text-xs text-soft">
                  <Icon size={13} className={`shrink-0 ${iconColor[status]}`} aria-hidden />
                  {readinessLabel[status]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="p-5">
        <h2 className="text-sm font-semibold">Open blockers by category</h2>
        <p className="sr-only">{openBlockers} open blockers in total</p>
        <dl className="mt-3 space-y-1.5">
          {categories.map(([category, count]) => (
            <div key={category} className="grid grid-cols-[6.5rem_1fr_1.5rem] items-center gap-2 text-sm">
              <dt className="text-soft">{categoryLabel[category]}</dt>
              <dd className="contents">
                <span className="h-2" aria-hidden>
                  <span className="block h-2 rounded-r bg-accent" style={{ width: `${(count / max) * 100}%` }} />
                </span>
                <span className="text-right font-semibold tabular-nums">{count}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="p-5">
        <h2 className="text-sm font-semibold">AI validation pass rate</h2>
        <p className="mt-3 text-4xl leading-none font-semibold">
          {aiValidation.passRate === null ? 'No runs' : `${Math.round(aiValidation.passRate * 100)}%`}
        </p>
        <p className="mt-2 text-sm text-soft">
          {aiValidation.passedRuns} of {aiValidation.totalRuns} extracted briefs matched the required format.
        </p>
      </div>
    </section>
  );
}
