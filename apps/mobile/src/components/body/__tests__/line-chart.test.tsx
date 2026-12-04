import { fireEvent, render, screen } from '@testing-library/react-native';

import { LineChart, SMALL_DOT_LIMIT } from '@/components/body';
import { addDays } from '@/lib/dates';
import type { BodyMetric } from '@/types/bodyMetrics';

const LABEL = 'Weight from 82.0 to 79.4 kilograms over the last 30 days';

function rows(count: number, start = '2026-10-01'): BodyMetric[] {
  return Array.from({ length: count }, (_, i) => ({
    date: addDays(start, i),
    weightKg: 82 - i * 0.1,
    waistCm: null,
  }));
}

async function draw(points: BodyMetric[], width = 320) {
  await render(<LineChart points={points} accessibilityLabel={LABEL} />);
  const chart = screen.getByTestId('line-chart');
  await fireEvent(chart, 'layout', { nativeEvent: { layout: { width, height: 200, x: 0, y: 0 } } });
  return chart;
}

describe('LineChart', () => {
  it('is one accessible image with a summary label', async () => {
    const chart = await draw(rows(30));
    expect(chart).toHaveProp('accessible', true);
    expect(chart).toHaveProp('accessibilityRole', 'image');
    expect(screen.getByLabelText(LABEL)).toBe(chart);
  });

  it('draws a segment between each pair, a dot per point, a larger end dot and fill', async () => {
    await draw(rows(30));
    expect(screen.getAllByTestId('chart-segment')).toHaveLength(29);
    expect(screen.getAllByTestId('chart-dot')).toHaveLength(29);
    expect(screen.getAllByTestId('chart-end-dot')).toHaveLength(1);
    expect(screen.getAllByTestId('chart-fill').length).toBeGreaterThan(0);
  });

  it('rotates each segment by its angle and sizes it to the distance between points', async () => {
    await draw([
      { date: '2026-10-01', weightKg: 80, waistCm: null },
      { date: '2026-10-02', weightKg: 80, waistCm: null },
    ]);
    const segment = screen.getByTestId('chart-segment');
    // A flat line: no rotation, as wide as the plot (320 minus the end-dot inset on each side).
    expect(segment).toHaveStyle({ width: 308, transform: [{ rotate: '0rad' }] });
  });

  it('shows at most 5 date labels', async () => {
    await draw(rows(29));
    expect(screen.getAllByTestId('chart-x-label').map((l) => l.props.children)).toEqual([
      'Oct 1',
      'Oct 8',
      'Oct 15',
      'Oct 22',
      'Oct 29',
    ]);
  });

  it('handles 365 points without small dots', async () => {
    await draw(rows(365));
    expect(screen.getAllByTestId('chart-segment')).toHaveLength(364);
    expect(screen.queryAllByTestId('chart-dot')).toHaveLength(0);
    expect(screen.getAllByTestId('chart-end-dot')).toHaveLength(1);
    expect(screen.getAllByTestId('chart-x-label')).toHaveLength(5);
    expect(SMALL_DOT_LIMIT).toBeLessThan(365);
  });

  it('draws only the end dot for one point, and nothing for none, without crashing', async () => {
    await draw(rows(1));
    expect(screen.queryAllByTestId('chart-segment')).toHaveLength(0);
    expect(screen.queryAllByTestId('chart-fill')).toHaveLength(0);
    expect(screen.getAllByTestId('chart-end-dot')).toHaveLength(1);

    await draw([]);
    expect(screen.queryAllByTestId('chart-end-dot')).toHaveLength(0);
    expect(screen.getByLabelText(LABEL)).toBeOnTheScreen();
  });

  it('draws nothing before it knows its width', async () => {
    await render(<LineChart points={rows(10)} accessibilityLabel={LABEL} />);
    expect(screen.queryAllByTestId('chart-segment')).toHaveLength(0);
  });
});
