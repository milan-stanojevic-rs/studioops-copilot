import type { AssetStatus, ExtractedRisk, LocaleAssets } from '@studioops/shared';
import type { Extractor } from './extraction';
import { findMarkets, LANGUAGES, unique } from './lexicon';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';

const LEGAL = /\b(legal|clearances?|cleared|rights|licen[cs]es?|releases? form|location release)\b/i;
const LOCALIZATION = /\b(sub(title)?s?|dub(s|bed|bing)?|loc|localization|translation|strings)\b/i;
const PROBLEM = /\b(risks?|fail(s|ed|ing)?|crash(es)?|bugs?|blocked|delay(ed)?|issues?|problems?|on hold|times? out|outdated|late)\b/i;

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);

function findTitle(text: string) {
  const labelled = text.match(/^\s*title:\s*(.+)$/im)?.[1];
  const title = labelled ?? text.trim().split(/[,:(\n]|\.\s/)[0] ?? '';
  return title.trim().replace(/\s+S\d+$/i, '').slice(0, 200);
}

function findContentType(text: string) {
  if (/\b(series|season|episodes?|eps|\d+-part)\b|\bS\d+\b/i.test(text)) return 'SERIES';
  if (/\b(game|co-op|multiplayer|gameplay|android|ios)\b/i.test(text)) return 'GAME';
  if (/\b(film|feature|movie)\b/i.test(text)) return 'FILM';
  return undefined;
}

function findDate(text: string, now: Date) {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (iso) return iso;

  const dayFirst = text.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH}\\s+(\\d{4})\\b`, 'i'));
  const monthFirst = text.match(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i'));
  const [day, month, year] = dayFirst
    ? [dayFirst[1], dayFirst[2], dayFirst[3]]
    : [monthFirst?.[2], monthFirst?.[1], monthFirst?.[3]];
  if (day && month && year) {
    const monthNumber = MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1;
    return `${year}-${String(monthNumber).padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  const relative = text.match(/\bin (\d{1,3}) (day|week)s?\b/i);
  if (!relative) return null;
  const days = Number(relative[1]) * (relative[2]?.toLowerCase() === 'week' ? 7 : 1);
  return new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

function assetStatus(clause: string): AssetStatus {
  if (/\bno (dub|sub)\w*( is)? (planned|needed|required)|\bnot (needed|required)|\bno dubbing\b/i.test(clause)) return 'NOT_REQUIRED';
  if (/\b(missing|not (yet )?started|not booked)\b|\bno\b.*\bvendor\b/i.test(clause)) return 'MISSING';
  if (/\b(in progress|recording|in translation|with the vendor|pending|still|waiting|not (ready|done|finished))\b/i.test(clause)) return 'IN_PROGRESS';
  if (/\b(ready|done|complete[d]?|delivered|finished|approved|are in|is in)\b/i.test(clause)) return 'READY';
  return 'NOT_STATED';
}

function findLocales(clause: string) {
  const names = Object.entries(LANGUAGES)
    .filter(([name]) => new RegExp(`\\b${name}\\b`, 'i').test(clause))
    .map(([, locale]) => locale);
  const tags = clause.match(/\b[a-z]{2}-(?:[A-Z]{2}|\d{3})\b/g) ?? [];
  const codes = [...clause.matchAll(/\b([A-Z]{2})(?= (?:subs?|subtitles|dub)\b)/g)].map((m) =>
    Object.values(LANGUAGES).find((locale) => locale.endsWith(`-${m[1]}`)),
  );
  return unique([...tags, ...names, ...codes.filter((c) => c !== undefined)]);
}

function findLocalization(text: string): LocaleAssets[] {
  const found = new Map<string, LocaleAssets>();
  let current: string[] = [];
  for (const clause of text.split(/[.;,!\n]|\band\b/)) {
    const locales = findLocales(clause);
    if (locales.length > 0) current = locales;
    for (const locale of locales) {
      if (!found.has(locale)) found.set(locale, { locale, subtitles: 'NOT_STATED', dub: 'NOT_STATED' });
    }
    const status = assetStatus(clause);
    if (status === 'NOT_STATED') continue;
    for (const locale of current) {
      const assets = found.get(locale)!;
      if (/\bsub(title)?s?\b/i.test(clause)) assets.subtitles = status;
      if (/\bdub/i.test(clause)) assets.dub = status;
    }
  }
  return [...found.values()];
}

function isLegalCleared(text: string) {
  const mentions = sentences(text).filter((s) => LEGAL.test(s));
  const open = mentions.some((s) => /\b(not|pending|waiting|unsigned|still|negotiat\w*|missing|unclear)\b/i.test(s));
  const confirmed = mentions.some((s) => /\b(cleared|signed off|ok|approved|complete)\b/i.test(s));
  return confirmed && !open;
}

function toRisk(sentence: string): ExtractedRisk {
  const category = /\brating\b/i.test(sentence)
    ? 'RATING'
    : /\b(crash\w*|build|cert\w*|servers?|load|bugs?|patch|android|ios|times? out)\b/i.test(sentence)
      ? 'TECHNICAL'
      : /\b(trailer|key art|screenshots?|marketing|poster)\b/i.test(sentence)
        ? 'MARKETING'
        : 'DEPENDENCY';
  const severity = /\b(minor|low|cosmetic)\b/i.test(sentence)
    ? 'LOW'
    : /\b(fail\w*|crash\w*|blocked|critical|high|times? out)\b/i.test(sentence)
      ? 'HIGH'
      : 'MEDIUM';
  return { description: sentence.slice(0, 500), category, severity, locale: null };
}

export function parseBrief(text: string, now = new Date()) {
  const localization = findLocalization(text);
  return {
    title: findTitle(text),
    contentType: findContentType(text),
    targetLaunchDate: findDate(text, now),
    targetMarkets: findMarkets(text.replace(/\b[A-Z]{2}(?= (?:subs?|subtitles|dub)\b)/g, '')),
    requiredLocales: localization.map((l) => l.locale),
    ageRating: text.match(/\b\d{1,2}\+/)?.[0] ?? null,
    risks: sentences(text)
      .filter((s) => PROBLEM.test(s) && !LEGAL.test(s) && !LOCALIZATION.test(s))
      .map(toRisk),
    dependencies: unique(
      [...text.matchAll(/\b(?:waiting (?:on|for)|depends on|needs) (?:the )?([^.;,!\n]+)/gi)].map((m) =>
        m[1]!.trim().slice(0, 300),
      ),
    ),
    legalCleared: isLegalCleared(text),
    localization,
  };
}

export const demoExtractor: Extractor = async (brief) => ({
  text: JSON.stringify(parseBrief(brief)),
  inputTokens: 0,
  outputTokens: 0,
});
