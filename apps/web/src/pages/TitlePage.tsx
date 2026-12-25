import { type Blocker, type TitleDetail, UpdateTitleInput } from '@studioops/shared';
import { Check } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { type Issue, RequestError } from '../api/client';
import { useResolveBlocker, useTitle, useUpdateTitle } from '../api/hooks';
import { operatorName } from '../api/operator';
import { AuditList } from '../components/AuditList';
import { issueFor, type ReleaseDraft, ReleaseFields } from '../components/release-form';
import { useToast } from '../components/toast';
import { Button, ErrorNotice, Field, Loading, ReadinessBadge } from '../components/ui';
import {
  categoryLabel,
  contentTypeLabel,
  daysLabel,
  daysUntil,
  formatDate,
  formatTime,
  readinessLabel,
  severityLabel,
  splitLines,
  splitList,
} from '../format';

function BlockerRow({ blocker, isBlocking }: { blocker: Blocker; isBlocking: boolean }) {
  const resolve = useResolveBlocker();
  const notify = useToast();
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-medium">{blocker.description}</p>
        <p className="mt-0.5 text-sm text-soft">
          {categoryLabel[blocker.category]}, {severityLabel[blocker.severity].toLowerCase()} severity
          {isBlocking && <strong className="font-semibold text-blocked">, stops launch</strong>}
        </p>
      </div>
      <Button
        disabled={resolve.isPending}
        onClick={() =>
          resolve.mutate(blocker.id, {
            onSuccess: (title) => notify(`Resolved. ${title.title} is now ${readinessLabel[title.readiness].toLowerCase()}`),
            onError: (err) => notify(err.message, true),
          })
        }
      >
        <Check size={15} aria-hidden />
        {resolve.isPending ? 'Resolving…' : 'Resolve'}
      </Button>
    </li>
  );
}

function TitleEditor({ title, onClose }: { title: TitleDetail; onClose: () => void }) {
  const update = useUpdateTitle(title.id);
  const notify = useToast();
  const [draft, setDraft] = useState<ReleaseDraft & { requiredLocales: string }>({
    title: title.title,
    contentType: title.contentType,
    targetLaunchDate: title.targetLaunchDate ?? '',
    targetMarkets: title.targetMarkets.join(', '),
    ageRating: title.ageRating ?? '',
    dependencies: title.dependencies.join('\n'),
    requiredLocales: title.requiredLocales.join(', '),
  });
  const [issues, setIssues] = useState<Issue[]>([]);

  function save() {
    const parsed = UpdateTitleInput.safeParse({
      ...draft,
      targetLaunchDate: draft.targetLaunchDate || null,
      targetMarkets: splitList(draft.targetMarkets),
      requiredLocales: splitList(draft.requiredLocales),
      ageRating: draft.ageRating.trim() || null,
      dependencies: splitLines(draft.dependencies),
    });
    if (!parsed.success) {
      setIssues(parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })));
      return;
    }
    update.mutate(parsed.data, {
      onSuccess: () => {
        notify('Changes saved');
        onClose();
      },
      onError: (err) => {
        setIssues(err instanceof RequestError ? err.issues : []);
        notify(err.message, true);
      },
    });
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} className="mt-4 space-y-4">
      <ReleaseFields draft={draft} onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))} issues={issues} />
      <Field
        label="Required locales"
        hint="Language tags, for example pl-PL. A new locale opens a blocker until its assets are confirmed."
        error={issueFor(issues, 'requiredLocales')}
      >
        <input
          className="field"
          value={draft.requiredLocales}
          onChange={(e) => setDraft((d) => ({ ...d, requiredLocales: e.target.value }))}
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" disabled={update.isPending}>
          {update.isPending ? 'Saving…' : 'Save changes'}
        </Button>
        <Button onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}

export function TitlePage() {
  const { id = '' } = useParams();
  const { data: title, error, refetch } = useTitle(id);
  const [isEditing, setIsEditing] = useState(false);

  if (error) {
    return (
      <div className="space-y-4">
        <ErrorNotice error={error} onRetry={refetch} />
        <Link to="/" className="font-medium text-accent underline underline-offset-2">Back to all titles</Link>
      </div>
    );
  }
  if (!title) return <Loading label="title" />;

  const open = title.blockers.filter((b) => b.status === 'OPEN');
  const resolved = title.blockers.filter((b) => b.status === 'RESOLVED');
  const blocking = new Set(title.flags.filter((f) => f.level === 'BLOCKING').map((f) => f.blockerId));
  const metadataFlags = title.flags.filter((f) => f.blockerId === null);

  return (
    <div className="space-y-5">
      <header>
        <Link to="/" className="text-sm font-medium text-accent underline underline-offset-2">All titles</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">{title.title}</h1>
          <ReadinessBadge status={title.readiness} />
        </div>
        <p className="mt-1 text-soft">
          {title.id}, {contentTypeLabel[title.contentType].toLowerCase()},{' '}
          {title.targetLaunchDate
            ? `launches ${formatDate(title.targetLaunchDate)} (${daysLabel(daysUntil(title.targetLaunchDate))})`
            : 'no launch date'}
        </p>
      </header>

      <div className="grid items-start gap-5 xl:grid-cols-[3fr_2fr]">
        <section className="panel p-5" aria-labelledby="blockers-heading">
          <h2 id="blockers-heading" className="text-lg font-semibold">Open blockers</h2>
          {open.length === 0 && <p className="mt-2 text-sm text-soft">No open blockers.</p>}
          <ul className="mt-1 divide-y divide-line">
            {open.map((b) => <BlockerRow key={b.id} blocker={b} isBlocking={blocking.has(b.id)} />)}
          </ul>
          {metadataFlags.length > 0 && (
            <div className="mt-3 rounded bg-review-wash p-3 text-sm text-review">
              <p className="font-semibold">Fix in release details</p>
              <ul className="mt-1 list-disc pl-5">
                {metadataFlags.map((f) => <li key={f.code}>{f.message}</li>)}
              </ul>
            </div>
          )}
          {resolved.length > 0 && (
            <details className="mt-4 border-t border-line pt-4 text-sm">
              <summary className="font-medium text-accent">{resolved.length} resolved</summary>
              <ul className="mt-2 space-y-3">
                {resolved.map((b) => (
                  <li key={b.id}>
                    <p>{b.description}</p>
                    <p className="text-soft">
                      {b.resolutionNote && `${b.resolutionNote}. `}
                      Resolved by {operatorName(b.resolvedBy ?? '')}, {b.resolvedAt && formatTime(b.resolvedAt)}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section className="panel p-5" aria-labelledby="details-heading">
          <div className="flex items-center justify-between">
            <h2 id="details-heading" className="text-lg font-semibold">Release details</h2>
            {!isEditing && <Button onClick={() => setIsEditing(true)}>Edit</Button>}
          </div>
          {isEditing ? (
            <TitleEditor title={title} onClose={() => setIsEditing(false)} />
          ) : (
            <dl className="mt-3 space-y-2.5 text-sm">
              {[
                ['Launch date', formatDate(title.targetLaunchDate)],
                ['Markets', title.targetMarkets.join(', ') || 'None'],
                ['Required locales', title.requiredLocales.join(', ') || 'None'],
                ['Age rating', title.ageRating ?? 'Not set'],
                ['Dependencies', title.dependencies.join('; ') || 'None'],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-[8.5rem_1fr] gap-2">
                  <dt className="text-soft">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>

      <section className="panel p-5" aria-labelledby="history-heading">
        <h2 id="history-heading" className="text-lg font-semibold">History</h2>
        <AuditList entries={title.auditLog} />
      </section>
    </div>
  );
}
