import { LOCALIZATION_LOCK_DAYS, NEAR_LAUNCH_DAYS, type ReadinessStatus, type TitleSummary } from '@studioops/shared';
import { Link } from 'react-router';
import { daysLabel, daysUntil, formatDate, readinessLabel } from '../format';
import { readinessIcon } from './ui';

const LANE_HEIGHT = 34;
const WIDTH = 960;

const markColor: Record<ReadinessStatus, string> = {
  READY: 'text-ready',
  NEEDS_REVIEW: 'text-review',
  BLOCKED: 'text-blocked',
};

function layout(titles: TitleSummary[]) {
  const dated = titles
    .flatMap((title) => (title.targetLaunchDate ? [{ title, days: daysUntil(title.targetLaunchDate) }] : []))
    .filter(({ days }) => days >= 0)
    .sort((a, b) => a.days - b.days);
  const span = Math.max(60, Math.ceil(((dated.at(-1)?.days ?? 0) + 5) / 15) * 15);
  const laneEnds: number[] = [];

  const marks = dated.map(({ title, days }) => {
    const x = (days / span) * WIDTH;
    const labelWidth = title.title.length * 7.2 + 34;
    const flipped = x + labelWidth > WIDTH;
    const start = flipped ? x - labelWidth : x - 10;
    const free = laneEnds.findIndex((end) => end <= start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = flipped ? x + 14 : x + labelWidth;
    return { title, days, left: (days / span) * 100, lane, flipped };
  });
  return { marks, span, lanes: Math.max(laneEnds.length, 1) };
}

export function Runway({ titles }: { titles: TitleSummary[] }) {
  const { marks, span, lanes } = layout(titles);
  const offRunway = titles.length - marks.length;
  const percent = (days: number) => `${(days / span) * 100}%`;
  const ticks = Array.from({ length: Math.floor(span / 15) + 1 }, (_, i) => i * 15).filter((d) => d !== 15 && d !== 30);

  return (
    <section className="panel p-5" aria-labelledby="runway-title">
      <h2 id="runway-title" className="text-lg font-semibold">Launch runway</h2>
      <p className="mt-0.5 max-w-prose text-sm text-soft">
        Days until launch. The closer a title gets, the fewer open problems it can carry.
      </p>
      <div className="mt-4 overflow-x-auto pb-1">
        <div className="relative min-w-[60rem]" style={{ height: lanes * LANE_HEIGHT + 78 }}>
          <div className="absolute top-0 bottom-7 left-0 bg-blocked-wash/70" style={{ width: percent(NEAR_LAUNCH_DAYS) }}>
            <p className="px-2 pt-1.5 text-xs leading-tight text-blocked">Any high-severity blocker stops launch</p>
          </div>
          <div
            className="absolute top-0 bottom-7 bg-review-wash/70"
            style={{ left: percent(NEAR_LAUNCH_DAYS), width: percent(LOCALIZATION_LOCK_DAYS - NEAR_LAUNCH_DAYS) }}
          >
            <p className="px-2 pt-1.5 text-xs leading-tight text-review">Missing dubs or subtitles stop launch</p>
          </div>

          <ul className="absolute inset-x-0 top-11">
            {marks.map(({ title, days, left, lane, flipped }) => {
              const Icon = readinessIcon[title.readiness];
              return (
                <li key={title.id} className="absolute" style={{ left: `${left}%`, top: lane * LANE_HEIGHT }}>
                  <Link
                    to={`/titles/${title.id}`}
                    title={`${readinessLabel[title.readiness]}, launches ${formatDate(title.targetLaunchDate)} (${daysLabel(days)})`}
                    className={`group flex h-7 items-center gap-1.5 text-sm font-medium whitespace-nowrap ${
                      flipped ? '-translate-x-[calc(100%-9px)] flex-row-reverse' : '-translate-x-[9px]'
                    }`}
                  >
                    <Icon size={18} className={`${markColor[title.readiness]} shrink-0`} aria-label={readinessLabel[title.readiness]} />
                    <span className="group-hover:underline">{title.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="absolute inset-x-0 bottom-7 border-t border-soft" />
          {[...ticks, NEAR_LAUNCH_DAYS, LOCALIZATION_LOCK_DAYS].map((day) => (
            <span
              key={day}
              className={`absolute bottom-0 pt-1 text-xs whitespace-nowrap text-soft tabular-nums ${day === 0 ? '' : day === span ? '-translate-x-full' : '-translate-x-1/2'}`}
              style={{ left: percent(day) }}
            >
              {day === 0 ? 'Today' : `${day} days`}
            </span>
          ))}
        </div>
      </div>
      {offRunway > 0 && (
        <p className="mt-2 text-sm text-soft">
          {offRunway} {offRunway === 1 ? 'title is' : 'titles are'} not shown because the launch date is missing or has passed.
        </p>
      )}
    </section>
  );
}
