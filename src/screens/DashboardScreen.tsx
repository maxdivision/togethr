import React, { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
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
import {
  appliesOn,
  memberUids,
  requiredUids,
  MAX_HABITS,
  type Backend,
  type Habit,
  type HabitDraft,
  type PairState,
} from '../domain/models';
import { isoDate } from '../domain/streak';
import { ensurePush } from '../lib/push';
import { useDuo } from '../state/useDuo';
import { alpha, colors, fonts } from '../theme/tokens';
import { HabitEditor } from './HabitEditor';
import { NotificationsScreen } from './NotificationsScreen';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Only for the two things that really cannot be taken back. Checking a habit off never asks. */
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

type View_ = { kind: 'board' } | { kind: 'editor'; habit: Habit | null } | { kind: 'notifications' };

export function DashboardScreen({ pair, backend }: { pair: PairState; backend: Backend }) {
  const insets = useSafeAreaInsets();
  const d = useDuo(pair, backend);
  const { habits, me, partner } = pair;
  const myColor = me.colorIndex === 0 ? colors.terracotta : colors.sage;
  const partnerColor = (partner ? partner.colorIndex : 1) === 0 ? colors.terracotta : colors.sage;
  const partnerName = partner ? partner.name : 'your partner';
  const { ui, actions } = d;
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [editing, setEditing] = useState(false);
  const [view, setView] = useState<View_>({ kind: 'board' });
  const [notifyOff, setNotifyOff] = useState(false);

  // Only to warn inside the editor that reminders would stay silent on this phone.
  useEffect(() => {
    ensurePush(false).then((s) => setNotifyOff(s.supported && s.permission !== 'granted'));
  }, [view.kind]);

  const today = isoDate();
  const uids = memberUids(pair);
  /** Not editing: today's plan. Editing: everything, so a Mon–Fri habit can be fixed on a Sunday. */
  const rows = editing ? habits : d.due;
  const canAdd = habits.length < MAX_HABITS;

  if (view.kind === 'editor') {
    return (
      <HabitEditor
        habit={view.habit}
        myUid={me.uid}
        partnerName={partnerName}
        notificationsOff={notifyOff}
        onOpenNotifications={() => setView({ kind: 'notifications' })}
        onSave={(draft: HabitDraft) => {
          if (view.habit) actions.updateHabit(view.habit.id, draft);
          else actions.addHabit(draft);
          setView({ kind: 'board' });
        }}
        onDelete={
          view.habit
            ? () => {
                const h = view.habit as Habit;
                confirm(`Delete “${h.title}”?`, 'It disappears for both of you. Your streak history stays.', 'Delete', () => {
                  actions.removeHabit(h.id);
                  setView({ kind: 'board' });
                });
              }
            : undefined
        }
        onClose={() => setView({ kind: 'board' })}
      />
    );
  }

  if (view.kind === 'notifications') {
    return (
      <NotificationsScreen
        backend={backend}
        habits={habits}
        myUid={me.uid}
        partnerUid={partner?.uid ?? ''}
        partnerName={partnerName}
        onClose={() => setView({ kind: 'board' })}
        onDisconnect={() =>
          confirm(
            partner ? `Disconnect from ${partner.name}?` : 'Start over?',
            partner
              ? 'You will leave this shared streak and cannot rejoin without a new code.'
              : 'This clears your code and your habits, and gives you a new code.',
            partner ? 'Disconnect' : 'Start over',
            () => actions.leave(),
          )
        }
      />
    );
  }

  const myLeft = d.myTotal - d.myCount;
  const theirLeft = d.partnerTotal - d.partnerCount;
  const status =
    habits.length === 0
      ? 'Pick your first habit to begin'
      : d.due.length === 0
        ? 'Nothing due today. Rest.'
        : !partner
          ? myLeft === 0
            ? 'Your day is closed. Your partner joins with the code above.'
            : `${myLeft} left for you today`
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
  const firstTime = d.due.length > 0 && d.myCount === 0 && !d.info.todayComplete;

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
              onPress={() => setView({ kind: 'notifications' })}
              hitSlop={12}
              style={styles.menu}
              accessibilityRole="button"
              accessibilityLabel="Notifications and settings"
            >
              <Text style={styles.menuText}>···</Text>
            </Pressable>
          </View>
        </Reveal>

        <Reveal delay={120} style={{ marginTop: 6 }}>
          <StreakEmblem streak={d.info.streak} dimmed={d.info.atRest} fraction={d.fraction} />
          <Text style={styles.status} accessibilityLiveRegion="polite">{status}</Text>
        </Reveal>

        {!partner ? (
          <Reveal delay={200} style={{ marginTop: 20 }}>
            <GlassCard style={styles.invite}>
              <Micro>Your code</Micro>
              <Text
                style={styles.inviteCode}
                accessibilityLabel={`Your code is ${pair.code.split('').join(' ')}`}
              >
                {pair.code ? `${pair.code.slice(0, 3)} ${pair.code.slice(3)}` : '— — —'}
              </Text>
              <Text style={styles.inviteText}>
                Your partner installs Togethr, taps “I have a partner’s code” and enters this. Until then
                everything here is yours alone: set your habits, your reminders work, and your days already count.
              </Text>
              <Pressable
                onPress={() =>
                  Share.share({ message: `Join me on Togethr. Our code: ${pair.code}` }).catch(() => {})
                }
                style={styles.inviteBtn}
                accessibilityRole="button"
              >
                <Text style={styles.inviteBtnText}>Share code</Text>
              </Pressable>
            </GlassCard>
          </Reveal>
        ) : null}

        <Reveal delay={260} style={{ marginTop: 22 }}>
          <GlassCard>
            <View style={styles.cols}>
              <View style={styles.colHead}>
                <View style={[styles.dot, { backgroundColor: myColor }]} />
                <Micro color={colors.text}>You</Micro>
                <Micro color={myColor} style={styles.count}>{d.myCount}/{d.myTotal}</Micro>
              </View>
              <View style={[styles.colHead, { justifyContent: 'flex-end' }]}>
                {partner ? (
                  <>
                    <Micro color={partnerColor} style={styles.count}>{d.partnerCount}/{d.partnerTotal}</Micro>
                    <Micro color={colors.text}>{partner.name}</Micro>
                  </>
                ) : (
                  <Micro>Waiting</Micro>
                )}
                <View style={[styles.dot, { backgroundColor: partner ? partnerColor : colors.hairline }]} />
              </View>
            </View>
            <View style={styles.headRule} />

            {rows.map((h, i) => {
              const who = requiredUids(h, uids);
              const resting = editing && !appliesOn(h, today);
              return (
                <View key={h.id} style={resting ? styles.resting : undefined}>
                  <HabitRow
                    index={i}
                    habit={h}
                    mine={d.progress.mine.get(h.id) ?? 0}
                    theirs={d.progress.theirs.get(h.id) ?? 0}
                    mineRequired={who.includes(me.uid) && !resting}
                    theirsRequired={!!partner && who.includes(partner.uid) && !resting}
                    myColor={myColor}
                    partnerColor={partnerColor}
                    partnerName={partnerName}
                    last={i === rows.length - 1 && !canAdd && !editing}
                    editing={editing}
                    onStep={() => actions.step(h)}
                    onUndo={() => actions.undo(h)}
                    onEdit={() => setView({ kind: 'editor', habit: h })}
                  />
                </View>
              );
            })}

            {habits.length === 0 && (
              <View style={styles.starter}>
                <Text style={styles.starterText}>
                  Tap one to start, then set its plan. {partner ? `${partner.name} sees it too.` : 'Your partner sees it when they join.'}
                </Text>
                <View style={styles.chips}>
                  {SUGGESTED_HABITS.map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => setView({ kind: 'editor', habit: null })}
                      style={styles.chip}
                      accessibilityRole="button"
                    >
                      <Text style={styles.chipText}>{n}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}

            <View style={styles.footer}>
              {canAdd ? (
                <Pressable
                  onPress={() => setView({ kind: 'editor', habit: null })}
                  hitSlop={10}
                  accessibilityRole="button"
                >
                  <Micro color={colors.gold}>+ Add habit</Micro>
                </Pressable>
              ) : (
                <Micro>{MAX_HABITS} of {MAX_HABITS} habits</Micro>
              )}
              {habits.length > 0 && (
                <Pressable onPress={() => setEditing((e) => !e)} hitSlop={10} accessibilityRole="button">
                  <Micro>{editing ? 'Done' : 'Edit'}</Micro>
                </Pressable>
              )}
            </View>
          </GlassCard>
        </Reveal>

        {firstTime && !editing && (
          <Text style={styles.hint}>Press and hold your ring for a second. Hold a full one to reopen it.</Text>
        )}

        {ui.pushProblem ? (
          <Pressable
            onPress={() => {
              ui.clearPushProblem();
              setView({ kind: 'notifications' });
            }}
            style={styles.problem}
            accessibilityRole="button"
          >
            <Text style={styles.problemTitle}>That nudge did not reach {partnerName}</Text>
            <Text style={styles.problemText}>{ui.pushProblem}</Text>
            <Text style={styles.problemLink}>Open Notifications</Text>
          </Pressable>
        ) : null}

        {partner ? (
          <Reveal delay={400} style={{ marginTop: 18 }}>
            <Pressable
              onPress={() => actions.sendPulse()}
              disabled={ui.pulseCooling}
              style={({ pressed }) => [styles.pulse, pressed && { backgroundColor: alpha(colors.terracotta, 0.12) }, ui.pulseCooling && { opacity: 0.5 }]}
              accessibilityRole="button"
              accessibilityLabel={`Nudge ${partner.name}: send a notification to their phone`}
            >
              <HeartbeatGlyph color={colors.terracotta} />
              <Text style={styles.pulseText}>
                {ui.pulseCooling ? 'Nudge sent' : d.partnerOpen ? `Nudge ${partner.name}` : `Thinking of ${partner.name}`}
              </Text>
            </Pressable>
            <Text style={styles.pulseNote}>Sends a notification to {partner.name}&apos;s phone right now.</Text>
          </Reveal>
        ) : null}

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
  resting: { opacity: 0.45 },
  starter: { padding: 20 },
  starterText: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: colors.textMuted, textAlign: 'center', marginBottom: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  chip: { borderWidth: 1, borderColor: alpha(colors.gold, 0.4), backgroundColor: alpha(colors.gold, 0.06), borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 1, color: colors.text },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 18, borderTopWidth: 1, borderTopColor: colors.hairlineSoft },
  hint: { marginTop: 14, textAlign: 'center', fontFamily: fonts.sans, fontSize: 12, color: colors.textFaint },
  pulse: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, height: 54, borderRadius: 999, borderWidth: 1, borderColor: alpha(colors.terracotta, 0.35), backgroundColor: alpha(colors.terracotta, 0.05) },
  pulseText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: colors.text },
  pulseNote: { marginTop: 8, textAlign: 'center', fontFamily: fonts.sans, fontSize: 11.5, color: colors.textFaint },
  problem: {
    marginTop: 18,
    borderWidth: 1,
    borderColor: alpha(colors.terracotta, 0.5),
    backgroundColor: alpha(colors.terracotta, 0.09),
    borderRadius: 14,
    padding: 16,
  },
  problemTitle: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.text },
  problemText: { marginTop: 6, fontFamily: fonts.sans, fontSize: 12, lineHeight: 18, color: colors.textMuted },
  problemLink: { marginTop: 10, fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 2, textTransform: 'uppercase', color: colors.gold },
  invite: { padding: 20, alignItems: 'center' },
  inviteCode: {
    fontFamily: fonts.displayLight,
    fontSize: 44,
    letterSpacing: 6,
    color: colors.gold,
    marginTop: 10,
    marginBottom: 4,
    fontVariant: ['lining-nums'],
  },
  inviteText: { fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 19, color: colors.textMuted, textAlign: 'center' },
  inviteBtn: {
    marginTop: 14,
    height: 46,
    paddingHorizontal: 26,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: alpha(colors.gold, 0.5),
    backgroundColor: alpha(colors.gold, 0.08),
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteBtnText: { fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.text },
});
