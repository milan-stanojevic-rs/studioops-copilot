import type { BlockerCategory, ContentType, ReadinessStatus, Severity } from './common';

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

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export const formatDate = (date: string | null) => (date ? dateFormat.format(new Date(date)) : 'Not set');
