import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassCard, Micro } from '../components/primitives';
import {
  ALL_DAYS,
  defaultReminders,
  spreadTimes,
  MAX_REMINDERS,
  MAX_TARGET,
  clampInt,
  isTime,
  planLine,
  normalizeHabit,
  type Habit,
  type HabitDraft,
  type HabitKind,
  type HabitScope,
} from '../domain/models';
import { alpha, colors, fonts } from '../theme/tokens';

const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const UNIT_SUGGESTIONS = ['glass of water', 'km', 'minutes', 'pages', 'set', 'portion'];

type Props = {
  /** The habit being changed, or null when creating a new one. */
  habit: Habit | null;
  myUid: string;
  partnerName: string;
  onSave: (draft: HabitDraft) => void;
  onDelete?: () => void;
  onClose: () => void;
  /** Shown as a warning when this phone has notifications switched off. */
  notificationsOff?: boolean;
  onOpenNotifications?: () => void;
};

function toMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function toTime(mins: number): string {
  const v = ((mins % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
}

export function HabitEditor({
  habit,
  myUid,
  partnerName,
  onSave,
  onDelete,
  onClose,
  notificationsOff,
  onOpenNotifications,
}: Props) {
  const insets = useSafeAreaInsets();
  const base = habit ?? normalizeHabit({ id: 'new', title: '' });

  const [title, setTitle] = useState(base.title);
  const [kind, setKind] = useState<HabitKind>(base.kind);
  const [target, setTarget] = useState(base.target);
  const [unit, setUnit] = useState(base.unit);
  const [days, setDays] = useState<number[]>(base.days);
  const [reminders, setReminders] = useState<string[]>(
    habit ? base.reminders : defaultReminders(base.kind, base.target),
  );
  /** Once the person edits the times themselves, the target stops rewriting them. */
  const [timesTouched, setTimesTouched] = useState(!!habit);
  const [scope, setScope] = useState<HabitScope>(base.scope);
  const [picked, setPicked] = useState<string | null>(null);

  const draft: HabitDraft = {
    title,
    kind,
    target: kind === 'count' ? target : 1,
    unit: kind === 'count' ? unit : unit,
    days,
    reminders,
    scope,
    ownerUid: scope === 'mine' ? (habit?.ownerUid || myUid) : '',
  };

  const preview = useMemo(
    () => planLine(normalizeHabit({ ...draft, id: 'preview', createdOn: base.createdOn, order: 0 })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kind, target, unit, days, reminders],
  );

  const changeTarget = (delta: number) => {
    const next = clampInt(target + delta, 1, MAX_TARGET);
    setTarget(next);
    if (!timesTouched) setReminders(defaultReminders(kind, next));
  };

  const toggleDay = (d: number) =>
    setDays((cur) => (cur.includes(d) ? (cur.length > 1 ? cur.filter((x) => x !== d) : cur) : [...cur, d].sort()));

  const addReminder = () => {
    if (reminders.length >= MAX_REMINDERS) return;
    const used = new Set(reminders);
    let t = '09:00';
    for (let h = 7; h <= 22; h++) {
      const candidate = `${String(h).padStart(2, '0')}:00`;
      if (!used.has(candidate)) {
        t = candidate;
        break;
      }
    }
    setReminders((cur) => [...cur, t].sort());
    setPicked(t);
    setTimesTouched(true);
  };

  const shift = (time: string, deltaMin: number) => {
    const next = toTime(toMinutes(time) + deltaMin);
    setReminders((cur) => [...cur.filter((t) => t !== time), next].filter(isTime).sort());
    setPicked(next);
    setTimesTouched(true);
  };

  const removeReminder = (time: string) => {
    setReminders((cur) => cur.filter((t) => t !== time));
    setTimesTouched(true);
    if (picked === time) setPicked(null);
  };

  const canSave = title.trim().length > 0;

  return (
    <View style={styles.root}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}
      >
        <View style={styles.head}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Micro>Close</Micro>
          </Pressable>
          <Micro color={colors.text}>{habit ? 'Edit habit' : 'New habit'}</Micro>
          <Pressable
            onPress={() => canSave && onSave(draft)}
            disabled={!canSave}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Save habit"
          >
            <Micro color={canSave ? colors.gold : colors.textFaint}>Save</Micro>
          </Pressable>
        </View>

        <GlassCard style={styles.card}>
          <Micro>Name</Micro>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Hydration"
            placeholderTextColor={colors.textFaint}
            maxLength={40}
            style={styles.input}
            accessibilityLabel="Habit name"
          />
        </GlassCard>

        <GlassCard style={styles.card}>
          <Micro>How often</Micro>
          <View style={styles.segment}>
            <Seg
              label="Once a day"
              active={kind === 'check'}
              onPress={() => {
                setKind('check');
                if (!timesTouched) setReminders(defaultReminders('check', 1));
              }}
            />
            <Seg
              label="Several times"
              active={kind === 'count'}
              onPress={() => {
                setKind('count');
                if (!timesTouched) setReminders(defaultReminders('count', target));
              }}
            />
          </View>

          {kind === 'count' ? (
            <>
              <View style={styles.stepRow}>
                <Micro>Times a day</Micro>
                <View style={styles.stepper}>
                  <Step label="−" onPress={() => changeTarget(-1)} />
                  <Text style={styles.stepValue}>{target}</Text>
                  <Step label="+" onPress={() => changeTarget(1)} />
                </View>
              </View>

              <Micro style={{ marginTop: 16 }}>One of them is</Micro>
              <TextInput
                value={unit}
                onChangeText={setUnit}
                placeholder="e.g. glass of water"
                placeholderTextColor={colors.textFaint}
                maxLength={24}
                style={styles.input}
                accessibilityLabel="What one step is"
              />
              <View style={styles.chips}>
                {UNIT_SUGGESTIONS.map((u) => (
                  <Chip key={u} label={u} active={unit === u} onPress={() => setUnit(u)} />
                ))}
              </View>
            </>
          ) : null}
        </GlassCard>

        <GlassCard style={styles.card}>
          <Micro>Who closes it</Micro>
          <View style={styles.segment}>
            <Seg label="Both of us" active={scope === 'shared'} onPress={() => setScope('shared')} />
            <Seg label="Only me" active={scope === 'mine'} onPress={() => setScope('mine')} />
          </View>
          <Text style={styles.note}>
            {scope === 'shared'
              ? `The shared streak waits for both of you. ${partnerName} sees this habit on their rings too.`
              : `Yours alone. ${partnerName} can see your progress and cheer, but it is not on their rings.`}
          </Text>
        </GlassCard>

        <GlassCard style={styles.card}>
          <Micro>Days</Micro>
          <View style={styles.days}>
            {ALL_DAYS.map((d) => (
              <Pressable
                key={d}
                onPress={() => toggleDay(d)}
                style={[styles.day, days.includes(d) && styles.dayOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: days.includes(d) }}
                accessibilityLabel={`Day ${DAY_INITIALS[d]}`}
              >
                <Text style={[styles.dayText, days.includes(d) && { color: colors.text }]}>{DAY_INITIALS[d]}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.chips}>
            <Chip label="Every day" active={days.length === 7} onPress={() => setDays(ALL_DAYS)} />
            <Chip
              label="Mon–Fri"
              active={days.length === 5 && days.every((d) => d >= 1 && d <= 5)}
              onPress={() => setDays([1, 2, 3, 4, 5])}
            />
            <Chip
              label="Weekend"
              active={days.length === 2 && days.includes(0) && days.includes(6)}
              onPress={() => setDays([0, 6])}
            />
          </View>
        </GlassCard>

        <GlassCard style={styles.card}>
          <Micro>Reminders</Micro>
          <Text style={styles.note}>Your phone holds these, so they arrive even when Togethr is closed.</Text>

          {notificationsOff ? (
            <Pressable onPress={onOpenNotifications} style={styles.warn} accessibilityRole="button">
              <Text style={styles.warnText}>Notifications are off on this phone. Tap to fix.</Text>
            </Pressable>
          ) : null}

          <View style={styles.chips}>
            {reminders.map((t) => (
              <Pressable
                key={t}
                onPress={() => setPicked((p) => (p === t ? null : t))}
                style={[styles.timeChip, picked === t && styles.timeChipOn]}
                accessibilityRole="button"
                accessibilityLabel={`Reminder at ${t}`}
              >
                <Text style={styles.timeText}>{t}</Text>
                <Pressable onPress={() => removeReminder(t)} hitSlop={8} accessibilityLabel={`Remove reminder ${t}`}>
                  <Text style={styles.timeX}>×</Text>
                </Pressable>
              </Pressable>
            ))}
            {reminders.length < MAX_REMINDERS ? <Chip label="+ Add" onPress={addReminder} /> : null}
          </View>

          {reminders.length === 0 ? (
            <Text style={styles.silent}>
              No reminder: this habit will never notify you. Add a time, or keep it quiet on purpose.
            </Text>
          ) : null}

          {picked ? (
            <View style={styles.adjust}>
              <Step label="−1h" wide onPress={() => shift(picked, -60)} />
              <Step label="−15" wide onPress={() => shift(picked, -15)} />
              <Text style={styles.adjustValue}>{picked}</Text>
              <Step label="+15" wide onPress={() => shift(picked, 15)} />
              <Step label="+1h" wide onPress={() => shift(picked, 60)} />
            </View>
          ) : null}

          {kind === 'count' && target > 1 ? (
            <Pressable
              onPress={() => {
                setReminders(spreadTimes(target));
                setPicked(null);
                setTimesTouched(true);
              }}
              style={styles.spread}
              accessibilityRole="button"
            >
              <Text style={styles.spreadText}>
                Spread {Math.min(target, MAX_REMINDERS)} through the day (08:00–22:00)
              </Text>
            </Pressable>
          ) : null}
        </GlassCard>

        <View style={styles.previewBox}>
          <Micro>Plan</Micro>
          <Text style={styles.preview}>{title.trim() || 'Untitled'}</Text>
          <Text style={styles.previewLine}>{preview || 'Once a day, every day'}</Text>
        </View>

        {habit && onDelete ? (
          <Pressable onPress={onDelete} style={styles.delete} accessibilityRole="button">
            <Text style={styles.deleteText}>Delete habit</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Seg({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.seg, active && styles.segOn]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.segText, active && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipOn]} accessibilityRole="button">
      <Text style={[styles.chipText, active && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function Step({ label, onPress, wide }: { label: string; onPress: () => void; wide?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.step, wide && { paddingHorizontal: 12, width: undefined }]}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={styles.stepText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  card: { padding: 18, marginBottom: 14 },
  input: {
    marginTop: 10,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glass,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: fonts.sans,
    fontSize: 15,
  },
  segment: { flexDirection: 'row', gap: 8, marginTop: 12 },
  seg: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segOn: { borderColor: alpha(colors.gold, 0.5), backgroundColor: alpha(colors.gold, 0.1) },
  segText: { fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 1.8, textTransform: 'uppercase', color: colors.textMuted },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stepValue: { fontFamily: fonts.display, fontSize: 24, color: colors.text, minWidth: 28, textAlign: 'center' },
  step: {
    width: 36,
    height: 36,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { fontFamily: fonts.sans, fontSize: 13, color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  chip: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glass,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipOn: { borderColor: alpha(colors.gold, 0.5), backgroundColor: alpha(colors.gold, 0.1) },
  chipText: { fontFamily: fonts.sans, fontSize: 11.5, letterSpacing: 0.6, color: colors.textMuted },
  days: { flexDirection: 'row', gap: 6, marginTop: 12 },
  day: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayOn: { borderColor: alpha(colors.gold, 0.5), backgroundColor: alpha(colors.gold, 0.1) },
  dayText: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.textFaint },
  note: { marginTop: 10, fontFamily: fonts.sans, fontSize: 12, lineHeight: 18, color: colors.textMuted },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glass,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  timeChipOn: { borderColor: alpha(colors.gold, 0.6), backgroundColor: alpha(colors.gold, 0.12) },
  timeText: { fontFamily: fonts.sansMedium, fontSize: 12.5, letterSpacing: 1, color: colors.text },
  timeX: { fontFamily: fonts.sans, fontSize: 15, color: colors.textFaint },
  adjust: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 14 },
  adjustValue: { fontFamily: fonts.display, fontSize: 20, color: colors.text, minWidth: 58, textAlign: 'center' },
  spread: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: alpha(colors.gold, 0.4),
    backgroundColor: alpha(colors.gold, 0.07),
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  spreadText: { fontFamily: fonts.sans, fontSize: 12, color: colors.text },
  silent: { marginTop: 12, fontFamily: fonts.sans, fontSize: 11.5, lineHeight: 17, color: colors.terracotta },
  warn: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: alpha(colors.terracotta, 0.5),
    backgroundColor: alpha(colors.terracotta, 0.1),
    borderRadius: 12,
    padding: 12,
  },
  warnText: { fontFamily: fonts.sans, fontSize: 12, color: colors.text },
  previewBox: { paddingHorizontal: 4, paddingVertical: 10 },
  preview: { marginTop: 8, fontFamily: fonts.display, fontSize: 22, color: colors.text },
  previewLine: { marginTop: 4, fontFamily: fonts.sans, fontSize: 12.5, color: colors.textMuted },
  delete: { marginTop: 18, alignItems: 'center', paddingVertical: 14 },
  deleteText: { fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.terracotta },
});
