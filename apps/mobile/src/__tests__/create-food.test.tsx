import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { foodService } from '@/api/foods';
import CreateFoodModal from '@/app/(modals)/create-food';
import { isTextRecognitionAvailable } from '@/lib/textRecognition';
import { createWrapper } from '@/test-utils/providers';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), dismissTo: jest.fn() },
  useLocalSearchParams: jest.fn(),
}));

// The camera and Vision are native. The fake scanner "reads" whatever text the test sets, as
// soon as it is opened.
const mockLabel: { text: string | null } = { text: null };
jest.mock('@/components/food/LabelScanner', () => ({
  LabelScanner: ({ visible, onRead }: { visible: boolean; onRead: (t: string | null) => void }) => {
    const React = jest.requireActual<typeof import('react')>('react');
    React.useEffect(() => {
      if (visible) onRead(mockLabel.text);
    }, [visible, onRead]);
    return null;
  },
}));
jest.mock('@/lib/textRecognition', () => ({
  isTextRecognitionAvailable: jest.fn(() => false),
  recognizeText: jest.fn(),
}));

const params = useLocalSearchParams as jest.Mock;
const canScan = isTextRecognitionAvailable as jest.Mock;

async function setup(p: Record<string, string> = {}) {
  params.mockReturnValue(p);
  const { wrapper } = createWrapper();
  await render(<CreateFoodModal />, { wrapper });
}

const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  canScan.mockReturnValue(false);
  mockLabel.text = null;
});

describe('Create a food', () => {
  it('pre-fills the name and shows calories and macros first, the rest collapsed', async () => {
    await setup({ name: 'Zesty bar' });
    expect(screen.getByLabelText('Name').props.value).toBe('Zesty bar');
    expect(screen.getByLabelText('Calories per serving, kcal')).toBeOnTheScreen();
    expect(screen.getByLabelText('Fat per serving, g')).toBeOnTheScreen();
    expect(screen.queryByLabelText('Sodium per serving, mg')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /More nutrients/ }));
    expect(screen.getByLabelText('Sodium per serving, mg')).toBeOnTheScreen();
  });

  it('saves per 100 g with blanks unknown, then opens food detail to log it', async () => {
    const create = jest.spyOn(foodService, 'createFood');
    await setup({ name: 'Zesty bar', meal: 'snack' });
    await type('Serving size', '40');
    await type('Measure (optional)', '1 bar');
    await type('Calories per serving, kcal', '180');
    await type('Protein per serving, g', '20');
    await fireEvent.press(screen.getByRole('button', { name: 'Save and log' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    const saved = create.mock.calls[0]![0];
    expect(saved).toMatchObject({
      name: 'Zesty bar',
      serving_g: 40,
      serving_label: '1 bar (40 g)',
      data_tier: 'manual',
      barcode: null,
    });
    expect(saved.nutrients_per_100g).toMatchObject({
      energy_kcal: 450,
      protein: 50,
      fat: null,
      sodium: null,
    });
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/food-detail',
      params: { id: saved.id, meal: 'snack' },
    });
    expect((await foodService.searchFoods('zesty')).map((f) => f.id)).toEqual([saved.id]);
  });

  it('keeps a scanned barcode on the food', async () => {
    const create = jest.spyOn(foodService, 'createFood');
    await setup({ barcode: '012345678905' });
    expect(screen.getByText('Barcode 012345678905')).toBeOnTheScreen();
    await type('Name', 'Crackers');
    await type('Serving size', '30');
    await type('Calories per serving, kcal', '120');
    await fireEvent.press(screen.getByRole('button', { name: 'Save and log' }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0]![0].barcode).toBe('0012345678905');
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/food-detail',
        params: { id: create.mock.calls[0]![0].id, source: 'barcode' },
      }),
    );
  });

  it('goes back to the pantry sheet with the food linked', async () => {
    await setup({ name: 'Kimchi', then: 'pantry', pantryId: 'p1' });
    await type('Serving size', '100');
    await type('Calories per serving, kcal', '15');
    await fireEvent.press(screen.getByRole('button', { name: 'Save and add to pantry' }));
    await waitFor(() =>
      expect(router.dismissTo).toHaveBeenCalledWith({
        pathname: '/pantry-item',
        params: { id: 'p1', scannedFoodId: expect.any(String) },
      }),
    );
  });

  it('shows what is wrong and saves nothing', async () => {
    const create = jest.spyOn(foodService, 'createFood');
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Save and log' }));
    expect(screen.getByText('Give the food a name.')).toBeOnTheScreen();
    expect(screen.getByText('Enter the serving size in grams.')).toBeOnTheScreen();
    expect(screen.getByText(/Enter at least one value/)).toBeOnTheScreen();
    expect(create).not.toHaveBeenCalled();
  });

  it('explains label scanning is not in this build instead of showing the button', async () => {
    await setup();
    expect(screen.queryByRole('button', { name: 'Scan label' })).toBeNull();
    expect(screen.getByText(/Label scanning needs the latest app build/)).toBeOnTheScreen();
  });

  it('fills the form from a scanned label, marks it as a label food, leaves unread values blank', async () => {
    canScan.mockReturnValue(true);
    mockLabel.text =
      'Serving size 2/3 cup (55g)\nCalories 230\nTotal Fat 8g 10%\nSodium 160mg 7%\nVitamin C 2%';
    const create = jest.spyOn(foodService, 'createFood');
    await setup({ name: 'Granola' });
    await fireEvent.press(screen.getByRole('button', { name: 'Scan label' }));

    expect(await screen.findByText(/Read 3 values from the label/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Serving size').props.value).toBe('55');
    expect(screen.getByLabelText('Calories per serving, kcal').props.value).toBe('230');
    expect(screen.getByLabelText('Protein per serving, g').props.value).toBe('');
    // Sodium was read, so "More nutrients" opens to show it.
    expect(screen.getByLabelText('Sodium per serving, mg').props.value).toBe('160');
    expect(screen.getByLabelText('Vitamin C per serving, mg').props.value).toBe('');

    // The person can correct a value before saving.
    await type('Calories per serving, kcal', '220');
    await fireEvent.press(screen.getByRole('button', { name: 'Save and log' }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    const saved = create.mock.calls[0]![0];
    expect(saved.data_tier).toBe('label');
    expect(saved.nutrients_per_100g.energy_kcal).toBe(400);
    expect(saved.nutrients_per_100g.vitamin_c).toBeNull();
  });

  it('says so when the photo has no label on it', async () => {
    canScan.mockReturnValue(true);
    mockLabel.text = null;
    await setup();
    await fireEvent.press(screen.getByRole('button', { name: 'Scan label' }));
    expect(await screen.findByText(/Couldn’t read a nutrition label/)).toBeOnTheScreen();
  });
});
