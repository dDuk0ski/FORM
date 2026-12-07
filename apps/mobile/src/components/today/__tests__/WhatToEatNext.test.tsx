import { render, screen } from '@testing-library/react-native';

import { WhatToEatNext } from '@/components/today';
import { createWrapper } from '@/test-utils/providers';

// Ported from PR 47: past a target is nothing left, never a minus number or a raw decimal.
it('clamps negative or fractional remaining values', async () => {
  const { wrapper } = createWrapper();
  await render(
    <WhatToEatNext
      picks={[]}
      remaining={{ kcal: 356.2, protein_g: -45.40000000000006, carb_g: 0, fat_g: 0 }}
    />,
    { wrapper },
  );
  expect(screen.getByText(/356 kcal and 0 g protein left today/)).toBeTruthy();
  expect(screen.queryByText(/-45/)).toBeNull();
});
