import type { ReadinessStatus } from '@studioops/shared';
import { CircleAlert, CircleCheck, OctagonX } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { RequestError } from '../api/client';
import { readinessLabel } from '../format';

const badgeStyle: Record<ReadinessStatus, string> = {
  READY: 'bg-ready-wash text-ready',
  NEEDS_REVIEW: 'bg-review-wash text-review',
  BLOCKED: 'bg-blocked-wash text-blocked',
};

export const readinessIcon = { READY: CircleCheck, NEEDS_REVIEW: CircleAlert, BLOCKED: OctagonX };

export function ReadinessBadge({ status }: { status: ReadinessStatus }) {
  const Icon = readinessIcon[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${badgeStyle[status]}`}>
      <Icon size={13} aria-hidden />
      {readinessLabel[status]}
    </span>
  );
}

const buttonStyle = {
  primary: 'bg-accent text-white hover:bg-petrol',
  secondary: 'border border-soft/50 bg-white text-ink hover:border-accent hover:text-accent',
  danger: 'border border-blocked/50 bg-white text-blocked hover:bg-blocked-wash',
};

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ComponentProps<'button'> & { variant?: keyof typeof buttonStyle }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded px-3 text-sm font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${buttonStyle[variant]} ${className}`}
      {...props}
    />
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-blocked">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-soft">{hint}</span>
      )}
    </label>
  );
}

const hints: Record<string, string> = {
  DATABASE_UNAVAILABLE: 'If you run the app locally, start it with "npm run db:up", then try again.',
  UNREACHABLE: 'Check that the API is running, then try again.',
};

export function ErrorNotice({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const hint = error instanceof RequestError ? hints[error.code] : undefined;
  return (
    <div role="alert" className="panel flex flex-wrap items-center justify-between gap-3 border-blocked/40 p-4">
      <div>
        <p className="font-semibold text-blocked">{error.message}</p>
        {hint && <p className="mt-0.5 text-sm text-soft">{hint}</p>}
      </div>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="panel animate-pulse p-6 text-sm text-soft">
      Loading {label}…
    </p>
  );
}
