import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedStyle, interpolate, type SharedValue } from 'react-native-reanimated';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { NUMBER_PAD_DONE } from '@/components/NumberPadDone';
import { useNextSet } from '@/hooks/useNextSet';
import { useLogSet, usePreviousSets, useRemoveExercise, useRemoveSet } from '@/hooks/useWorkouts';
import { haptics } from '@/lib/haptics';
import { enterFade, exitFade, layoutMotion } from '@/lib/motion';
import {
  DEFAULT_REST_SECONDS,
  initialDrafts,
  newDraft,
  nextSetIndex,
  placeholderFor,
  previousLabel,
  toNewSet,
  valuesToLog,
  type Draft,
  type SetValues,
} from '@/lib/setTable';
import {
  displayName,
  formatLb,
  inputMode,
  kgToLb,
  muscleLabel,
  type InputMode,
} from '@/lib/training';
import { useTheme, withAlpha } from '@/theme';
import type { WorkoutDetail, WorkoutSet } from '@/types/workout';

type LoggedExercise = WorkoutDetail['exercises'][number];

// column widths, shared by the header and every row so they line up
const COL_SET = 34;
const COL_CHECK = 40;

function DeleteAction({ drag, onDelete }: { drag: SharedValue<number>; onDelete: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(drag.value, [-80, -20], [1, 0], 'clamp'),
  }));
  return (
    <Animated.View style={[{ width: 88, justifyContent: 'center' }, style]}>
      <Pressable
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel="Delete set"
        style={{
          flex: 1,
          marginLeft: spacing.sm,
          borderRadius: 10,
          backgroundColor: colors.danger,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={[typography.subhead, { color: colors.onPrimary }]}>Delete</Text>
      </Pressable>
    </Animated.View>
  );
}

/** Swipe left to reveal Delete, like Strong. */
function SwipeRow({ onDelete, children }: { onDelete: () => void; children: React.ReactNode }) {
  return (
    <ReanimatedSwipeable
      friction={1.6}
      rightThreshold={40}
      overshootRight={false}
      renderRightActions={(_progress, drag, methods) => (
        <DeleteAction
          drag={drag}
          onDelete={() => {
            methods.close();
            onDelete();
          }}
        />
      )}
    >
      {children}
    </ReanimatedSwipeable>
  );
}

function CheckBox({
  checked,
  disabled,
  onPress,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: 32,
        height: 28,
        borderRadius: 8,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: checked ? colors.progressGood : colors.surfaceMuted,
        opacity: pressed || disabled ? 0.7 : 1,
      })}
    >
      <SymbolView
        name="checkmark"
        size={14}
        weight="bold"
        tintColor={checked ? colors.onPrimary : colors.textMuted}
      />
    </Pressable>
  );
}

function NumberCell({
  value,
  placeholder,
  onChange,
  label,
  decimal,
  width,
}: {
  value: string;
  placeholder: string;
  onChange: (text: string) => void;
  label: string;
  decimal?: boolean;
  width: number;
}) {
  const { colors, typography } = useTheme();
  return (
    <View style={{ width, height: 30 }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        inputAccessoryViewID={NUMBER_PAD_DONE}
        selectTextOnFocus
        accessibilityLabel={label}
        style={[
          typography.subhead,
          {
            // absolute, so the input's own minimum width can't widen its column
            position: 'absolute',
            left: 4,
            right: 4,
            height: 30,
            paddingVertical: 0,
            borderRadius: 8,
            textAlign: 'center',
            color: colors.text,
            backgroundColor: colors.surfaceMuted,
            fontVariant: ['tabular-nums'],
          },
        ]}
      />
    </View>
  );
}

function Cell({
  children,
  muted,
  width,
}: {
  children: React.ReactNode;
  muted?: boolean;
  width?: number;
}) {
  const { colors, typography } = useTheme();
  return (
    <Text
      numberOfLines={1}
      style={[
        typography.subhead,
        {
          ...(width ? { width } : { flexGrow: 1, flexShrink: 1, flexBasis: 0 }),
          textAlign: 'center',
          color: muted ? colors.textMuted : colors.text,
          fontVariant: ['tabular-nums'],
        },
      ]}
    >
      {children}
    </Text>
  );
}

/**
 * One exercise on the workout screen, Strong style: a table of sets with last session's numbers
 * beside each, grey suggestions in the empty rows, and a check to log each one. Checking a set
 * starts the rest timer.
 */
export function ExerciseCard({
  exercise,
  workoutId,
  onRest,
  onLayout,
  finished = false,
}: {
  exercise: LoggedExercise;
  workoutId: string;
  /** A finished workout opens without empty rows; sets can still be added. */
  finished?: boolean;
  onRest: (seconds: number) => void;
  onLayout?: (y: number) => void;
}) {
  const { colors, spacing, radii, typography } = useTheme();
  const mode: InputMode = inputMode(exercise);
  const logSet = useLogSet();
  const removeSet = useRemoveSet();
  const removeExercise = useRemoveExercise();
  const previous = usePreviousSets(exercise.exercise_id, workoutId);
  const suggestion = useNextSet(
    mode === 'done' ? undefined : exercise.exercise_id,
    exercise.sets.length + 1,
  );
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    mode === 'done' || finished
      ? []
      : initialDrafts(exercise.prescribed_sets, exercise.sets.length),
  );
  const [invalid, setInvalid] = useState<string | null>(null);
  // three equal columns between the set number and the check, measured so every row lines up
  const [tableWidth, setTableWidth] = useState(0);
  const col = Math.max(0, (tableWidth - COL_SET - COL_CHECK) / 3);

  const prev = previous.data ?? [];
  const suggested =
    suggestion.data && !suggestion.data.stub ? suggestion.data.suggested : undefined;
  const lastToday = exercise.sets.at(-1);
  const rest = exercise.rest_seconds ?? DEFAULT_REST_SECONDS;
  const busy = logSet.isPending || removeSet.isPending;

  const placeholderAt = (position: number): SetValues | null =>
    placeholderFor({
      previous: prev[position],
      lastToday,
      suggested,
      prescribedRepsMax: exercise.prescribed_reps_max,
      mode,
    });

  const updateDraft = (key: string, patch: Partial<Draft>) =>
    setDrafts((all) => all.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const check = (draft: Draft, position: number) => {
    const values = valuesToLog(draft, placeholderAt(position), mode);
    if (!values) {
      setInvalid(draft.key);
      haptics.select();
      return;
    }
    setInvalid(null);
    logSet.mutate(
      { workoutExerciseId: exercise.id, set: toNewSet(values, nextSetIndex(exercise.sets)) },
      {
        onSuccess: () => {
          haptics.success();
          setDrafts((all) => all.filter((d) => d.key !== draft.key));
          onRest(rest);
        },
      },
    );
  };

  // unticking a logged set puts it back as an editable row with its numbers
  const uncheck = (set: WorkoutSet) =>
    removeSet.mutate(set.id, {
      onSuccess: () =>
        setDrafts((all) => [
          newDraft({ weight: formatLb(kgToLb(set.weight_kg)), reps: String(set.reps) }),
          ...all,
        ]),
    });

  const menu = () =>
    Alert.alert(displayName(exercise.exercise_name), undefined, [
      {
        text: 'Remove exercise',
        style: 'destructive',
        onPress: () => removeExercise.mutate(exercise.id),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const subtitle = muscleLabel(exercise.muscles);

  return (
    <Animated.View
      entering={enterFade()}
      exiting={exitFade}
      layout={layoutMotion}
      onLayout={(e) => onLayout?.(e.nativeEvent.layout.y)}
      style={{ gap: spacing.sm }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <Text style={[typography.sectionTitle, { color: colors.text }]} numberOfLines={2}>
            {displayName(exercise.exercise_name)}
          </Text>
          {subtitle ? (
            <Text style={[typography.caption, { color: colors.textMuted }]}>{subtitle}</Text>
          ) : null}
        </View>
        <Pressable
          onPress={menu}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`More for ${displayName(exercise.exercise_name)}`}
        >
          <SymbolView name="ellipsis" size={18} tintColor={colors.textSecondary} />
        </Pressable>
      </View>

      {mode === 'done' ? (
        // cardio and stretching: one row, done or not. done = one empty set, like the old logger
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: spacing.xs,
          }}
        >
          <Text style={[typography.body, { color: colors.textSecondary }]}>
            {exercise.sets.length ? 'Done' : 'Mark done when you finish'}
          </Text>
          <CheckBox
            checked={exercise.sets.length > 0}
            disabled={busy}
            label="Done"
            onPress={() =>
              exercise.sets.length
                ? exercise.sets.forEach((s) => removeSet.mutate(s.id))
                : logSet.mutate(
                    {
                      workoutExerciseId: exercise.id,
                      set: { set_index: 1, weight_kg: 0, reps: 0, rir: null },
                    },
                    { onSuccess: () => haptics.success() },
                  )
            }
          />
        </View>
      ) : (
        <View onLayout={(e) => setTableWidth(e.nativeEvent.layout.width)}>
          {/* header */}
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.xs }}>
            <Cell width={COL_SET} muted>
              Set
            </Cell>
            <Cell width={col} muted>
              Previous
            </Cell>
            <Cell width={col} muted>
              {mode === 'bodyweight' ? '+lb' : 'lb'}
            </Cell>
            <Cell width={col} muted>
              Reps
            </Cell>
            <View style={{ width: COL_CHECK, alignItems: 'center' }}>
              <SymbolView name="checkmark" size={12} tintColor={colors.textMuted} />
            </View>
          </View>

          {exercise.sets.map((set, i) => (
            <Animated.View key={set.id} layout={layoutMotion} entering={enterFade()}>
              <SwipeRow onDelete={() => removeSet.mutate(set.id)}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    height: 40,
                    marginVertical: 2,
                    borderRadius: 10,
                    backgroundColor: withAlpha(colors.progressGood, 0.16),
                  }}
                >
                  <Cell width={COL_SET}>{i + 1}</Cell>
                  <Cell width={col} muted>
                    {previousLabel(prev[i], mode)}
                  </Cell>
                  <Cell width={col}>{formatLb(kgToLb(set.weight_kg))}</Cell>
                  <Cell width={col}>{set.reps}</Cell>
                  <View style={{ width: COL_CHECK, alignItems: 'center' }}>
                    <CheckBox
                      checked
                      disabled={busy}
                      label={`Set ${i + 1} done. Tap to undo`}
                      onPress={() => uncheck(set)}
                    />
                  </View>
                </View>
              </SwipeRow>
            </Animated.View>
          ))}

          {drafts.map((draft, j) => {
            const position = exercise.sets.length + j;
            const grey = placeholderAt(position);
            return (
              <Animated.View
                key={draft.key}
                layout={layoutMotion}
                entering={enterFade()}
                exiting={exitFade}
              >
                <SwipeRow
                  onDelete={() => setDrafts((all) => all.filter((d) => d.key !== draft.key))}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      height: 40,
                      marginVertical: 2,
                      borderRadius: 10,
                      backgroundColor:
                        invalid === draft.key ? withAlpha(colors.danger, 0.12) : colors.surface,
                    }}
                  >
                    <Cell width={COL_SET}>{position + 1}</Cell>
                    <Cell width={col} muted>
                      {previousLabel(prev[position], mode)}
                    </Cell>
                    <NumberCell
                      width={col}
                      value={draft.weight}
                      placeholder={grey ? String(grey.lb) : ''}
                      onChange={(weight) => updateDraft(draft.key, { weight })}
                      label={`Set ${position + 1} weight in pounds`}
                      decimal
                    />
                    <NumberCell
                      width={col}
                      value={draft.reps}
                      placeholder={grey ? String(grey.reps) : ''}
                      onChange={(reps) => updateDraft(draft.key, { reps })}
                      label={`Set ${position + 1} reps`}
                    />
                    <View style={{ width: COL_CHECK, alignItems: 'center' }}>
                      <CheckBox
                        checked={false}
                        disabled={busy}
                        label={`Log set ${position + 1}`}
                        onPress={() => check(draft, position)}
                      />
                    </View>
                  </View>
                </SwipeRow>
              </Animated.View>
            );
          })}

          <Pressable
            onPress={() => {
              haptics.select();
              setDrafts((all) => [...all, newDraft()]);
            }}
            accessibilityRole="button"
            style={({ pressed }) => ({
              marginTop: spacing.sm,
              paddingVertical: spacing.sm,
              borderRadius: radii.md,
              alignItems: 'center',
              backgroundColor: colors.surfaceMuted,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={[typography.subhead, { color: colors.text }]}>+ Add set</Text>
          </Pressable>
          {logSet.error ? (
            <Text style={[typography.caption, { color: colors.danger, marginTop: spacing.xs }]}>
              {logSet.error.message}
            </Text>
          ) : null}
        </View>
      )}
    </Animated.View>
  );
}
