import type { ExtractionRun } from '@studioops/shared';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useCreateExtraction, useExtractions, useHealth } from '../api/hooks';
import { Button, ErrorNotice, Field, Loading, ReadinessBadge } from '../components/ui';
import { formatTime } from '../format';

const inDays = (days: number) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(Date.now() + days * 86_400_000);

const samples = () => [
  {
    label: 'Series with a missing dub',
    text: `Orchard of Glass, 8-part series, 16+. Launching ${inDays(20)} in Poland and Germany. Polish subs ready, Polish dub not required. German subs ready. German dub missing, no vendor booked. Legal cleared. Waiting on the final sound mix for episode 6.`,
  },
  {
    label: 'Game with a failing build',
    text: `Comet Couriers, co-op game for Android and iOS, 10+. Launch ${inDays(11)} in the US and Japan. English subs done, no dub needed. Japanese subs done, no dub needed. Legal cleared. Android certification build fails on startup.`,
  },
  {
    label: 'Notes with gaps',
    text: `The Lighthouse Ledger, feature film for France and Italy. French subs in progress, no dub planned. Italian subs not started. Music licence is still unsigned. Trailer is delayed by a week.`,
  },
];

const runTitle = (run: ExtractionRun) => run.extracted?.title ?? `${run.sourceText.slice(0, 60)}…`;

const statusText: Record<ExtractionRun['status'], string> = {
  PENDING_REVIEW: 'Waiting for review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  FAILED: 'Failed',
};

function RunRow({ run }: { run: ExtractionRun }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
      <Link to={`/intake/${run.id}`} className="min-w-0 flex-1 basis-56 font-semibold hover:text-accent hover:underline">
        {runTitle(run)}
      </Link>
      {run.status === 'PENDING_REVIEW' && run.readiness ? <ReadinessBadge status={run.readiness} /> : <span>{statusText[run.status]}</span>}
      <time dateTime={run.createdAt} className="text-soft tabular-nums">{formatTime(run.createdAt)}</time>
    </li>
  );
}

export function Intake() {
  const navigate = useNavigate();
  const location = useLocation();
  const [brief, setBrief] = useState<string>((location.state as { brief?: string } | null)?.brief ?? '');
  const create = useCreateExtraction();
  const runs = useExtractions();
  const isDemo = useHealth().data?.aiMode === 'DEMO';
  const length = brief.trim().length;

  const pending = runs.data?.items.filter((r) => r.status === 'PENDING_REVIEW') ?? [];
  const done = runs.data?.items.filter((r) => r.status !== 'PENDING_REVIEW') ?? [];

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Brief intake</h1>
      <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <form
          className="panel p-5"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(brief, { onSuccess: (run) => navigate(`/intake/${run.id}`) });
          }}
        >
          <Field
            label="Production notes or launch brief"
            hint={length > 0 && length < 40 ? `Add at least ${40 - length} more characters` : 'You review everything before a title is created.'}
          >
            <textarea
              rows={10}
              maxLength={20_000}
              className="field leading-relaxed"
              placeholder="Paste free text: title, dates, markets, dubs and subtitles, clearances, known problems"
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
            />
          </Field>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm text-soft">Try a sample:</span>
            {samples().map((s) => <Button key={s.label} onClick={() => setBrief(s.text)}>{s.label}</Button>)}
          </div>
          {create.error && <div className="mt-4"><ErrorNotice error={create.error} /></div>}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" disabled={length < 40 || create.isPending}>
              {create.isPending ? 'Extracting…' : 'Extract details'}
            </Button>
            {isDemo && <p className="text-sm text-soft">Demo Mode reads keywords instead of calling Claude.</p>}
          </div>
        </form>

        <section className="panel p-5" aria-labelledby="queue-heading">
          <h2 id="queue-heading" className="text-lg font-semibold">Waiting for review</h2>
          {runs.error && <ErrorNotice error={runs.error} onRetry={runs.refetch} />}
          {runs.isPending && <Loading label="extractions" />}
          {runs.data && pending.length === 0 && (
            <p className="mt-2 text-sm text-soft">Nothing is waiting. Extract a brief to start a review.</p>
          )}
          <ul className="divide-y divide-line">{pending.map((r) => <RunRow key={r.id} run={r} />)}</ul>
          {done.length > 0 && (
            <>
              <h2 className="mt-5 border-t border-line pt-5 text-lg font-semibold">Finished</h2>
              <ul className="divide-y divide-line">{done.map((r) => <RunRow key={r.id} run={r} />)}</ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
