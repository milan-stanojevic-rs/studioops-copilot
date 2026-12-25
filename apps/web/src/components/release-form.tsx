import type { ContentType } from '@studioops/shared';
import type { Issue } from '../api/client';
import { contentTypeLabel } from '../format';
import { Field } from './ui';

export interface ReleaseDraft {
  title: string;
  contentType: ContentType;
  targetLaunchDate: string;
  targetMarkets: string;
  ageRating: string;
  dependencies: string;
}

export const issueFor = (issues: Issue[], path: string) =>
  issues.find((i) => i.path === path || i.path.startsWith(`${path}.`))?.message;

export function ReleaseFields<T extends ReleaseDraft>({
  draft,
  onChange,
  issues,
}: {
  draft: T;
  onChange: (patch: Partial<ReleaseDraft>) => void;
  issues: Issue[];
}) {
  const invalid = (path: string) => ({ 'aria-invalid': Boolean(issueFor(issues, path)) });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label="Title" error={issueFor(issues, 'title')}>
          <input className="field" value={draft.title} onChange={(e) => onChange({ title: e.target.value })} {...invalid('title')} />
        </Field>
      </div>
      <Field label="Content type">
        <select className="field" value={draft.contentType} onChange={(e) => onChange({ contentType: e.target.value as ContentType })}>
          {Object.entries(contentTypeLabel).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </Field>
      <Field label="Launch date" error={issueFor(issues, 'targetLaunchDate')}>
        <input
          type="date"
          className="field"
          value={draft.targetLaunchDate}
          onChange={(e) => onChange({ targetLaunchDate: e.target.value })}
          {...invalid('targetLaunchDate')}
        />
      </Field>
      <Field label="Markets" hint="Country codes, for example PL, DE" error={issueFor(issues, 'targetMarkets')}>
        <input
          className="field"
          value={draft.targetMarkets}
          onChange={(e) => onChange({ targetMarkets: e.target.value })}
          {...invalid('targetMarkets')}
        />
      </Field>
      <Field label="Age rating" error={issueFor(issues, 'ageRating')}>
        <input
          className="field"
          value={draft.ageRating}
          onChange={(e) => onChange({ ageRating: e.target.value })}
          {...invalid('ageRating')}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label="Dependencies" hint="One per line" error={issueFor(issues, 'dependencies')}>
          <textarea
            rows={2}
            className="field"
            value={draft.dependencies}
            onChange={(e) => onChange({ dependencies: e.target.value })}
          />
        </Field>
      </div>
    </div>
  );
}
