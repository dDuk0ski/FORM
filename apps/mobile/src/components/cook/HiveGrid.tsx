import { useState } from 'react';
import { View } from 'react-native';

import { todayLocal } from '@/lib/dates';
import { hexHeight } from '@/lib/hex';
import { type ColorTokens, useTheme } from '@/theme';
import type { IsoDate } from '@/types/api';
import type { CookPantryItem } from '@/types/cook';

import { HexCell } from './HexCell';

type HiveGridProps = {
  items: CookPantryItem[];
  onAdd: () => void;
  onRemove: (item: CookPantryItem) => void;
};

const GAP = 6;
const USE_SOON_DAYS = 2;
const MAX_PER_ROW = 5;
const MAX_SIZE = 84;

function daysUntil(date: IsoDate, today: IsoDate): number {
  const toDay = (d: IsoDate) => {
    const [y, m, day] = d.split('-').map(Number) as [number, number, number];
    return Date.UTC(y, m - 1, day) / 86_400_000;
  };
  return toDay(date) - toDay(today);
}

function cellColor(item: CookPantryItem, days: number | null, colors: ColorTokens): string {
  if (days !== null && days <= USE_SOON_DAYS) return colors.foodTabBlush;
  if (item.category === 'grains' || item.category === 'legumes') return colors.foodTabKhaki;
  return colors.mealLunch;
}

function rowSize(row: number): number {
  if (row < 3) return row + 3;
  return row % 2 === 1 ? 4 : 5;
}

type Cell = CookPantryItem | 'add' | 'spacer';

export function HiveGrid({ items, onAdd, onRemove }: HiveGridProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  // Five hexagons have to fit across the widest row.
  const size = Math.min(MAX_SIZE, Math.floor((width - GAP * (MAX_PER_ROW - 1)) / MAX_PER_ROW));
  const height = hexHeight(size);
  const today = todayLocal();

  const cells: Cell[] = [...items, 'add'];
  const rows: Cell[][] = [];
  let next = 0;
  while (next < cells.length) {
    const row: Cell[] = cells.slice(next, next + rowSize(rows.length));
    next += row.length;
    const above = rows[rows.length - 1];
    if (above && (above.length - row.length) % 2 === 0) row.push('spacer');
    rows.push(row);
  }

  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{ width: '100%', alignItems: 'center' }}
    >
      {size > 0 &&
        rows.map((row, r) => (
          <View
            key={r}
            style={{
              flexDirection: 'row',
              gap: GAP,
              marginTop: r === 0 ? 0 : -height / 4 + GAP,
            }}
          >
            {row.map((cell, c) => {
              if (cell === 'add') {
                return (
                  <HexCell key="add" size={size} accessibilityLabel="Add to hive" onPress={onAdd} />
                );
              }
              if (cell === 'spacer') return <View key={`spacer-${c}`} style={{ width: size }} />;
              const days = cell.expiration_date ? daysUntil(cell.expiration_date, today) : null;
              const soon = days !== null && days <= USE_SOON_DAYS;
              const badge = soon ? `${Math.max(0, days)}d` : undefined;
              return (
                <HexCell
                  key={cell.id}
                  size={size}
                  color={cellColor(cell, days, colors)}
                  label={cell.name}
                  badge={badge}
                  accessibilityLabel={badge ? `${cell.name}, ${badge} left` : cell.name}
                  accessibilityHint="Long press to remove from the hive"
                  onLongPress={() => onRemove(cell)}
                />
              );
            })}
          </View>
        ))}
    </View>
  );
}
