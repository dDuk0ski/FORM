import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';

import { ml } from '@/api/ml';
import TodayScreen from '@/app/(tabs)/index';
import { todayFixture } from '@/mocks/today';
import { createWrapper } from '@/test-utils/providers';
import type { TodayResponse } from '@/types/api';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

beforeEach(async () => {
  await AsyncStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function renderToday(overrides: Partial<TodayResponse>) {
  jest.spyOn(ml, 'getToday').mockResolvedValue({ ...todayFixture, ...overrides });
  const { wrapper } = createWrapper();
  await render(<TodayScreen />, { wrapper });
  await screen.findByText('Target');
}

/** Every string rendered on screen, so no raw float or minus sign can hide in a nested Text. */
function allText(): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (typeof node === 'string') {
      out.push(node);
    } else if (Array.isArray(node)) {
      node.forEach(walk);
    } else if (node && typeof node === 'object' && 'children' in node) {
      walk((node as { children: unknown }).children);
    }
  };
  walk(screen.toJSON());
  return out.join('\n');
}

describe('Today tab', () => {
  it('rounds and groups kcal and trims grams', async () => {
    await renderToday({
      targets: { ...todayFixture.targets, kcal: 2448 },
      consumed: { ...todayFixture.consumed, kcal: 2092.5 },
      remaining: { ...todayFixture.remaining, kcal: 260.86000000000001, protein_g: 12.34 },
    });
    expect(screen.getByText('Calories left')).toBeTruthy();
    expect(screen.getByText('261 kcal')).toBeTruthy();
    expect(screen.getByText('2,448 kcal')).toBeTruthy();
    expect(screen.getByText('2,093 kcal')).toBeTruthy();
    expect(screen.getByText('Protein left')).toBeTruthy();
    expect(screen.getByText('12.3 g')).toBeTruthy();
    expect(allText()).not.toMatch(/\d\.\d{2,}/);
  });

  it('shows calories and protein over target as positive amounts', async () => {
    await renderToday({
      targets: { ...todayFixture.targets, kcal: 2400 },
      consumed: { ...todayFixture.consumed, kcal: 2756.4 },
      remaining: { ...todayFixture.remaining, kcal: -356.4, protein_g: -45.40000000000006 },
    });
    expect(screen.getByText('Over by')).toBeTruthy();
    expect(screen.queryByText('Calories left')).toBeNull();
    expect(screen.getByText('356 kcal')).toBeTruthy();
    expect(screen.getByText('Protein over')).toBeTruthy();
    expect(screen.getByText('45.4 g')).toBeTruthy();
    expect(screen.getByText("You've hit your targets for today.")).toBeTruthy();

    const text = allText();
    expect(text).toContain('Protein over');
    expect(text).not.toMatch(/-\s?\d/);
    expect(text).not.toMatch(/\d\.\d{2,}/);
  });

  it('keeps the calories number on one line', async () => {
    await renderToday({ remaining: { ...todayFixture.remaining, kcal: 260.86000000000001 } });
    const value = screen.getByText('261 kcal');
    expect(value.props.numberOfLines).toBe(1);
    expect(value.props.adjustsFontSizeToFit).toBe(true);
  });
});
