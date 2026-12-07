import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Alert, type AlertButton } from 'react-native';

import { auth } from '@/api/auth';
import { onboarding } from '@/api/onboarding';
import { trainingPreferences } from '@/api/trainingPreferences';
import { mockWorkouts } from '@/api/workouts.mock';

// signed in, onboarded, fitness setup done, so the Train tab shows
beforeEach(() => {
    jest.spyOn(auth, 'getSession').mockResolvedValue({ user: { id: 'u1', email: 'test@example.com' } });
    jest.spyOn(onboarding, 'isComplete').mockResolvedValue(true);
    jest.spyOn(trainingPreferences, 'get').mockResolvedValue({
        goal: 'hypertrophy',
        experience: 'intermediate',
        split: 'push_pull_legs',
        days_per_week: 4,
        session_minutes: 60,
        equipment: ['barbell', 'dumbbell', 'cable', 'leverage_machine', 'sled_machine', 'body_weight'],
        excluded_muscles: [],
    });
});

afterEach(() => {
    jest.restoreAllMocks();
});

// presses the alert button with this label as soon as an alert shows
function answerAlerts(label: string) {
    return jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons?: AlertButton[]) => {
        buttons?.find((b) => b.text === label)?.onPress?.();
    });
}

it('builds a routine from a template, tweaks it, saves it and starts it into the logger', async () => {
    await renderRouter('src/app', { initialUrl: '/train' });

    expect(await screen.findByRole('header', { name: 'My routines' })).toBeOnTheScreen();
    await fireEvent.press(await screen.findByRole('button', { name: /^New routine from Push/ }));

    // the template fills the builder
    expect(await screen.findByRole('header', { name: 'New routine' })).toBeOnTheScreen();
    expect(await screen.findByDisplayValue('Push')).toBeOnTheScreen();
    expect(screen.getByText('Barbell bench press')).toBeOnTheScreen();
    expect(screen.getByText('4 × 6–10 · 2:30 rest')).toBeOnTheScreen();

    // one set less on the bench, schedule it on Monday, move the press to the top, drop the pushdown
    await fireEvent.press(screen.getAllByRole('button', { name: 'Less sets' })[0]!);
    expect(screen.getByText('3 × 6–10 · 2:30 rest')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Mon' }));
    expect(screen.getByText('Mon')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Move Barbell seated overhead press up' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Cable pushdown' }));
    expect(screen.queryByText('Cable pushdown')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Save routine' }));

    // back on Train with the routine listed
    expect(await screen.findByRole('button', { name: /^Push, Mon · 4 exercises/ })).toBeOnTheScreen();

    // today's mock workout already has exercises, so starting asks before adding to it
    const alert = answerAlerts('Add');
    await fireEvent.press(screen.getByRole('button', { name: 'Start Push' }));
    expect(alert).toHaveBeenCalledWith('Add Push to today’s workout?', expect.any(String), expect.any(Array));

    // the logger opens on the routine's first exercise
    expect(await screen.findByRole('header', { name: 'Barbell seated overhead press' })).toBeOnTheScreen();

    const today = (await mockWorkouts.listRecent()).find((w) => w.duration_minutes === null)!;
    const workout = await mockWorkouts.get(today.id);
    const added = workout!.exercises.slice(-4);
    expect(added.map((e) => e.exercise_name)).toEqual([
        'barbell seated overhead press',
        'barbell bench press',
        'dumbbell incline bench press',
        'dumbbell lateral raise',
    ]);
    expect(added[1]).toMatchObject({ prescribed_sets: 3, prescribed_reps_min: 6, prescribed_reps_max: 10, rest_seconds: 150 });
});

it('asks before throwing away an unsaved routine', async () => {
    await renderRouter('src/app', { initialUrl: '/train' });
    await fireEvent.press(await screen.findByRole('button', { name: 'New routine' }));

    const name = await screen.findByLabelText('Routine name');
    await fireEvent.changeText(name, 'Arms');

    // saving with no exercises says what's missing instead
    await fireEvent.press(screen.getByRole('button', { name: 'Save routine' }));
    expect(screen.getByText('Add at least one exercise')).toBeOnTheScreen();

    const alert = answerAlerts('Keep editing');
    await act(async () => {
        await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    });
    expect(alert).toHaveBeenCalledWith('Discard this routine?', undefined, expect.any(Array));
    expect(screen.getByDisplayValue('Arms')).toBeOnTheScreen();
});
