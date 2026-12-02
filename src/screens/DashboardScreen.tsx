import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { PulseRipple } from '../components/Atmosphere';
import { PartnerBanner, Toast } from '../components/Banner';
import { HabitRow } from '../components/HabitRow';
import { MysteryEnvelope } from '../components/MysteryEnvelope';
import { Backdrop, GlassCard, Micro, Reveal } from '../components/primitives';
import { StreakEmblem } from '../components/StreakEmblem';
import { SyncModal } from '../components/SyncModal';
import { SUGGESTED_HABITS } from '../data/content';
import { MAX_HABITS, type Backend, type PairState } from '../domain/models';
import { useDuo } from '../state/useDuo';
import { alpha, colors, fonts } from '../theme/tokens';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function confirm(title: string, message: string, okLabel: string, onOk: () => void) {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}

function HeartbeatGlyph({ color }: { color: string }) {
  return (
    <Svg width={22} height={14} viewBox="0 0 22 14">
      <Path d="M1 7h4l2-5 3 10 3-8 2 3h6" stroke={color} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function DashboardScreen({ pair, backend }: { pair: PairState; backend: Backend }) {
  const insets = useSafeAreaInsets();
  const d = useDuo(pair, backend);
  const { habits, me, partner } = pair;
  const myColor = me.colorIndex === 0 ? colors.terracotta : colors.sage;
  const partnerColor = partner.colorIndex === 0 ? colors.terracotta : colors.sage;
  const { ui, actions } = d;
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');

  const total = habits.length;
  const canAdd = total < MAX_HABITS;
  const submit = (name = title) => {
    if (!name.trim()) return;
    actions.addHabit(name, '');
    setTitle('');
    setAdding(false);
  };

  const myLeft = total - d.myCount;
  const theirLeft = total - d.partnerCount;
  const status =
    total === 0
      ? 'Pick your first habit to begin'
      : d.info.todayComplete
        ? 'Day secured. See you tomorrow.'
        : myLeft === 0
          ? `You’re done. Waiting for ${partner.name}.`
          : theirLeft === 0
            ? `${partner.name} is done. Your turn.`
            : `${myLeft} left for you · ${theirLeft} left for ${partner.name}`;

  const modal = ui.modals[0];
  const now = new Date();
  const dateLabel = `${DAYS[now.getDay()]} · ${now.getDate()} ${MONTHS[now.getMonth()]}`;
  const firstTime = total > 0 && d.myCount === 0 && !d.info.todayComplete;

  return (
    <View style={styles.root} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <Backdrop />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 120, paddingHorizontal: 20 }}
      >
        <Reveal>
          <View style={styles.header}>
            <View>
              <Text style={styles.wordmark}>TOGETHR</Text>
              <Micro style={{ marginTop: 6 }}>{dateLabel}</Micro>
            </View>
            <Pressable
              onPress={() =>
                confirm(
                  `Disconnect from ${partner.name}?`,
                  'You will leave this shared streak and cannot rejoin without a new code.',
                  'Disconnect',
                  () => actions.leave(),
                )
              }
              hitSlop={12}
              style={styles.menu}
              accessibilityRole="button"
              accessibilityLabel={`Disconnect from ${partner.name}`}
            >
              <Text style={styles.menuText}>···</Text>
            </Pressable>
          </View>
        </Reveal>

        <Reveal delay={120} style={{ marginTop: 6 }}>
          <StreakEmblem streak={d.info.streak} dimmed={d.info.atRest} fraction={d.fraction} />
          <Text style={styles.status} accessibilityLiveRegion="polite">{status}</Text>
        </Reveal>

        <Reveal delay={260} style={{ marginTop: 22 }}>
          <GlassCard>
            <View style={styles.cols}>
              <View style={styles.colHead}>
                <View style={[styles.dot, { backgroundColor: myColor }]} />
                <Micro color={colors.text}>You</Micro>
                <Micro color={myColor} style={styles.count}>{d.myCount}/{total}</Micro>
              </View>
              <View style={[styles.colHead, { justifyContent: 'flex-end' }]}>
                <Micro color={partnerColor} style={styles.count}>{d.partnerCount}/{total}</Micro>
                <Micro color={colors.text}>{partner.name}</Micro>
                <View style={[styles.dot, { backgroundColor: partnerColor }]} />
              </View>
            </View>
            <View style={styles.headRule} />

            {habits.map((h, i) => (
              <HabitRow
                key={h.id}
                index={i}
                habit={h}
                mine={d.doneToday.mine.has(h.id)}
                partner={d.doneToday.theirs.has(h.id)}
                myColor={myColor}
                partnerColor={partnerColor}
                partnerName={partner.name}
                last={i === total - 1 && !canAdd && !editing}
                editing={editing}
                onComplete={() => actions.complete(h)}
                onUndo={() => confirm('Undo this check?', `“${h.title}” will be open again for today.`, 'Undo', () => actions.undo(h))}
                onRemove={() =>
                  confirm(`Remove “${h.title}”?`, `It disappears for both of you. Your streak history stays.`, 'Remove', () => actions.removeHabit(h.id))
                }
              />
            ))}

            {total === 0 && (
              <View style={styles.starter}>
                <Text style={styles.starterText}>Tap one to start. You can change it anytime, and {partner.name} sees it too.</Text>
                <View style={styles.chips}>
                  {SUGGESTED_HABITS.map((n) => (
                    <Pressable key={n} onPress={() => submit(n)} style={styles.chip} accessibilityRole="button">
                      <Text style={styles.chipText}>{n}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            {adding && canAdd ? (
              <View style={styles.addForm}>
                <TextInput
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. Morning Run"
                  placeholderTextColor={colors.textFaint}
                  maxLength={24}
                  autoFocus
                  returnKeyType="done"
                  onSubmitEditing={() => submit()}
                  style={styles.input}
                  accessibilityLabel="Habit name"
                />
                <Pressable onPress={() => submit()} disabled={!title.trim()} style={[styles.addBtn, !title.trim() && { opacity: 0.4 }]} accessibilityRole="button">
                  <Text style={styles.addBtnText}>Add</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.footer}>
                {canAdd ? (
                  <Pressable onPress={() => { setAdding(true); setEditing(false); }} hitSlop={10} accessibilityRole="button">
                    <Micro color={colors.gold}>+ Add habit</Micro>
                  </Pressable>
                ) : (
                  <Micro>{MAX_HABITS} of {MAX_HABITS} habits</Micro>
                )}
                {total > 0 && (
                  <Pressable onPress={() => setEditing((e) => !e)} hitSlop={10} accessibilityRole="button">
                    <Micro>{editing ? 'Done' : 'Edit'}</Micro>
                  </Pressable>
                )}
              </View>
            )}
          </GlassCard>
        </Reveal>

        {firstTime && !editing && (
          <Text style={styles.hint}>Press and hold your ring for a second to check it off.</Text>
        )}

        <Reveal delay={400} style={{ marginTop: 18 }}>
          {d.partnerOpen ? (
            <Pressable
              onPress={() => actions.sendPulse()}
              disabled={ui.pulseCooling}
              style={({ pressed }) => [styles.pulse, pressed && { backgroundColor: alpha(colors.terracotta, 0.12) }, ui.pulseCooling && { opacity: 0.5 }]}
              accessibilityRole="button"
              accessibilityLabel={`Send a pulse to ${partner.name}`}
            >
              <HeartbeatGlyph color={colors.terracotta} />
              <Text style={styles.pulseText}>{ui.pulseCooling ? 'Pulse sent' : `Nudge ${partner.name}`}</Text>
            </Pressable>
          ) : null}
        </Reveal>
      </ScrollView>

      <PulseRipple fx={ui.pulseFx} width={size.w} height={size.h} />
      <PartnerBanner banner={ui.banner} top={insets.top + 8} color={partnerColor} onPress={actions.answerBanner} />
      <Toast toast={ui.toast} bottom={insets.bottom + 100} />

      <SyncModal data={modal?.kind === 'sync' ? { minutes: modal.minutes, habit: modal.habit } : null} onClose={actions.dismissModal} />
      <MysteryEnvelope data={modal?.kind === 'envelope' ? { id: modal.id, day: modal.day, prompt: modal.prompt } : null} onClose={actions.dismissModal} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.bg, overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  wordmark: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: 6, color: colors.text },
  menu: { paddingHorizontal: 6, paddingVertical: 2 },
  menuText: { fontFamily: fonts.sans, fontSize: 22, letterSpacing: 2, color: colors.textMuted },
  status: { marginTop: 6, textAlign: 'center', fontFamily: fonts.displayItalic, fontSize: 17, color: colors.textMuted },
  cols: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 14 },
  colHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 96 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  count: { letterSpacing: 1.6 },
  headRule: { height: 1, backgroundColor: colors.hairlineSoft, marginHorizontal: 14 },
  starter: { padding: 20 },
  starterText: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: colors.textMuted, textAlign: 'center', marginBottom: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  chip: { borderWidth: 1, borderColor: alpha(colors.gold, 0.4), backgroundColor: alpha(colors.gold, 0.06), borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 1, color: colors.text },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 18, borderTopWidth: 1, borderTopColor: colors.hairlineSoft },
  addForm: { flexDirection: 'row', gap: 10, padding: 14, borderTopWidth: 1, borderTopColor: colors.hairlineSoft },
  input: { flex: 1, height: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.glass, paddingHorizontal: 14, color: colors.text, fontFamily: fonts.sans, fontSize: 14 },
  addBtn: { height: 46, paddingHorizontal: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: alpha(colors.gold, 0.5), backgroundColor: alpha(colors.gold, 0.08) },
  addBtnText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: colors.text },
  hint: { marginTop: 14, textAlign: 'center', fontFamily: fonts.sans, fontSize: 12, color: colors.textFaint },
  pulse: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, height: 54, borderRadius: 999, borderWidth: 1, borderColor: alpha(colors.terracotta, 0.35), backgroundColor: alpha(colors.terracotta, 0.05) },
  pulseText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: colors.text },
});
