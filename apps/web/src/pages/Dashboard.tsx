import type { ReadinessStatus } from '@studioops/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { useMetrics, useTitles } from '../api/hooks';
import { Kpis } from '../components/Kpis';
import { Runway } from '../components/Runway';
import { Button, ErrorNotice, Loading, ReadinessBadge } from '../components/ui';
import { contentTypeLabel, daysLabel, daysUntil, formatDate, readinessLabel } from '../format';

export function Dashboard() {
  const titles = useTitles();
  const metrics = useMetrics();
  const [status, setStatus] = useState<ReadinessStatus | null>(null);
  const [search, setSearch] = useState('');

  const error = titles.error ?? metrics.error;
  if (error) return <ErrorNotice error={error} onRetry={() => { titles.refetch(); metrics.refetch(); }} />;
  if (!titles.data || !metrics.data) return <Loading label="titles" />;

  const needle = search.trim().toLowerCase();
  const visible = titles.data.items.filter(
    (t) =>
      (!status || t.readiness === status) &&
      (!needle || [t.id, t.title, ...t.targetMarkets].some((v) => v.toLowerCase().includes(needle))),
  );
  const { readiness, totalTitles } = metrics.data;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">
        {readiness.BLOCKED === 0
          ? 'No titles are blocked'
          : `${readiness.BLOCKED} of ${totalTitles} titles ${readiness.BLOCKED === 1 ? 'is' : 'are'} blocked`}
      </h1>
      <Kpis metrics={metrics.data} selected={status} onSelect={setStatus} />
      <Runway titles={titles.data.items} />

      <section className="panel" aria-labelledby="titles-heading">
        <div className="flex flex-wrap items-center gap-3 p-5 pb-3">
          <h2 id="titles-heading" className="text-lg font-semibold">
            {status ? `${readinessLabel[status]} titles` : 'All titles'}
          </h2>
          {status && <Button onClick={() => setStatus(null)}>Show all</Button>}
          <input
            type="search"
            aria-label="Search titles by name, ID or market"
            placeholder="Name, ID or market"
            className="field ml-auto max-w-56"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {visible.length === 0 ? (
          <p className="px-5 pb-6 text-sm text-soft">No titles match. Clear the search or choose another status.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-left text-sm">
              <thead className="border-b border-line text-soft">
                <tr>
                  {['Title', 'Readiness', 'Launch', 'Markets', 'Why'].map((h) => (
                    <th key={h} scope="col" className="px-5 py-2 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((t) => (
                  <tr key={t.id} className="align-top">
                    <td className="px-5 py-3">
                      <Link to={`/titles/${t.id}`} className="font-semibold hover:text-accent hover:underline">{t.title}</Link>
                      <span className="block text-soft">{t.id}, {contentTypeLabel[t.contentType].toLowerCase()}</span>
                    </td>
                    <td className="px-5 py-3"><ReadinessBadge status={t.readiness} /></td>
                    <td className="px-5 py-3 whitespace-nowrap tabular-nums">
                      {formatDate(t.targetLaunchDate)}
                      {t.targetLaunchDate && (
                        <span className="block text-soft">{daysLabel(daysUntil(t.targetLaunchDate))}</span>
                      )}
                    </td>
                    <td className="px-5 py-3">{t.targetMarkets.join(', ') || 'None'}</td>
                    <td className="max-w-sm px-5 py-3 text-soft">
                      {t.flags.length === 0 ? 'Nothing open' : t.flags[0]!.message}
                      {t.flags.length > 1 && <span className="block">and {t.flags.length - 1} more</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
