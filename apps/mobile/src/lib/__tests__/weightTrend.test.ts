import { addDays } from '@/lib/dates';
import {
  direction,
  formatDelta,
  paceFor,
  paceShort,
  projection,
  spanPhrase,
  spanShort,
  storyLine,
  trendGeometry,
  trendSeries,
  weightStory,
} from '@/lib/weightTrend';
import type { BodyMetric } from '@/types/bodyMetrics';

const TODAY = '2026-12-06';
const row = (ago: number, weightKg: number): BodyMetric => ({
  date: addDays(TODAY, -ago),
  weightKg,
  waistCm: null,
});

/** A daily weigh-in for `days` days ending today, moving `perDay` kg a day. */
function steady(days: number, start: number, perDay: number): BodyMetric[] {
  return Array.from({ length: days }, (_, i) => row(days - 1 - i, start + perDay * i));
}

describe('trendSeries', () => {
  it('is empty with no weigh-ins', () => {
    expect(trendSeries([])).toEqual([]);
  });

  it('starts at the first weigh-in and smooths by 0.1, oldest first from any order', () => {
    const series = trendSeries([row(0, 79), row(2, 80)]);
    expect(series.map((p) => p.date)).toEqual([addDays(TODAY, -2), TODAY]);
    expect(series[0]).toMatchObject({ raw: 80, trend: 80 });
    expect(series[1]!.raw).toBe(79);
    expect(series[1]!.trend).toBeCloseTo(79.9, 5);
  });
});

describe('weightStory', () => {
  it('is null with no or one weigh-in', () => {
    expect(weightStory([], 'lose', TODAY, 28)).toBeNull();
    expect(weightStory(trendSeries([row(0, 80)]), 'lose', TODAY, 28)).toBeNull();
  });

  it('is null when every weigh-in is before the window', () => {
    expect(weightStory(trendSeries([row(60, 80), row(50, 79)]), 'lose', TODAY, 28)).toBeNull();
  });

  it('calls two close weigh-ins early rather than judging the pace', () => {
    const story = weightStory(trendSeries([row(1, 80), row(0, 79)]), 'lose', TODAY, 28)!;
    expect(story.pace).toBe('early');
    expect(story.days).toBe(1);
  });

  it('measures from the trend just before the window when there is one', () => {
    const series = trendSeries(steady(60, 90, -0.1));
    const story = weightStory(series, 'lose', TODAY, 28)!;
    expect(story.days).toBe(28);
    expect(story.changeKg).toBeLessThan(0);
    expect(story.trendKg).toBeCloseTo(series[series.length - 1]!.trend, 1);
  });

  it('is on pace for a steady 0.5% a week loss', () => {
    // 80 kg losing 0.4 kg a week.
    const story = weightStory(trendSeries(steady(90, 85, -0.4 / 7)), 'lose', TODAY, 28)!;
    expect(story.pace).toBe('on_pace');
    expect(story.weeklyKg).toBeCloseTo(-0.4, 1);
  });

  it('judges the same data against each goal', () => {
    const series = trendSeries(steady(90, 85, -0.4 / 7));
    expect(weightStory(series, 'gain', TODAY, 28)!.pace).toBe('opposite');
    expect(weightStory(series, 'maintain', TODAY, 28)!.pace).toBe('drifting');
    expect(weightStory(series, null, TODAY, 28)!.pace).toBe('no_goal');
  });
});

describe('paceFor', () => {
  it('bands losing, gaining and maintaining by share of body weight a week', () => {
    expect(paceFor('lose', -0.005)).toBe('on_pace');
    expect(paceFor('lose', -0.015)).toBe('fast');
    expect(paceFor('lose', -0.001)).toBe('slow');
    expect(paceFor('lose', 0.004)).toBe('opposite');
    expect(paceFor('gain', 0.003)).toBe('on_pace');
    expect(paceFor('gain', 0.008)).toBe('fast');
    expect(paceFor('gain', 0)).toBe('slow');
    expect(paceFor('maintain', 0.001)).toBe('steady');
    expect(paceFor('maintain', -0.004)).toBe('drifting');
    expect(paceFor(null, -0.005)).toBe('no_goal');
  });
});

describe('spanPhrase', () => {
  it('reads as days, weeks or months', () => {
    expect(spanPhrase(1)).toBe('1 day');
    expect(spanPhrase(9)).toBe('9 days');
    expect(spanPhrase(7)).toBe('1 week');
    expect(spanPhrase(28)).toBe('4 weeks');
    expect(spanPhrase(90)).toBe('3 months');
  });
});

describe('storyLine and formatDelta', () => {
  it('uses a real minus sign and the person’s units', () => {
    expect(formatDelta(-0.8165, 'imperial')).toBe('−1.8 lb');
    expect(formatDelta(0.4, 'metric')).toBe('+0.4 kg');
    expect(formatDelta(0.01, 'metric')).toBe('0.0 kg');
  });

  it('says the change, the span and the pace in one sentence', () => {
    const series = trendSeries(steady(90, 85, -0.4 / 7));
    const story = weightStory(series, 'lose', TODAY, 28)!;
    expect(storyLine(story, 'lose', 'metric')).toMatch(
      /^−\d\.\d kg in 4 weeks, on pace for your goal\.$/,
    );
    expect(storyLine({ ...story, pace: 'no_goal' }, null, 'metric')).toMatch(/in 4 weeks\.$/);
  });

  it('asks for more weigh-ins when early', () => {
    const story = weightStory(trendSeries([row(1, 80), row(0, 79)]), 'lose', TODAY, 28)!;
    expect(storyLine(story, 'lose', 'metric')).toContain('A few more weigh-ins');
  });

  it('names the direction in words, as shown', () => {
    const base = { days: 28, weeklyKg: 0, trendKg: 80, pace: 'steady' as const };
    expect(direction({ ...base, changeKg: -0.5 }, 'metric')).toBe('down');
    expect(direction({ ...base, changeKg: 0.5 }, 'metric')).toBe('up');
    expect(direction({ ...base, changeKg: 0.02 }, 'metric')).toBe('flat');
  });
});

describe('projection', () => {
  const series = trendSeries(steady(30, 82, -0.06));
  const story = weightStory(series, 'lose', TODAY, 28);

  it('is empty without a story or while early', () => {
    expect(projection(series, null)).toEqual([]);
    expect(projection(series, { ...story!, pace: 'early' })).toEqual([]);
  });

  it('continues the pace from the last weigh-in in a band that widens', () => {
    const band = projection(series, story, 14);
    expect(band).toHaveLength(15);
    expect(band[0]!.date).toBe(TODAY);
    expect(band[14]!.date).toBe(addDays(TODAY, 14));
    expect(band[14]!.mid).toBeLessThan(band[0]!.mid);
    const width = (i: number) => band[i]!.high - band[i]!.low;
    expect(width(14)).toBeGreaterThan(width(0));
    expect(width(0)).toBeGreaterThanOrEqual(0.29);
  });
});

describe('trendGeometry', () => {
  it('is empty with no points or no room', () => {
    expect(trendGeometry([], [], 100, 100).trend).toEqual([]);
    expect(trendGeometry(trendSeries([row(0, 80)]), [], 0, 100).trend).toEqual([]);
  });

  it('centers a single weigh-in', () => {
    const geometry = trendGeometry(trendSeries([row(0, 80)]), [], 200, 100);
    expect(geometry.raw[0]).toMatchObject({ x: 100, y: 50 });
  });

  it('spans x across history and projection and keeps everything inside the box', () => {
    const series = trendSeries(steady(14, 82, -0.1));
    const story = weightStory(series, 'lose', TODAY, 28);
    const band = projection(series, story, 14);
    const geometry = trendGeometry(series, band, 280, 120);
    expect(geometry.trend[0]!.x).toBe(0);
    expect(geometry.band[geometry.band.length - 1]!.x).toBe(280);
    // History ends half way: 13 days of 27.
    expect(geometry.trend[geometry.trend.length - 1]!.x).toBeCloseTo((13 / 27) * 280, 5);
    for (const p of [...geometry.trend, ...geometry.raw]) {
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(120);
    }
    for (const c of geometry.band) {
      expect(c.top).toBeLessThanOrEqual(c.bottom);
      expect(c.top).toBeGreaterThanOrEqual(0);
      expect(c.bottom).toBeLessThanOrEqual(120);
    }
  });
});

it('measures a sparse history over the window, not back to an old weigh-in', () => {
  const story = weightStory(
    trendSeries([row(200, 85), row(20, 81), row(3, 80), row(0, 79.4)]),
    'lose',
    TODAY,
    30,
  )!;
  expect(story.days).toBe(30);
  expect(story.pace).toBe('on_pace');
  expect(storyLine(story, 'lose', 'metric')).toBe('−1.3 kg in 4 weeks, on pace for your goal.');
});

it('has short words for the tile', () => {
  expect(paceShort('on_pace')).toBe('On pace');
  expect(paceShort('early')).toBe('Early days');
  expect(paceShort('no_goal')).toBe('');
  expect(spanShort(28)).toBe('4 wk');
  expect(spanShort(5)).toBe('5 d');
});
