import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassCard, Micro } from '../components/primitives';
import { ensurePush, exactAlarmState, requestExactAlarms, scheduledCount, type ExactAlarmState, type PushState } from '../lib/push';
import {
  getEveningCheck,
  getExactTiming,
  sendTestReminder,
  setEveningCheck,
  setExactTiming,
  syncReminders,
} from '../lib/reminders';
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
 * Everything about whether notifications actually work on this phone, in one place, because
 * "they do not arrive" has four different causes and guessing between them wastes days.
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
  const [saved, setSaved] = useState<'unknown' | 'yes' | 'no'>('unknown');
  const [scheduled, setScheduled] = useState(0);
  const [evening, setEvening] = useState<string | null>(null);
  const [exact, setExact] = useState(true);
  const [alarms, setAlarms] = useState<ExactAlarmState | null>(null);
  const [report, setReport] = useState<PushReport | null>(backend.lastPushReport());
  const [busy, setBusy] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const [testProblem, setTestProblem] = useState<string | null>(null);
  const [tokens, setTokens] = useState<{ mine: boolean; partner: boolean } | null>(null);
  const [nudgeResult, setNudgeResult] = useState<PushReport | null>(null);
  const [nudging, setNudging] = useState(false);

  const refresh = useCallback(
    async (ask: boolean) => {
      setBusy(true);
      const state = await ensurePush(ask);
      setPush(state);
      if (state.token) {
        try {
          await backend.setPushToken(state.token);
          setSaved('yes');
        } catch {
          setSaved('no');
        }
      } else setSaved('no');
      setScheduled(await scheduledCount());
      setEvening(await getEveningCheck());
      setExact(await getExactTiming());
      setAlarms(await exactAlarmState());
      setReport(backend.lastPushReport());
      try {
        setTokens(await backend.pushStatus());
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

  const changeExact = async (on: boolean) => {
    await setExactTiming(on);
    setExact(on);
    setScheduled(await syncReminders(habits, myUid, partnerUid));
  };

  const changeEvening = async (time: string | null) => {
    await setEveningCheck(time);
    setEvening(time);
    setScheduled(await syncReminders(habits, myUid, partnerUid));
  };

  const reminderTimes = habits.flatMap((h) => h.reminders);

  return (
    <View style={styles.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}
      >
        <View style={styles.head}>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Micro>Close</Micro>
          </Pressable>
          <Micro color={colors.text}>Notifications</Micro>
          <Pressable onPress={() => refresh(true)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Check again">
            <Micro color={colors.gold}>{busy ? '…' : 'Check'}</Micro>
          </Pressable>
        </View>

        <GlassCard style={styles.card}>
          <Micro>Reminders on this phone</Micro>
          <Text style={styles.lead}>
            {scheduled > 0
              ? `${scheduled} scheduled. These are held by Android itself, so they arrive with the app closed.`
              : reminderTimes.length === 0
                ? 'No habit has a reminder time yet. Open a habit, tap Edit plan and add one.'
                : 'Your plan has reminder times but none are scheduled. Permission is probably off.'}
          </Text>
          <Row label="Permission" value={permissionLabel(push)} ok={push?.permission === 'granted'} />
          <Row label="Scheduled" value={String(scheduled)} ok={scheduled > 0} />
          {alarms?.relevant ? (
            <Row label="Exact alarms" value={alarms.granted ? 'allowed' : 'not allowed'} ok={alarms.granted} />
          ) : null}

          {alarms?.relevant && !alarms.granted ? (
            <>
              <Text style={styles.problem}>
                Android 14 and later switch this off for new apps. Without it your reminders are delivered “at an
                approximate time”, which on a sleeping phone can mean hours late or not until you unlock it. This is
                the usual reason a reminder never arrives.
              </Text>
              <Pressable
                onPress={async () => {
                  const next = await requestExactAlarms();
                  setAlarms(next);
                  setScheduled(await syncReminders(habits, myUid, partnerUid));
                }}
                style={styles.action}
                accessibilityRole="button"
              >
                <Text style={styles.actionText}>
                  {alarms.canAskAgain ? 'Allow exact alarms' : 'Open alarm settings'}
                </Text>
              </Pressable>
            </>
          ) : null}

          <View style={styles.toggleRow}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.toggleTitle}>Exact timing</Text>
              <Text style={styles.toggleNote}>
                Android delays reminders to save battery. This makes them arrive on the minute, and puts an
                alarm icon in the status bar until each one fires.
              </Text>
            </View>
            <Pressable
              onPress={() => changeExact(!exact)}
              style={[styles.switch, exact && styles.switchOn]}
              accessibilityRole="switch"
              accessibilityState={{ checked: exact }}
              accessibilityLabel="Exact timing"
            >
              <View style={[styles.knob, exact && styles.knobOn]} />
            </Pressable>
          </View>

          <Pressable
            onPress={async () => {
              const result = await sendTestReminder();
              setTestSent(result.ok);
              setTestProblem(result.problem);
              if (!result.ok) await refresh(true);
              setScheduled(await scheduledCount());
            }}
            style={styles.action}
            accessibilityRole="button"
          >
            <Text style={styles.actionText}>{testSent ? 'Sent · arrives in 8 seconds' : 'Send a test reminder'}</Text>
          </Pressable>
          {testSent ? <Text style={styles.note}>Close the app now. It should still arrive.</Text> : null}
          {testProblem ? <Text style={styles.problem}>{testProblem}</Text> : null}
        </GlassCard>

        <GlassCard style={styles.card}>
          <Micro>{partnerUid ? `${partnerName}'s actions reaching you` : 'Reaching you from your partner'}</Micro>
          {!partnerUid ? (
            <Text style={styles.lead}>
              Nobody has joined with your code yet, so there is nothing to deliver. Your own reminders above work
              regardless.
            </Text>
          ) : null}
          <Text style={styles.lead}>
            A nudge or a finished habit travels through Expo&apos;s push service to your phone. This part needs the
            Expo project to hold an FCM key.
          </Text>
          <Row label="Permission" value={permissionLabel(push)} ok={push?.permission === 'granted'} />
          <Row label="This phone&apos;s token" value={push?.token ? 'received' : 'missing'} ok={!!push?.token} />
          <Row
            label="Saved for your partner"
            value={saved === 'yes' ? 'yes' : saved === 'no' ? 'no' : '…'}
            ok={saved === 'yes'}
          />
          {partnerUid ? (
            <Row
              label={`${partnerName}'s phone registered`}
              value={tokens ? (tokens.partner ? 'yes' : 'not yet') : '…'}
              ok={tokens ? tokens.partner : undefined}
            />
          ) : null}
          <Row
            label="Last push this phone sent"
            value={report ? (report.ok ? 'accepted' : 'failed') : 'none yet'}
            ok={report ? report.ok : undefined}
          />

          {push?.error ? <Text style={styles.problem}>{push.error}</Text> : null}
          {report && !report.ok ? <Text style={styles.problem}>{report.detail}</Text> : null}

          {partnerUid ? (
            <>
              <Pressable
                onPress={async () => {
                  setNudging(true);
                  setNudgeResult(null);
                  const result = await backend.testPartnerPush();
                  setNudgeResult(result);
                  setReport(backend.lastPushReport());
                  setNudging(false);
                }}
                disabled={nudging}
                style={[styles.action, nudging && { opacity: 0.5 }]}
                accessibilityRole="button"
              >
                <Text style={styles.actionText}>{nudging ? 'Sending…' : `Send a test nudge to ${partnerName}`}</Text>
              </Pressable>
              {nudgeResult ? (
                <Text style={nudgeResult.ok ? styles.note : styles.problem}>
                  {nudgeResult.ok
                    ? `Accepted by the push service. It should be on ${partnerName}'s phone now; if it is not, their phone blocked it.`
                    : nudgeResult.detail}
                </Text>
              ) : null}
            </>
          ) : null}

          {push?.permission === 'denied' ? (
            <Pressable onPress={() => Linking.openSettings()} style={styles.action} accessibilityRole="button">
              <Text style={styles.actionText}>Open Android settings</Text>
            </Pressable>
          ) : null}
        </GlassCard>

        <GlassCard style={styles.card}>
          <Micro>Evening check</Micro>
          <Text style={styles.lead}>One quiet reminder if the day is still open. Only on this phone.</Text>
          <View style={styles.chips}>
            <Chip label="Off" active={!evening} onPress={() => changeEvening(null)} />
            {EVENING_TIMES.map((t) => (
              <Chip key={t} label={t} active={evening === t} onPress={() => changeEvening(t)} />
            ))}
          </View>
        </GlassCard>

        <Pressable onPress={onDisconnect} style={styles.danger} accessibilityRole="button">
          <Text style={styles.dangerText}>Disconnect from {partnerName}</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function permissionLabel(p: PushState | null): string {
  if (!p) return '…';
  if (!p.supported) return 'not on web';
  return p.permission;
}

function Row({ label, value, ok }: { label: string; value: string; ok?: boolean }) {
  const tint = ok === undefined ? colors.textMuted : ok ? colors.sage : colors.terracotta;
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, { color: tint }]}>{value}</Text>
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
  lead: { marginTop: 10, marginBottom: 6, fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 19, color: colors.textMuted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineSoft,
  },
  rowLabel: { fontFamily: fonts.sans, fontSize: 12.5, color: colors.textMuted },
  rowValue: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  problem: {
    marginTop: 12,
    fontFamily: fonts.sans,
    fontSize: 12,
    lineHeight: 18,
    color: colors.text,
    backgroundColor: alpha(colors.terracotta, 0.1),
    borderRadius: 10,
    padding: 12,
  },
  action: {
    marginTop: 16,
    borderWidth: 1,
    borderColor: alpha(colors.gold, 0.45),
    backgroundColor: alpha(colors.gold, 0.08),
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
  },
  actionText: { fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 2.2, textTransform: 'uppercase', color: colors.text },
  note: { marginTop: 10, fontFamily: fonts.sans, fontSize: 12, color: colors.textFaint, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 14,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.hairlineSoft,
  },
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
  chip: {
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.glass,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipOn: { borderColor: alpha(colors.gold, 0.5), backgroundColor: alpha(colors.gold, 0.1) },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 1, color: colors.textMuted },
  danger: { marginTop: 10, alignItems: 'center', paddingVertical: 16 },
  dangerText: { fontFamily: fonts.sansMedium, fontSize: 10.5, letterSpacing: 2.4, textTransform: 'uppercase', color: colors.terracotta },
});
