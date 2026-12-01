import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { foodService } from '@/api/foods';
import { pantry } from '@/api/pantry';
import { parseReceipt, recognizeText } from '@/lib/assistant';
import { todayLocal } from '@/lib/dates';
import {
  buildReceiptItems,
  readReceiptHeader,
  toPantryInput,
  type ReceiptHeader,
  type ReceiptItem,
} from '@/lib/receipt';

export type ReceiptScanState =
  | { phase: 'idle' }
  | { phase: 'reading' }
  | {
      phase: 'review';
      header: ReceiptHeader;
      linesRead: number;
      items: ReceiptItem[];
      usedModel: boolean;
    }
  | { phase: 'error'; message: string };

/** Best catalog match for a receipt name: the first search hit, or null. Never throws. */
async function matchFood(name: string) {
  try {
    const results = await foodService.searchFoods(name);
    return results[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Receipt scan: OCR text in (from a photo or the sample), review rows out, then the checked
 * rows go into the pantry. Reading runs on the phone: Vision OCR, then the on-device model
 * for names when the phone has it (code-only cleanup when it does not).
 */
export function useReceiptScan() {
  const [state, setState] = useState<ReceiptScanState>({ phase: 'idle' });
  const queryClient = useQueryClient();

  const readText = useCallback(async (ocr: string) => {
    setState({ phase: 'reading' });
    const header = readReceiptHeader(ocr);
    const model = await parseReceipt(ocr);
    const { items, linesRead } = buildReceiptItems(ocr, model);
    if (!items.length) {
      setState({
        phase: 'error',
        message:
          'No food items were found on that receipt. Try again with the whole receipt in view.',
      });
      return;
    }
    const foods = await Promise.all(items.map((item) => matchFood(item.name)));
    setState({
      phase: 'review',
      header,
      linesRead,
      usedModel: model !== null,
      items: items.map((item, index) => ({ ...item, food: foods[index] ?? null })),
    });
  }, []);

  const readPhoto = useCallback(
    async (uri: string) => {
      setState({ phase: 'reading' });
      const ocr = await recognizeText(uri);
      if (!ocr) {
        setState({
          phase: 'error',
          message: 'No text could be read from that photo. Hold the receipt flat in good light.',
        });
        return;
      }
      await readText(ocr);
    },
    [readText],
  );

  const update = useCallback(
    (key: string, patch: Partial<Pick<ReceiptItem, 'checked' | 'count'>>) => {
      setState((current) =>
        current.phase === 'review'
          ? {
              ...current,
              items: current.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
            }
          : current,
      );
    },
    [],
  );

  const reset = useCallback(() => setState({ phase: 'idle' }), []);

  const save = useMutation({
    mutationFn: async (items: ReceiptItem[]) => {
      const boughtOn =
        state.phase === 'review' && state.header.date ? state.header.date : todayLocal();
      // One at a time, so a failure part way leaves a clear count of what was added.
      let added = 0;
      for (const item of items) {
        await pantry.add(toPantryInput(item, boughtOn));
        added += 1;
      }
      return added;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['pantry'] }),
  });

  return { state, readText, readPhoto, update, reset, save };
}
