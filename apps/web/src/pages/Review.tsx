import {
  AssetStatus,
  BlockerCategory,
  ExtractedBrief,
  type ExtractionRun,
  type LocaleAssets,
  Severity,
} from '@studioops/shared';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { type Issue, RequestError } from '../api/client';
import { useApproveExtraction, useEditExtraction, useExtraction, useRejectExtraction } from '../api/hooks';
import { operatorName } from '../api/operator';
import { issueFor, type ReleaseDraft, ReleaseFields } from '../components/release-form';
import { useToast } from '../components/toast';
import { Button, ErrorNotice, Field, Loading, ReadinessBadge } from '../components/ui';
import { categoryLabel, formatTime, severityLabel, splitLines, splitList } from '../format';

const assetLabel: Record<AssetStatus, string> = {
  READY: 'Ready',
  IN_PROGRESS: 'In progress',
  MISSING: 'Missing',
  NOT_REQUIRED: 'Not required',
  NOT_STATED: 'Not stated',
};

type Draft = ReleaseDraft & Pick<ExtractedBrief, 'legalCleared' | 'risks' | 'localization'>;

function toDraft(brief: ExtractedBrief): Draft {
  const localization = brief.requiredLocales.map(
    (locale) =>
      brief.localization.find((l) => l.locale === locale) ?? {
        locale,
        subtitles: 'NOT_STATED' as const,
        dub: 'NOT_STATED' as const,
      },
  );
  return {
    title: brief.title,
    contentType: brief.contentType,
    targetLaunchDate: brief.targetLaunchDate ?? '',
    targetMarkets: brief.targetMarkets.join(', '),
    ageRating: brief.ageRating ?? '',
    dependencies: brief.dependencies.join('\n'),
    legalCleared: brief.legalCleared,
    risks: brief.risks,
    localization,
  };
}

const fromDraft = (draft: Draft) => ({
  ...draft,
  targetLaunchDate: draft.targetLaunchDate || null,
  targetMarkets: splitList(draft.targetMarkets),
  ageRating: draft.ageRating.trim() || null,
  dependencies: splitLines(draft.dependencies),
  requiredLocales: draft.localization.map((l) => l.locale),
});

const replaceAt = <T,>(items: T[], index: number, patch: Partial<T>) =>
  items.map((item, i) => (i === index ? { ...item, ...patch } : item));
const removeAt = <T,>(items: T[], index: number) => items.filter((_, i) => i !== index);

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-9 shrink-0 place-items-center rounded text-soft hover:bg-blocked-wash hover:text-blocked">
      <X size={16} aria-hidden />
    </button>
  );
}

function Verdict({ run }: { run: ExtractionRun }) {
  if (!run.readiness) return null;
  return (
    <section className="panel p-5" aria-labelledby="verdict-heading">
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="verdict-heading" className="text-lg font-semibold">Rule check</h2>
        <ReadinessBadge status={run.readiness} />
      </div>
      {run.flags.length === 0 ? (
        <p className="mt-2 text-sm text-soft">No problems found.</p>
      ) : (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          {run.flags.map((f, i) => (
            <li key={i}>
              {f.message}
              {f.level === 'BLOCKING' && <strong className="font-semibold text-blocked"> (stops launch)</strong>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReviewForm({ run, brief }: { run: ExtractionRun; brief: ExtractedBrief }) {
  const navigate = useNavigate();
  const notify = useToast();
  const edit = useEditExtraction(run.id);
  const approve = useApproveExtraction(run.id);
  const reject = useRejectExtraction(run.id);
  const [saved, setSaved] = useState(() => toDraft(brief));
  const [draft, setDraft] = useState(saved);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [rejectReason, setRejectReason] = useState<string | null>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const isBusy = edit.isPending || approve.isPending || reject.isPending;
  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  async function save() {
    const parsed = ExtractedBrief.safeParse(fromDraft(draft));
    if (!parsed.success) {
      setIssues(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
      notify('Fix the marked fields first', true);
      return false;
    }
    setIssues([]);
    await edit.mutateAsync(parsed.data);
    setSaved(draft);
    return true;
  }

  async function attempt(action: () => Promise<void>) {
    try {
      await action();
    } catch (err) {
      if (err instanceof RequestError) setIssues(err.issues);
      notify(err instanceof Error ? err.message : 'Something went wrong', true);
    }
  }

  const onSave = () => attempt(async () => {
    if (await save()) notify('Changes saved');
  });
  const onApprove = () => attempt(async () => {
    if (isDirty && !(await save())) return;
    const title = await approve.mutateAsync(undefined);
    notify(`Approved. ${title.title} is now ${title.id}`);
    navigate(`/titles/${title.id}`);
  });
  const onReject = () => attempt(async () => {
    await reject.mutateAsync(rejectReason!.trim());
    notify('Rejected');
    navigate('/intake');
  });

  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); void onSave(); }}>
      <div className="space-y-6 p-5">
        <h2 className="text-lg font-semibold">Extracted details</h2>
        <ReleaseFields draft={draft} onChange={change} issues={issues} />

        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 accent-accent"
            checked={draft.legalCleared}
            onChange={(e) => change({ legalCleared: e.target.checked })}
          />
          <span>
            <span className="font-medium">Legal clearance is complete</span>
            <span className="block text-soft">If this is off, approving opens a legal blocker.</span>
          </span>
        </label>

        <fieldset>
          <legend className="text-sm font-medium">Localization</legend>
          <div className="mt-2 space-y-2">
            {draft.localization.map((row, i) => {
              const update = (patch: Partial<LocaleAssets>) => change({ localization: replaceAt(draft.localization, i, patch) });
              const error = issueFor(issues, `requiredLocales.${i}`) ?? issueFor(issues, `localization.${i}`);
              return (
                <div key={i}>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      aria-label="Locale"
                      placeholder="pl-PL"
                      className="field w-24!"
                      value={row.locale}
                      aria-invalid={Boolean(error)}
                      onChange={(e) => update({ locale: e.target.value.trim() })}
                    />
                    {(['subtitles', 'dub'] as const).map((asset) => (
                      <label key={asset} className="flex flex-1 items-center gap-1.5 text-sm text-soft">
                        {asset === 'dub' ? 'Dub' : 'Subtitles'}
                        <select className="field" value={row[asset]} onChange={(e) => update({ [asset]: e.target.value as AssetStatus })}>
                          {AssetStatus.options.map((s) => <option key={s} value={s}>{assetLabel[s]}</option>)}
                        </select>
                      </label>
                    ))}
                    <RemoveButton label={`Remove ${row.locale || 'locale'}`} onClick={() => change({ localization: removeAt(draft.localization, i) })} />
                  </div>
                  {error && <p className="mt-1 text-xs text-blocked">{error}</p>}
                </div>
              );
            })}
            {issues.some((i) => i.path === 'requiredLocales') && (
              <p className="text-xs text-blocked">{issues.find((i) => i.path === 'requiredLocales')!.message}</p>
            )}
            <Button onClick={() => change({ localization: [...draft.localization, { locale: '', subtitles: 'NOT_STATED', dub: 'NOT_STATED' }] })}>
              <Plus size={15} aria-hidden /> Add locale
            </Button>
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium">Risks</legend>
          <div className="mt-2 space-y-3">
            {draft.risks.length === 0 && <p className="text-sm text-soft">No risks found in the brief.</p>}
            {draft.risks.map((risk, i) => {
              const update = (patch: Partial<typeof risk>) => change({ risks: replaceAt(draft.risks, i, patch) });
              const error = issueFor(issues, `risks.${i}`);
              return (
                <div key={i} className="flex items-start gap-2">
                  <div className="grid flex-1 gap-2 sm:grid-cols-2">
                    <textarea
                      rows={2}
                      aria-label="Risk description"
                      className="field sm:col-span-2"
                      value={risk.description}
                      aria-invalid={Boolean(error)}
                      onChange={(e) => update({ description: e.target.value })}
                    />
                    <select aria-label="Category" className="field" value={risk.category} onChange={(e) => update({ category: e.target.value as BlockerCategory })}>
                      {BlockerCategory.options.map((c) => <option key={c} value={c}>{categoryLabel[c]}</option>)}
                    </select>
                    <select aria-label="Severity" className="field" value={risk.severity} onChange={(e) => update({ severity: e.target.value as Severity })}>
                      {Severity.options.map((s) => <option key={s} value={s}>{severityLabel[s]} severity</option>)}
                    </select>
                    {error && <p className="text-xs text-blocked">{error}</p>}
                  </div>
                  <RemoveButton label="Remove risk" onClick={() => change({ risks: removeAt(draft.risks, i) })} />
                </div>
              );
            })}
            <Button onClick={() => change({ risks: [...draft.risks, { description: '', category: 'TECHNICAL', severity: 'MEDIUM', locale: null }] })}>
              <Plus size={15} aria-hidden /> Add risk
            </Button>
          </div>
        </fieldset>
      </div>

      <div className="sticky bottom-0 rounded-b-lg border-t border-line bg-white p-4">
        {rejectReason === null ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" disabled={isBusy} onClick={onApprove}>
              {isDirty ? 'Save and approve' : 'Approve'}
            </Button>
            <Button type="submit" disabled={!isDirty || isBusy}>Save changes</Button>
            <Button variant="danger" className="sm:ml-auto" disabled={isBusy} onClick={() => setRejectReason('')}>Reject</Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 basis-60">
              <Field label="Why are you rejecting this?">
                <input autoFocus className="field" maxLength={500} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (rejectReason.trim()) void onReject(); } }} />
              </Field>
            </div>
            <Button variant="danger" disabled={!rejectReason.trim() || isBusy} onClick={onReject}>Reject</Button>
            <Button onClick={() => setRejectReason(null)}>Cancel</Button>
          </div>
        )}
      </div>
    </form>
  );
}

const missingHelp: Record<string, string> = {
  title: 'The title is missing. Put it at the start of the brief.',
  contentType: 'The content type is unclear. Say whether it is a series, a film or a game.',
};

function FailedRun({ run }: { run: ExtractionRun }) {
  return (
    <section className="panel p-5">
      <h2 className="text-lg font-semibold">Extraction failed</h2>
      {run.error ? (
        <p className="mt-2 text-sm">{run.error}</p>
      ) : (
        <>
          <p className="mt-2 text-sm">The result did not pass validation:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {run.validationErrors.map((e, i) => <li key={i}>{missingHelp[e.path] ?? `${e.path || 'Output'}: ${e.message}`}</li>)}
          </ul>
        </>
      )}
      <Link
        to="/intake"
        state={{ brief: run.sourceText }}
        className="mt-4 inline-flex min-h-9 items-center rounded bg-accent px-3 text-sm font-semibold text-white hover:bg-petrol"
      >
        Edit the brief and try again
      </Link>
    </section>
  );
}

function FinishedRun({ run }: { run: ExtractionRun }) {
  return (
    <section className="panel p-5 text-sm">
      <h2 className="text-lg font-semibold">{run.status === 'APPROVED' ? 'Approved' : 'Rejected'}</h2>
      <p className="mt-1 text-soft">
        By {operatorName(run.reviewedBy ?? '')}{run.reviewedAt && `, ${formatTime(run.reviewedAt)}`}
      </p>
      {run.titleId && (
        <Link to={`/titles/${run.titleId}`} className="mt-3 inline-block font-medium text-accent underline underline-offset-2">
          Open {run.titleId}
        </Link>
      )}
    </section>
  );
}

export function Review() {
  const { id = '' } = useParams();
  const { data: run, error, refetch } = useExtraction(id);

  if (error && !run) return <ErrorNotice error={error} onRetry={refetch} />;
  if (!run) return <Loading label="extraction" />;

  return (
    <div className="space-y-5">
      <header>
        <Link to="/intake" className="text-sm font-medium text-accent underline underline-offset-2">Brief intake</Link>
        <h1 className="mt-2 text-2xl font-semibold">
          {run.status === 'PENDING_REVIEW' ? `Review ${run.extracted?.title}` : (run.extracted?.title ?? 'Failed extraction')}
        </h1>
      </header>
      <div className="grid items-start gap-5 xl:grid-cols-[2fr_3fr]">
        <div className="space-y-5 xl:sticky xl:top-5">
          <section className="panel p-5" aria-labelledby="source-heading">
            <h2 id="source-heading" className="text-lg font-semibold">Original brief</h2>
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{run.sourceText}</p>
            <p className="mt-3 text-sm text-soft">
              {run.mode === 'LIVE' ? `Read by ${run.model}` : 'Read in Demo Mode'}
              {run.attempts > 1 && `, ${run.attempts} attempts`}
            </p>
          </section>
          <Verdict run={run} />
        </div>
        {run.status === 'PENDING_REVIEW' && run.extracted && <ReviewForm key={run.id} run={run} brief={run.extracted} />}
        {run.status === 'FAILED' && <FailedRun run={run} />}
        {(run.status === 'APPROVED' || run.status === 'REJECTED') && <FinishedRun run={run} />}
      </div>
    </div>
  );
}
