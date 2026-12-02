import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HabitRing } from './HabitRing';
import { ShimmerSweep } from './primitives';
import { planLine, type Habit } from '../domain/models';
import { alpha, colors, fonts } from '../theme/tokens';

type Props = {
  index: number;
  habit: Habit;
  /** Steps done today. */
  mine: number;
  theirs: number;
  /** Whether each of you owes this habit at all (a personal habit is one-sided). */
  mineRequired: boolean;
  theirsRequired: boolean;
  myColor: string;
  partnerColor: string;
  partnerName: string;
  last: boolean;
  editing: boolean;
  onStep: () => void;
  onUndo: () => void;
  onEdit: () => void;
};

/** [your ring]  01 · MORNING RUN · 5 × glass  [partner ring] */
export function HabitRow({
  index,
  habit,
  mine,
  theirs,
  mineRequired,
  theirsRequired,
  myColor,
  partnerColor,
  partnerName,
  last,
  editing,
  onStep,
  onUndo,
  onEdit,
}: Props) {
  const myDone = mineRequired && mine >= habit.target;
  const theirDone = theirsRequired && theirs >= habit.target;
  const bothDone = (!mineRequired || myDone) && (!theirsRequired || theirDone);
  const shimmer = (myDone ? 1 : 0) + (theirDone ? 1 : 0);
  // One line only, so the reminder times stay in the editor rather than being cut off here.
  const sub = habit.detail || planLine(habit, { times: false });

  return (
    <View style={[styles.row, !last && styles.divider]}>
      <ShimmerSweep trigger={shimmer} />

      <View style={styles.ringCol}>
        {mineRequired ? (
          <HabitRing
            color={myColor}
            count={mine}
            target={habit.target}
            interactive
            onStep={onStep}
            onUndo={onUndo}
            label={habit.title}
          />
        ) : (
          <Text style={styles.absent}>·</Text>
        )}
      </View>

      <Pressable
        style={styles.center}
        onPress={editing ? onEdit : undefined}
        disabled={!editing}
        accessibilityRole={editing ? 'button' : undefined}
        accessibilityLabel={editing ? `Edit ${habit.title}` : undefined}
      >
        <Text style={styles.index}>{String(index + 1).padStart(2, '0')}</Text>
        <Text style={[styles.title, bothDone && { color: colors.gold }]} numberOfLines={2}>
          {habit.title}
        </Text>
        {editing ? (
          <View style={styles.editPill}>
            <Text style={styles.editText}>Edit plan</Text>
          </View>
        ) : sub ? (
          <Text style={styles.detail} numberOfLines={2}>
            {habit.scope === 'mine' ? `Personal · ${sub}` : sub}
          </Text>
        ) : habit.scope === 'mine' ? (
          <Text style={styles.detail} numberOfLines={2}>
            Personal
          </Text>
        ) : null}
      </Pressable>

      <View style={styles.ringCol}>
        {theirsRequired ? (
          <HabitRing
            color={partnerColor}
            count={theirs}
            target={habit.target}
            label={`${partnerName}: ${habit.title}`}
          />
        ) : (
          <Text style={styles.absent}>·</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 78, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 10 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.hairlineSoft },
  ringCol: { width: 58, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  absent: { fontFamily: fonts.sans, fontSize: 18, color: colors.textFaint },
  index: {
    fontFamily: fonts.displayItalic,
    fontSize: 15,
    lineHeight: 17,
    color: colors.textFaint,
    marginBottom: 2,
    fontVariant: ['lining-nums'],
  },
  title: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    lineHeight: 16,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    color: colors.text,
    textAlign: 'center',
  },
  detail: {
    marginTop: 4,
    fontFamily: fonts.sans,
    fontSize: 9.5,
    lineHeight: 13,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.textFaint,
    textAlign: 'center',
  },
  editPill: {
    marginTop: 5,
    borderWidth: 1,
    borderColor: alpha(colors.gold, 0.45),
    backgroundColor: alpha(colors.gold, 0.08),
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  editText: { fontFamily: fonts.sansMedium, fontSize: 9, letterSpacing: 2, textTransform: 'uppercase', color: colors.gold },
});
