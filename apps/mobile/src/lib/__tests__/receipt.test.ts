import type { ReceiptLine } from '@/lib/assistant';
import {
  abbreviationScore,
  alignWithReceipt,
  buildReceiptItems,
  categorize,
  cleanReceiptName,
  readReceiptCandidates,
  readReceiptHeader,
  receiptSummary,
  SAMPLE_RECEIPT_TEXT,
  toPantryInput,
} from '@/lib/receipt';
import type { Food } from '@/types/food';

const line = (
  name: string,
  quantity = 1,
  unit = 'each',
  grams: number | null = null,
): ReceiptLine => ({
  name,
  quantity,
  unit,
  grams_estimate: grams,
});

describe('readReceiptHeader', () => {
  it('reads store, date and total, ignoring the subtotal', () => {
    expect(readReceiptHeader(SAMPLE_RECEIPT_TEXT)).toEqual({
      store: 'Wholefoods Market',
      date: '2026-10-31',
      total: 45.93,
    });
  });

  it('leaves out what it cannot read', () => {
    expect(readReceiptHeader('BANANAS 1.74')).toEqual({ store: null, date: null, total: null });
  });
});

describe('readReceiptCandidates', () => {
  it('keeps priced lines and drops totals, tax, payment and fees', () => {
    const raws = readReceiptCandidates(SAMPLE_RECEIPT_TEXT).map((c) => c.raw);
    expect(raws).toEqual([
      'BANANAS 6',
      'APPLES HONEYCRISP 4',
      'CARROTS 2LB',
      'GRK YGRT PLN 32OZ 2',
      'BNLS SKNLS CHKN BRST 2.1 LB',
      'BABY SPINACH 5OZ',
      'PAPER TOWELS 6PK',
    ]);
  });

  it('reads printed counts and prices', () => {
    const [bananas] = readReceiptCandidates('BANANAS 6 1.74');
    expect(bananas).toEqual({ raw: 'BANANAS 6', price: 1.74, count: 6, gramsEach: null });
    expect(readReceiptCandidates('LIMES 3 @ 0.50 1.50')[0]?.count).toBe(3);
  });
});

describe('abbreviationScore', () => {
  it('matches receipt abbreviations to plain names', () => {
    expect(abbreviationScore('Greek yogurt', 'GRK YGRT PLN 32OZ')).toBeGreaterThanOrEqual(0.5);
    expect(abbreviationScore('Chicken breast', 'BNLS SKNLS CHKN BRST')).toBe(0.5);
    expect(abbreviationScore('Bananas', 'BANANAS 6')).toBe(1);
  });

  it('does not match unrelated names', () => {
    expect(abbreviationScore('Salmon', 'BANANAS 6')).toBe(0);
    expect(abbreviationScore('Pizza', 'GRK YGRT PLN')).toBe(0);
  });
});

describe('alignWithReceipt', () => {
  const candidates = readReceiptCandidates(SAMPLE_RECEIPT_TEXT);

  it('drops model items that are not on the receipt', () => {
    const pairs = alignWithReceipt(
      [line('Bananas', 6), line('Salmon fillet'), line('Greek yogurt', 2)],
      candidates,
    );
    expect(pairs.map((p) => [p.line.name, p.candidate.raw])).toEqual([
      ['Bananas', 'BANANAS 6'],
      ['Greek yogurt', 'GRK YGRT PLN 32OZ 2'],
    ]);
  });

  it('uses each receipt line once', () => {
    const pairs = alignWithReceipt([line('Bananas'), line('Bananas')], candidates);
    expect(pairs).toHaveLength(1);
  });
});

// What the real on-device model returned for SAMPLE_RECEIPT_TEXT on macOS 26 (Eval). Names are
// right; quantities are not (2.1 lb of chicken came back as 12 lb, 2 x 32 oz yogurt as 2 oz).
const REAL_MODEL: ReceiptLine[] = [
  {
    receipt_line: 'BANANAS 6 1.74',
    name: 'Bananas',
    quantity: 6,
    unit: 'each',
    grams_estimate: 101,
  },
  {
    receipt_line: 'APPLES HONEYCRISP 4 5.12',
    name: 'Honeycrisp Apples',
    quantity: 4,
    unit: 'each',
    grams_estimate: 121,
  },
  {
    receipt_line: 'CARROTS 2LB 3.47',
    name: 'Carrots',
    quantity: 2,
    unit: 'lb',
    grams_estimate: 907,
  },
  {
    receipt_line: 'GRK YGRT PLN 32OZ 2 8.34',
    name: 'Greek Yogurt',
    quantity: 2,
    unit: 'oz',
    grams_estimate: 57,
  },
  {
    receipt_line: 'BNLS SKNLS CHKN BRST 2.1 LB 12.58',
    name: 'Chicken Breast',
    quantity: 12,
    unit: 'lb',
    grams_estimate: 5443,
  },
  {
    receipt_line: 'BABY SPINACH 5OZ 3.99',
    name: 'Baby Spinach',
    quantity: 5,
    unit: 'oz',
    grams_estimate: 142,
  },
];

describe('buildReceiptItems', () => {
  it('takes names from the model but counts and weights from the receipt', () => {
    const { items } = buildReceiptItems(SAMPLE_RECEIPT_TEXT, REAL_MODEL);
    expect(items.map((i) => [i.name, i.count, i.gramsEach])).toEqual([
      ['Bananas', 6, null],
      ['Honeycrisp Apples', 4, null],
      ['Carrots', 1, 907],
      ['Greek Yogurt', 2, 907],
      ['Chicken Breast', 1, 953],
      ['Baby Spinach', 1, 142],
    ]);
  });

  it('drops a model item whose copied line is not on the receipt', () => {
    const invented = {
      receipt_line: 'SALMON FILLET 9.99',
      name: 'Salmon',
      quantity: 1,
      unit: 'each',
      grams_estimate: null,
    };
    const { items } = buildReceiptItems(SAMPLE_RECEIPT_TEXT, [...REAL_MODEL, invented]);
    expect(items.map((i) => i.name)).not.toContain('Salmon');
  });

  it('uses the model names, in receipt order, with counts and weights', () => {
    const model = [
      line('Greek yogurt', 2, 'each', 1814),
      line('Bananas', 6),
      line('Chicken breast', 2.1, 'lb', 953),
    ];
    const { items, linesRead } = buildReceiptItems(SAMPLE_RECEIPT_TEXT, model);
    expect(linesRead).toBe(7);
    expect(items.map((i) => [i.name, i.count, i.gramsEach, i.category])).toEqual([
      ['Bananas', 6, null, 'produce'],
      ['Greek yogurt', 2, 907, 'dairy'],
      ['Chicken breast', 1, 953, 'protein'],
    ]);
    // An all-caps name is tidied.
    expect(buildReceiptItems('CARROTS 2LB 3.47', [line('CARROTS')]).items[0]?.name).toBe('Carrots');
    expect(items.every((i) => i.checked)).toBe(true);
  });

  it('falls back to cleaned receipt lines without the model, skipping non-food', () => {
    const { items } = buildReceiptItems(SAMPLE_RECEIPT_TEXT, null);
    expect(items.map((i) => i.name)).toEqual([
      'Bananas',
      'Apples Honeycrisp',
      'Carrots',
      'Greek Yogurt Plain',
      'Boneless Skinless Chicken Breast',
      'Baby Spinach',
    ]);
  });
});

describe('cleanReceiptName and categorize', () => {
  it('strips weights and counts', () => {
    expect(cleanReceiptName('BABY SPINACH 5OZ')).toBe('Baby Spinach');
    expect(cleanReceiptName('CARROTS 2LB')).toBe('Carrots');
  });

  it('expands common receipt abbreviations', () => {
    expect(cleanReceiptName('GRK YGRT PLN 32OZ')).toBe('Greek Yogurt Plain');
    expect(cleanReceiptName('BNLS SKNLS CHKN BRST 2.1 LB')).toBe(
      'Boneless Skinless Chicken Breast',
    );
    expect(categorize(cleanReceiptName('BNLS SKNLS CHKN BRST'))).toEqual({
      category: 'protein',
      shelfDays: 2,
    });
  });

  it('gives perishables a shelf life and everything else none', () => {
    expect(categorize('Chicken breast')).toEqual({ category: 'protein', shelfDays: 2 });
    expect(categorize('Baby spinach')).toEqual({ category: 'produce', shelfDays: 5 });
    expect(categorize('Rice')).toEqual({ category: 'other', shelfDays: null });
  });
});

describe('toPantryInput', () => {
  const banana: Food = {
    id: 'f-banana',
    name: 'Bananas, raw',
    brand: null,
    macros_per_100g: {
      kcal: 89,
      protein_g: 1.1,
      carb_g: 22.8,
      fat_g: 0.3,
    } as Food['macros_per_100g'],
    servings: [{ id: 's1', label: '1 medium', grams: 118 }],
  };
  const { items } = buildReceiptItems(SAMPLE_RECEIPT_TEXT, [
    line('Bananas', 6),
    line('Chicken breast', 2.1, 'lb', 953),
  ]);

  it('stores counted items as pieces with grams from the matched serving', () => {
    expect(toPantryInput({ ...items[0]!, food: banana }, '2026-10-31')).toEqual({
      name: 'Bananas',
      quantity: 6,
      unit: 'pcs',
      expiration_date: '2026-11-05',
      category: 'produce',
      grams: 708,
      food_id: 'f-banana',
    });
  });

  it('stores weighed items in grams', () => {
    expect(toPantryInput(items[1]!, '2026-10-31')).toMatchObject({
      quantity: 953,
      unit: 'g',
      grams: 953,
      expiration_date: '2026-11-02',
    });
  });

  it('leaves grams null when nothing gives a weight', () => {
    expect(toPantryInput(items[0]!, '2026-10-31')).toMatchObject({
      quantity: 6,
      unit: 'pcs',
      grams: null,
      food_id: null,
    });
  });
});

describe('receiptSummary', () => {
  it('matches the frame', () => {
    expect(receiptSummary({ store: 'X', date: '2026-10-31', total: 51.88 }, 8)).toBe(
      'Oct 31 · $51.88 · 8 lines read',
    );
    expect(receiptSummary({ store: null, date: null, total: null }, 1)).toBe('1 line read');
  });
});
