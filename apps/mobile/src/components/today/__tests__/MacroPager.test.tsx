import { render, screen } from '@testing-library/react-native';

import { MacroPager } from '@/components/today/MacroPager';

const targets = { kcal: 2500, protein_g: 150, carb_g: 280, fat_g: 80 };
const at = (protein_g: number) => ({ kcal: 1800, protein_g, carb_g: 200, fat_g: 60 });
const left = (protein_g: number) => ({
  kcal: 700,
  protein_g: 150 - protein_g,
  carb_g: 80,
  fat_g: 20,
});

it('celebrates only when a log takes protein past the target', async () => {
  const view = await render(
    <MacroPager
      targets={targets}
      consumed={at(140)}
      remaining={left(140)}
      nutrients={[]}
      flags={[]}
    />,
  );
  expect(screen.queryByText('Protein target hit')).toBeNull();

  await view.rerender(
    <MacroPager
      targets={targets}
      consumed={at(155)}
      remaining={left(155)}
      nutrients={[]}
      flags={[]}
    />,
  );
  expect(await screen.findByText('Protein target hit')).toBeOnTheScreen();
});

it('does not celebrate a target that was already hit on load', async () => {
  await render(
    <MacroPager
      targets={targets}
      consumed={at(160)}
      remaining={left(160)}
      nutrients={[]}
      flags={[]}
    />,
  );
  expect(screen.queryByText('Protein target hit')).toBeNull();
});
