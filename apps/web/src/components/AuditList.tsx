import type { AuditDiff, AuditEntry } from '@studioops/shared';
import { Link } from 'react-router';
import { operatorName } from '../api/operator';
import { actionLabel, formatTime } from '../format';

const fieldLabel = (key: string) => {
  const words = key.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'none';
  if (Array.isArray(value)) return value.length > 0 ? value.map(formatValue).join(', ') : 'none';
  if (typeof value === 'object') return Object.values(value).filter((v) => v !== null).map(formatValue).join(' ');
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return String(value);
}

function Diff({ diff }: { diff: AuditDiff }) {
  return (
    <dl className="mt-2 space-y-1 rounded bg-page p-3 text-sm">
      {Object.entries(diff).map(([field, { before, after }]) => (
        <div key={field} className="grid gap-x-3 sm:grid-cols-[9rem_1fr]">
          <dt className="text-soft">{fieldLabel(field)}</dt>
          <dd className="min-w-0 break-words">
            {before !== null && (
              <>
                <del className="text-soft">{formatValue(before)}</del>
                <span className="sr-only"> changed to </span>{' '}
              </>
            )}
            <ins className="no-underline">{formatValue(after)}</ins>
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function AuditList({
  entries,
  titleNames,
}: {
  entries: AuditEntry[];
  titleNames?: Map<string, string>;
}) {
  return (
    <ol className="divide-y divide-line">
      {entries.map((entry) => (
        <li key={entry.id} className="py-3">
          <details>
            <summary className="flex flex-wrap items-baseline gap-x-2 text-sm marker:content-none">
              <span className="font-semibold">{operatorName(entry.actor)}</span>
              <span>{actionLabel[entry.action]}</span>
              {titleNames && entry.titleId && (
                <Link to={`/titles/${entry.titleId}`} className="font-medium text-accent underline underline-offset-2">
                  {titleNames.get(entry.titleId) ?? entry.titleId}
                </Link>
              )}
              {!entry.titleId && entry.extractionRunId && (
                <Link to={`/intake/${entry.extractionRunId}`} className="font-medium text-accent underline underline-offset-2">
                  Open extraction
                </Link>
              )}
              <time dateTime={entry.createdAt} className="ml-auto text-soft tabular-nums">
                {formatTime(entry.createdAt)}
              </time>
              <span className="text-accent">Changes</span>
            </summary>
            <Diff diff={entry.diff} />
          </details>
        </li>
      ))}
    </ol>
  );
}
