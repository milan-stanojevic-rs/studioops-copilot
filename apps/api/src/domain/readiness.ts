import {
  type AssetStatus,
  type BlockerCategory,
  type ExtractedBrief,
  LOCALIZATION_LOCK_DAYS,
  type LocaleAssets,
  NEAR_LAUNCH_DAYS,
  type ReadinessFlag,
  type ReadinessStatus,
  type Severity,
} from '@studioops/shared';

const DAY_MS = 86_400_000;

export interface OpenBlocker {
  id: string | null;
  category: BlockerCategory;
  severity: Severity;
  description: string;
}

export interface ReadinessInput {
  targetLaunchDate: Date | null;
  targetMarkets: string[];
  requiredLocales: string[];
  ageRating: string | null;
  openBlockers: OpenBlocker[];
}

export interface BlockerDraft {
  category: BlockerCategory;
  severity: Severity;
  description: string;
  locale: string | null;
}

export function daysUntil(date: Date, now: Date): number {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((date.getTime() - today) / DAY_MS);
}

function blockerFlag(blocker: OpenBlocker, days: number | null): ReadinessFlag | null {
  const flag = (code: ReadinessFlag['code'], level: ReadinessFlag['level']): ReadinessFlag => ({
    code,
    level,
    message: blocker.description,
    blockerId: blocker.id,
  });

  if (blocker.category === 'LEGAL') return flag('LEGAL_CLEARANCE_MISSING', 'BLOCKING');
  if (blocker.category === 'LOCALIZATION') {
    const locked = blocker.severity === 'HIGH' && days !== null && days <= LOCALIZATION_LOCK_DAYS;
    return flag('LOCALIZATION_INCOMPLETE', locked ? 'BLOCKING' : 'WARNING');
  }
  if (blocker.severity === 'HIGH' && days !== null && days <= NEAR_LAUNCH_DAYS) {
    return flag('HIGH_RISK_NEAR_LAUNCH', 'BLOCKING');
  }
  return blocker.severity === 'LOW' ? null : flag('OPEN_BLOCKER', 'WARNING');
}

export function evaluateReadiness(
  input: ReadinessInput,
  now = new Date(),
): { status: ReadinessStatus; flags: ReadinessFlag[] } {
  const days = input.targetLaunchDate ? daysUntil(input.targetLaunchDate, now) : null;
  const flags = input.openBlockers.map((b) => blockerFlag(b, days)).filter((f) => f !== null);

  const warn = (code: ReadinessFlag['code'], message: string) =>
    flags.push({ code, level: 'WARNING', message, blockerId: null });

  if (days === null) warn('LAUNCH_DATE_MISSING', 'No target launch date');
  else if (days < 0) warn('LAUNCH_DATE_PASSED', `Target launch date passed ${-days} day(s) ago`);
  if (!input.ageRating) warn('AGE_RATING_MISSING', 'No age rating recorded');
  if (input.targetMarkets.length === 0) warn('MARKETS_MISSING', 'No target markets');
  if (input.requiredLocales.length === 0) warn('LOCALES_MISSING', 'No required locales');

  const status = flags.some((f) => f.level === 'BLOCKING')
    ? 'BLOCKED'
    : flags.length > 0
      ? 'NEEDS_REVIEW'
      : 'READY';
  return { status, flags };
}

const DONE: AssetStatus[] = ['READY', 'NOT_REQUIRED'];

/** Turns missing clearance and unfinished locales into blockers, so nothing unconfirmed can read as READY. */
export function deriveIntakeBlockers(facts: {
  legalCleared: boolean;
  requiredLocales: string[];
  localization: LocaleAssets[];
}): BlockerDraft[] {
  const drafts: BlockerDraft[] = [];

  if (!facts.legalCleared) {
    drafts.push({
      category: 'LEGAL',
      severity: 'HIGH',
      description: 'Legal clearance is not confirmed',
      locale: null,
    });
  }

  for (const locale of facts.requiredLocales) {
    const { subtitles, dub } = facts.localization.find((l) => l.locale === locale) ?? {
      subtitles: 'NOT_STATED' as const,
      dub: 'NOT_STATED' as const,
    };
    const gaps = Object.entries({ subtitles, dub }).filter(([, status]) => !DONE.includes(status));
    if (gaps.length === 0) continue;

    drafts.push({
      category: 'LOCALIZATION',
      severity: gaps.some(([, status]) => status === 'MISSING') ? 'HIGH' : 'MEDIUM',
      description: `${locale}: ${gaps
        .map(([asset, status]) => `${asset} ${status.toLowerCase().replace('_', ' ')}`)
        .join(', ')}`,
      locale,
    });
  }

  return drafts;
}

export function evaluateBrief(brief: ExtractedBrief, now = new Date()) {
  return evaluateReadiness(
    {
      ...brief,
      targetLaunchDate: brief.targetLaunchDate ? new Date(brief.targetLaunchDate) : null,
      openBlockers: [...deriveIntakeBlockers(brief), ...brief.risks].map((b) => ({ ...b, id: null })),
    },
    now,
  );
}
