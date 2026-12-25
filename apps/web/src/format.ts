import type { AuditAction, BlockerCategory, ContentType, ReadinessStatus, Severity } from '@studioops/shared';

export const readinessLabel: Record<ReadinessStatus, string> = {
  READY: 'Ready',
  NEEDS_REVIEW: 'Needs review',
  BLOCKED: 'Blocked',
};

export const contentTypeLabel: Record<ContentType, string> = { SERIES: 'Series', FILM: 'Film', GAME: 'Game' };

export const categoryLabel: Record<BlockerCategory, string> = {
  LEGAL: 'Legal',
  LOCALIZATION: 'Localization',
  RATING: 'Rating',
  TECHNICAL: 'Technical',
  MARKETING: 'Marketing',
  DEPENDENCY: 'Dependency',
};

export const severityLabel: Record<Severity, string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' };

export const actionLabel: Record<AuditAction, string> = {
  TITLE_CREATED: 'created the title',
  TITLE_UPDATED: 'edited the title',
  TITLE_ARCHIVED: 'archived the title',
  BLOCKER_OPENED: 'opened a blocker',
  BLOCKER_RESOLVED: 'resolved a blocker',
  EXTRACTION_COMPLETED: 'extracted a brief',
  EXTRACTION_FAILED: 'could not extract a brief',
  EXTRACTION_EDITED: 'edited an extraction',
  EXTRACTION_APPROVED: 'approved an extraction',
  EXTRACTION_REJECTED: 'rejected an extraction',
};

const DAY = 86_400_000;

export function daysUntil(date: string, now = new Date()) {
  return Math.round((Date.parse(date) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / DAY);
}

export function daysLabel(days: number) {
  if (days === 0) return 'today';
  const count = `${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'}`;
  return days > 0 ? `in ${count}` : `${count} ago`;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export const formatDate = (date: string | null) => (date ? dateFormat.format(new Date(date)) : 'Not set');
export const formatTime = (iso: string) => timeFormat.format(new Date(iso));

export const splitList = (text: string) => text.split(/[\s,]+/).filter(Boolean);
export const splitLines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);
