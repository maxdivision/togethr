import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassCard, Micro } from '../components/primitives';
import {
  ensurePush,
  exactAlarmState,
  requestExactAlarms,
  scheduledCount,
  type ExactAlarmState,
  type PushState,
} from '../lib/push';
import {
  getEveningCheck,
  getExactTiming,
  sendTestReminder,
  setEveningCheck,
  setExactTiming,
  syncReminders,
} from '../lib/reminders';
import { isOn as soundIsOn, play as playCue, setOn as setSoundOn } from '../lib/sound';
import type { Backend, Habit, PushReport } from '../domain/models';
import { alpha, colors, fonts } from '../theme/tokens';

const EVENING_TIMES = ['20:00', '21:00', '22:00'];

type Props = {
  backend: Backend;
  habits: Habit[];
  myUid: string;
  partnerUid: string;
  partnerName: string;
  onClose: () => void;
  onDisconnect: () => void;
};

/**
 * One screen that answers "will a notification actually arrive, and if not, why". Two kinds of
 * notification fail for different reasons, so they get a card each.
 */
export function NotificationsScreen({
  backend,
  habits,
  myUid,
  partnerUid,
  partnerName,
  onClose,
  onDisconnect,
}: Props) {
  const insets = useSafeAreaInsets();
  const [push, setPush] = useState<PushState | null>(null);
  const [alarms, setAlarms] = useState<ExactAlarmState | null>(null);
  const [scheduled, setScheduled] = useState(0);
  const [exact, setExact] = useState(true);
  const [evening, setEvening] = useState<string | null>(null);
  const [sound, setSound] = useState(soundIsOn());
  const [tokens, setTokens] = useState<{ mine: boolean; partner: boolean } | null>(null);
  const [delivery, setDelivery] = useState<PushReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [testNote, setTestNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [nudgeNote, setNudgeNote] = useState<{ ok: boolean; text: string } | null>(null);

  const refresh = useCallback(
    async (ask: boolean) => {
      setBusy(true);
      const state = await ensurePush(ask);
      setPush(state);
      setAlarms(await exactAlarmState());
      setScheduled(await scheduledCount());
      setExact(await getExactTiming());
      setEvening(await getEveningCheck());
      setSound(soundIsOn());
      try {
        setTokens(await backend.pushStatus());
        setDelivery((await backend.deliveryReports()).partner);
      } catch {
        setTokens(null);
      }
      setBusy(false);
    },
    [backend],
  );

  useEffect(() => {
    void refresh(false);
  }, [refresh]);

  const reschedule = async () => setScheduled(await syncReminders(habits, myUid, partnerUid));

  const reminderTimes = habits.reduce((n, h) => n + h.reminders.length, 0);

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 18,
        }}
      >
        <View style={styles.head}>
          <Pressable onPress={onClose} hitSlop={14} accessibilityRole="button" accessibilityLabel="Close">
            <Micro>Close</Micro>
          </Pressable>
          <Micro color={colors.text}>Notifications</Micro>
          <Pressable
            onPress={() => refresh(true)}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel="Check again"
          >
            <Micro color={colors.gold}>{busy ? '···' : 'Check'}</Micro>
          </Pressable>
        </View>

        {/* ---- your own reminders ---- */}
        <GlassCard style={styles.card}>
          <Micro>Your reminders</Micro>
          <Text style={styles.lead}>
            {scheduled > 0
              ? `${scheduled} set. Your phone keeps these, so they arrive with Togethr closed.`
              : reminderTimes === 0
                ? 'No habit has a time yet. Open a habit, tap Edit plan, and add one.'
                : 'Your plan has times, but none are set. Check the permission below.'}
          </Text>

          <Row label="Allowed" value={permissionLabel(push)} ok={push?.permission === 'granted'} />
          <Row label="Set on this phone" value={String(scheduled)} ok={scheduled > 0} />
          {alarms?.relevant ? (
            <Row label="Exact time" value={alarms.granted ? 'allowed' : 'not allowed'} ok={alarms.granted} />
          ) : null}

          {alarms?.relevant && !alarms.granted ? (
            <>
              <Text style={styles.warn}>
                Android 14 turns this off for new apps. Without it your reminders can be hours late, or wait until you
                unlock the phone. This is the usual reason one never arrives.
              </Text>
              <Action
                label={alarms.canAskAgain ? 'Allow exact time' : 'Open alarm settings'}
                onPress={async () => {
                  setAlarms(await requestExactAlarms());
                  await reschedule();
                }}
              />
            </>
          ) : null}

          {push?.permission === 'denied' ? (
            <Action label="Open Android settings" onPress={() => Linking.openSettings()} />
          ) : null}

          <Toggle
            title="Exact time"
            note="Arrive on the minute. Puts an alarm icon in the status bar until each one fires."
            on={exact}
            onPress={async () => {
              const next = !exact;
              await setExactTiming(next);
              setExact(next);
              await reschedule();
            }}
          />

          <Action
            label={testNote?.ok ? 'Sent · arrives in 8 seconds' : 'Send a test reminder'}
            onPress={async () => {
              const result = await sendTestReminder();
              setTestNote(
                result.ok
                  ? { ok: true, text: 'Close Togethr now. It should still arrive.' }
                  : { ok: false, text: result.problem ?? 'Could not set it.' },
              );
              if (!result.ok) await refresh(true);
              setScheduled(await scheduledCount());
            }}
          />
          {testNote ? <Text style={testNote.ok ? styles.note : styles.warn}>{testNote.text}</Text> : null}
        </GlassCard>

        {/* ---- notifications from the other phone ---- */}
        <GlassCard style={styles.card}>
          <Micro>Nudges and finished habits</Micro>
          {partnerUid ? (
            <>
              <Text style={styles.lead}>
                These are sent by the server, so they arrive even if the phone that sent them is locked a second
                later. Both phones have to be registered.
              </Text>
              <Row label="This phone" value={tokenLabel(tokens?.mine)} ok={tokens?.mine} />
              <Row label={`${partnerName}'s phone`} value={tokenLabel(tokens?.partner)} ok={tokens?.partner} />
              <Row
                label="Last one sent"
                value={delivery ? (delivery.ok ? 'delivered' : 'failed') : 'none yet'}
                ok={delivery ? delivery.ok : undefined}
              />
              {delivery && !delivery.ok ? <Text style={styles.warn}>{delivery.detail}</Text> : null}

              <Action
                label="Send a test nudge"
                onPress={async () => {
                  setNudgeNote(null);
                  try {
                    await backend.testPartnerPush();
                  } catch (e) {
                    setNudgeNote({ ok: false, text: e instanceof Error ? e.message : 'Could not send it.' });
                    return;
                  }
                  setNudgeNote({ ok: true, text: `Sent. Checking what reached ${partnerName}…` });
                  setTimeout(async () => {
                    try {
                      const report = (await backend.deliveryReports()).partner;
                      setDelivery(report);
                      setNudgeNote(
                        report && Date.now() - report.at < 60_000
                          ? report.ok
                            ? { ok: true, text: `Delivered to ${partnerName}'s phone.` }
                            : { ok: false, text: report.detail }
                          : {
                              ok: false,
                              text: 'The server did not answer. The notification function is probably not deployed yet.',
                            },
                      );
                    } catch {
                      setNudgeNote({ ok: false, text: 'Could not read the result. Check your connection.' });
                    }
                  }, 5000);
                }}
              />
              {nudgeNote ? <Text style={nudgeNote.ok ? styles.note : styles.warn}>{nudgeNote.text}</Text> : null}
            </>
          ) : (
            <Text style={styles.lead}>
              Nobody has joined with your code yet, so there is nothing to send. Your own reminders work either way.
            </Text>
          )}
        </GlassCard>

        {/* ---- evening check ---- */}
        <GlassCard style={styles.card}>
          <Micro>Evening check</Micro>
          <Text style={styles.lead}>One reminder if the day is still open. This phone only.</Text>
          <View style={styles.chips}>
            <Chip
              label="Off"
              active={!evening}
              onPress={async () => {
                await setEveningCheck(null);
                setEvening(null);
                await reschedule();
              }}
            />
            {EVENING_TIMES.map((t) => (
              <Chip
                key={t}
                label={t}
                active={evening === t}
                onPress={async () => {
                  await setEveningCheck(t);
                  setEvening(t);
                  await reschedule();
                }}
              />
            ))}
          </View>
        </GlassCard>

        {/* ---- sound ---- */}
        <GlassCard style={styles.card}>
          <Micro>Sound</Micro>
          <Text style={styles.lead}>
            Quiet cues: a tick while you hold a ring, a bell when one fills, a heartbeat for a nudge, and a chord for a
            day you both closed. They follow the phone&apos;s silent switch and never pause what you are listening to.
          </Text>
          <Toggle
            title="Play sound"
            note="Vibration stays on either way."
            on={sound}
            onPress={async () => {
              const next = !sound;
              setSound(next);
              await setSoundOn(next);
              if (next) playCue('done');
            }}
          />
          {sound ? <Action label="Hear the day close" onPress={() => playCue('together')} /> : null}
        </GlassCard>

        <Pressable onPress={onDisconnect} style={styles.danger} accessibilityRole="button">
          <Text style={styles.dangerText}>{partnerUid ? `Disconnect from ${partnerName}` : 'Start over'}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function permissionLabel(p: PushState | null): string {
  if (!p) return '···';
  if (!p.supported) return 'phone only';
  return p.permission === 'granted' ? 'yes' : p.permission === 'denied' ? 'no' : 'not asked';
}

const tokenLabel = (v: boolean | undefined) => (v === undefined ? '···' : v ? 'registered' : 'not yet');

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  const tint = ok === undefined ? colors.textMuted : ok ? colors.sage : colors.terracotta;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={[styles.rowValue, { color: tint }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
    >
      <Text style={styles.actionText} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

function Toggle({
  title,
  note,
  on,
  onPress,
}: {
  title: string;
  note: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleText}>
        <Text style={styles.toggleTitle}>{title}</Text>
        <Text style={styles.toggleNote}>{note}</Text>
      </View>
      <Pressable
        onPress={onPress}
        style={[styles.switch, on && styles.switchOn]}
        accessibilityRole="switch"
        accessibilityState={{ checked: on }}
        accessibilityLabel={title}
      >
        <View style={[styles.knob, on && styles.knobOn]} />
      </Pressable>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipOn]} accessibilityRole="button">
      <Text style={[styles.chipText, active && { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  card: { padding: 18, marginBottom: 14 },
  lead: { marginTop: 10, marginBottom: 4, fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 19, color: colors.textMuted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineSoft,
  },
  rowLabel: { flex: 1, fontFamily: fonts.sans, fontSize: 12.5, color: colors.textMuted },
  rowValue: { fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 1.2, textTransform: 'uppercase' },
  warn: {
    marginTop: 12,
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: colors.text,
    backgroundColor: alpha(colors.terracotta, 0.1),
    borderRadius: 10,
    padding: 12,
  },
  note: { marginTop: 10, fontFamily: fonts.sans, fontSize: 12, lineHeight: 18, color: colors.textFaint },
  action: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: alpha(colors.gold, 0.45),
    backgroundColor: alpha(colors.gold, 0.08),
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  actionText: {
    fontFamily: fonts.sansMedium,
    fontSize: 10.5,
    lineHeight: 15,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: colors.text,
    textAlign: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingTop: 14,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineSoft,
  },
  toggleText: { flex: 1 },
  toggleTitle: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.text },
  toggleNote: { marginTop: 4, fontFamily: fonts.sans, fontSize: 11.5, lineHeight: 17, color: colors.textFaint },
  switch: {
    width: 48,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glass,
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  switchOn: { borderColor: alpha(colors.gold, 0.6), backgroundColor: alpha(colors.gold, 0.14) },
  knob: { width: 20, height: 20, borderRadius: 999, backgroundColor: colors.textFaint },
  knobOn: { backgroundColor: colors.gold, alignSelf: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  chip: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glass,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipOn: { borderColor: alpha(colors.gold, 0.5), backgroundColor: alpha(colors.gold, 0.1) },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.8, color: colors.textMuted },
  danger: { marginTop: 8, alignItems: 'center', paddingVertical: 16 },
  dangerText: {
    fontFamily: fonts.sansMedium,
    fontSize: 10.5,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    color: colors.terracotta,
  },
});
