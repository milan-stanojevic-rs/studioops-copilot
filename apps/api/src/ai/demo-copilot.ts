import { setTimeout as sleep } from 'node:timers/promises';
import {
  type BlockerCategory,
  categoryLabel,
  formatDate,
  type ReadinessStatus,
  readinessLabel,
  severityLabel,
} from '@studioops/shared';
import { getTitleFacts, type SearchTitlesInput, searchTitles, type TitleFacts } from '../services/portfolio';
import type { CopilotEngine } from './copilot';
import { findMarkets } from './lexicon';

const CATEGORIES: [RegExp, BlockerCategory][] = [
  [/\b(locali[sz]ation|dub\w*|sub(title)?s?|locales?)\b/i, 'LOCALIZATION'],
  [/\b(legal|clearance|licen[cs]\w*|rights)\b/i, 'LEGAL'],
  [/\brating\b/i, 'RATING'],
  [/\b(technical|certification|build|crash\w*)\b/i, 'TECHNICAL'],
  [/\b(marketing|trailer)\b/i, 'MARKETING'],
  [/\bdependenc\w+\b/i, 'DEPENDENCY'],
];

export function quarterRange(quarter: number, year: number | null, now: Date) {
  const current = Math.floor(now.getUTCMonth() / 3) + 1;
  const y = year ?? now.getUTCFullYear() + (quarter < current ? 1 : 0);
  const date = (month: number, day: number) => new Date(Date.UTC(y, month, day)).toISOString().slice(0, 10);
  return { launchFrom: date((quarter - 1) * 3, 1), launchTo: date(quarter * 3, 0) };
}

export function parseQuestion(question: string, now = new Date()): SearchTitlesInput {
  const readiness: ReadinessStatus[] = [];
  if (/\b(blocked|blocking)\b/i.test(question)) readiness.push('BLOCKED');
  if (/\bneeds?[ _]review\b/i.test(question)) readiness.push('NEEDS_REVIEW');
  if (/\bready\b/i.test(question)) readiness.push('READY');

  const quarter = question.match(/\bQ([1-4])(?:\s+(\d{4}))?\b/i);
  const upcoming = /\bupcoming\b/i.test(question) ? { launchFrom: now.toISOString().slice(0, 10) } : {};
  const markets = findMarkets(question);

  return {
    ...(readiness.length > 0 && { readiness }),
    ...(markets.length > 0 && { markets }),
    ...(/\bgames?\b/i.test(question) && { contentType: 'GAME' as const }),
    ...(/\bfilms?\b/i.test(question) && { contentType: 'FILM' as const }),
    ...(/\bseries\b/i.test(question) && { contentType: 'SERIES' as const }),
    ...(CATEGORIES.find(([pattern]) => pattern.test(question)) && {
      blockerCategory: CATEGORIES.find(([pattern]) => pattern.test(question))![1],
    }),
    ...upcoming,
    ...(quarter && quarterRange(Number(quarter[1]), quarter[2] ? Number(quarter[2]) : null, now)),
  };
}

const heading = (t: TitleFacts) =>
  `**${t.title}** (${t.id}): ${readinessLabel[t.readiness].toLowerCase()}, ${
    t.targetLaunchDate ? `launches ${formatDate(t.targetLaunchDate)}` : 'no launch date'
  }`;

const reasons = (t: TitleFacts) => [
  ...t.openBlockers.map(
    (b) =>
      `${categoryLabel[b.category]}: ${b.description} (${severityLabel[b.severity].toLowerCase()} severity${b.blocking ? ', stops launch' : ''})`,
  ),
  ...t.missingMetadata,
];

function listAnswer(titles: TitleFacts[]) {
  if (titles.length === 0) return 'No titles match that question.';
  const lines = titles.map((t) => {
    const details = reasons(t).map((r) => `  - ${r}`);
    return [`- ${heading(t)}`, ...details].join('\n');
  });
  return `${titles.length} ${titles.length === 1 ? 'title matches' : 'titles match'}:\n\n${lines.join('\n')}`;
}

function checklistAnswer(titles: TitleFacts[]) {
  if (titles.length === 0) return 'No titles match that question, so there is nothing to check.';
  return titles
    .map((t) => {
      const tasks = [
        ...t.openBlockers.map((b) => `Resolve ${categoryLabel[b.category].toLowerCase()} blocker: ${b.description}`),
        ...t.missingMetadata.map((m) => `Fix metadata: ${m}`),
        ...t.dependencies.map((d) => `Confirm dependency: ${d}`),
      ];
      const items = tasks.length > 0 ? tasks : ['No open items. Confirm final sign-off'];
      return `${heading(t)}\n${items.map((i) => `- [ ] ${i}`).join('\n')}`;
    })
    .join('\n\n');
}

function overviewAnswer(titles: TitleFacts[]) {
  const count = (status: ReadinessStatus) => titles.filter((t) => t.readiness === status).length;
  return `There are ${titles.length} titles: ${count('READY')} ready, ${count('NEEDS_REVIEW')} in need of review and ${count('BLOCKED')} blocked.

Demo Mode understands filters for readiness, market, quarter, content type and blocker category, title IDs, and the word "checklist". For example: "Which Q1 titles are blocked on localization and why?"`;
}

export const demoCopilot: CopilotEngine = async function* ({ db, request, signal }) {
  const question = request.messages.at(-1)!.content;
  const filters = parseQuestion(question);
  const hasFilters = Object.keys(filters).length > 0;
  const id =
    question.match(/\bTTL-\d+\b/i)?.[0].toUpperCase() ??
    (/\bthis (title|release)\b/i.test(question) || !hasFilters ? request.titleId : undefined);
  const wantsChecklist = /\bchecklist\b/i.test(question);

  let answer: string;
  if (id) {
    yield { event: 'tool', data: { name: 'get_title', input: { id } } };
    const title = await getTitleFacts(db, id);
    answer = title ? (wantsChecklist ? checklistAnswer([title]) : listAnswer([title])) : `No title has the ID ${id}.`;
  } else {
    yield { event: 'tool', data: { name: 'search_titles', input: filters } };
    let titles = await searchTitles(db, filters);
    if (filters.readiness?.includes('BLOCKED') && filters.blockerCategory) {
      titles = titles.filter((t) =>
        t.openBlockers.some((b) => b.blocking && b.category === filters.blockerCategory),
      );
    }
    answer = wantsChecklist ? checklistAnswer(titles) : hasFilters ? listAnswer(titles) : overviewAnswer(titles);
  }

  for (const text of answer.match(/\S+\s*/g) ?? []) {
    await sleep(12, undefined, { signal });
    yield { event: 'delta', data: { text } };
  }
  return 'end_turn';
};
