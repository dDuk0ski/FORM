import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { WaterTile } from '@/components/today';
import { createWrapper } from '@/test-utils/providers';

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('adds 250 ml per tap and keeps the day on the device', async () => {
  const { wrapper } = createWrapper();
  await render(<WaterTile />, { wrapper });
  expect(await screen.findByLabelText('Water, 0.0 of 2.5 litres')).toBeOnTheScreen();

  const add = screen.getByRole('button', { name: 'Add 250 millilitres of water' });
  await fireEvent.press(add);
  await fireEvent.press(add);
  expect(await screen.findByLabelText('Water, 0.5 of 2.5 litres')).toBeOnTheScreen();
  expect(await AsyncStorage.getItem('form.water.v1')).toContain(':500');
});
