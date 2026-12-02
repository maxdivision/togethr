import React, { useEffect, useRef, useState } from 'react';
import {
  BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Backdrop, GlassCard, Micro } from '../components/primitives';
import type { Backend } from '../domain/models';
import * as feel from '../lib/haptics';
import { alpha, colors, fonts } from '../theme/tokens';

function Shell({ children, onBack }: { children: React.ReactNode; onBack?: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <Backdrop />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24,
            paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24,
          }}
        >
          <Text style={styles.wordmark}>TOGETHR</Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
      {onBack && (
        <Pressable
          onPress={onBack}
          hitSlop={14}
          style={[styles.back, { top: insets.top + 14 }]}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Text style={styles.backText}>‹  Back</Text>
        </Pressable>
      )}
    </View>
  );
}

function Button({
  label, onPress, busy, ghost,
}: { label: string; onPress: () => void; busy?: boolean; ghost?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => [styles.btn, ghost && styles.btnGhost, pressed && { opacity: 0.7 }, busy && { opacity: 0.5 }]}
    >
      <Text style={[styles.btnText, ghost && { color: colors.textMuted }]}>{busy ? 'One moment…' : label}</Text>
    </Pressable>
  );
}

export function MessageScreen({
  title, body, action,
}: { title: string; body: string; action?: { label: string; onPress: () => void } }) {
  return (
    <Shell>
      <GlassCard style={styles.card}>
        <Text style={styles.h}>{title}</Text>
        <Text style={styles.p}>{body}</Text>
        {action && <Button label={action.label} onPress={action.onPress} />}
      </GlassCard>
    </Shell>
  );
}

/** Six digit boxes backed by one invisible input, so paste, autofill and the number pad all work. */
function CodeInput({
  value, onChange, onComplete, invalid, autoFocus,
}: {
  value: string; onChange: (v: string) => void; onComplete: (v: string) => void; invalid: boolean; autoFocus?: boolean;
}) {
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const cells = Array.from({ length: 6 }, (_, i) => value[i] ?? '');
  const active = Math.min(value.length, 5);

  return (
    <Pressable onPress={() => ref.current?.focus()} accessible={false}>
      <View style={styles.cells}>
        {cells.map((c, i) => (
          <View
            key={i}
            style={[
              styles.cell,
              focused && i === active && styles.cellActive,
              invalid && styles.cellInvalid,
              i === 2 && { marginRight: 14 },
            ]}
          >
            <Text style={styles.cellText}>{c}</Text>
          </View>
        ))}
      </View>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={(t) => {
          const v = t.replace(/\D/g, '').slice(0, 6);
          onChange(v);
          if (v.length === 6) onComplete(v);
        }}
        keyboardType="number-pad"
        maxLength={12}
        autoFocus={autoFocus}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        textContentType="oneTimeCode"
        autoComplete="off"
        caretHidden
        style={styles.codeHidden}
        accessibilityLabel="Partner's 6-digit code"
      />
    </Pressable>
  );
}

type Step = 'welcome' | 'create' | 'join';

export function PairingScreen({ backend }: { backend: Backend }) {
  const [step, setStep] = useState<Step>('welcome');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const codeRef = useRef(code);
  codeRef.current = code;

  useEffect(() => {
    if (step === 'welcome') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep('welcome');
      setError('');
      setCode('');
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const go = (s: Step) => {
    setStep(s);
    setError('');
    setCode('');
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      return true;
    } catch (e) {
      feel.soft();
      setError(e instanceof Error ? e.message : 'Something went wrong');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const needName = () => {
    if (name.trim()) return false;
    setError('Tell us your name first, so your partner sees who you are.');
    nameRef.current?.focus();
    return true;
  };

  const create = () => {
    if (needName()) return;
    run(() => backend.createPair(name.trim()));
  };
  const join = (c = codeRef.current) => {
    if (needName()) return;
    if (c.length !== 6) return setError('Enter all 6 digits of your partner’s code.');
    run(() => backend.joinPair(c, name.trim())).then((ok) => ok || setCode(''));
  };

  if (step === 'welcome') {
    return (
      <Shell>
        <Text style={styles.tag}>Two people. One streak.</Text>
        <GlassCard style={styles.card}>
          <Text style={styles.p}>
            Build habits together. You each close your own, and the streak only grows when both of you do.
          </Text>
          <Button label="Start a new streak" onPress={() => go('create')} />
          <Button label="I have a partner’s code" ghost onPress={() => go('join')} />
        </GlassCard>
      </Shell>
    );
  }

  return (
    <Shell onBack={() => go('welcome')}>
      <GlassCard style={styles.card}>
        <Text style={styles.h}>{step === 'create' ? 'What should we call you?' : 'Join your partner'}</Text>
        <Micro>Your name</Micro>
        <TextInput
          ref={nameRef}
          value={name}
          onChangeText={(t) => { setName(t); if (error) setError(''); }}
          placeholder="e.g. Luka"
          placeholderTextColor={colors.textFaint}
          maxLength={16}
          autoCapitalize="words"
          autoCorrect={false}
          autoFocus={step === 'create'}
          returnKeyType={step === 'create' ? 'done' : 'next'}
          onSubmitEditing={step === 'create' ? create : undefined}
          style={styles.input}
          accessibilityLabel="Your name"
        />
        {step === 'create' ? (
          <Button label="Get my code" busy={busy} onPress={create} />
        ) : (
          <>
            <Micro>Partner’s 6-digit code</Micro>
            <View style={{ height: 10 }} />
            <CodeInput
              value={code}
              onChange={(v) => { setCode(v); if (error) setError(''); }}
              onComplete={(v) => name.trim() && join(v)}
              invalid={!!error && code.length === 6}
              autoFocus={false}
            />
            <View style={{ height: 18 }} />
            <Button label="Connect" busy={busy} onPress={() => join()} />
          </>
        )}
        {!!error && <Text style={styles.err} accessibilityLiveRegion="polite">{error}</Text>}
      </GlassCard>
    </Shell>
  );
}

export function WaitingScreen({ code, name, onCancel }: { code: string; name: string; onCancel: () => void }) {
  const pretty = `${code.slice(0, 3)} ${code.slice(3)}`;
  const [pulse, setPulse] = useState(0.55);
  useEffect(() => {
    const id = setInterval(() => setPulse((p) => (p > 0.9 ? 0.55 : p + 0.07)), 90);
    return () => clearInterval(id);
  }, []);

  const share = async () => {
    try {
      await Share.share({ message: `Join me on Togethr. Our code: ${pretty}` });
    } catch {
      /* dismissed */
    }
  };

  return (
    <Shell>
      <GlassCard style={styles.card}>
        <Micro>Welcome, {name}</Micro>
        <Text style={styles.h}>Send this code to your partner</Text>
        <Text style={styles.bigCode} accessibilityLabel={`Code ${code.split('').join(' ')}`}>{pretty}</Text>
        <Button label="Share code" onPress={share} />
        <View style={styles.waitRow}>
          <View style={[styles.waitDot, { opacity: pulse }]} />
          <Text style={styles.waitText}>Waiting for your partner to join…</Text>
        </View>
        <Text style={styles.p}>They open Togethr, tap “I have a partner’s code”, and enter it. This screen continues on its own.</Text>
        <Button label="Cancel" ghost onPress={onCancel} />
      </GlassCard>
    </Shell>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.bg, overflow: 'hidden' },
  wordmark: { fontFamily: fonts.display, fontSize: 30, letterSpacing: 8, color: colors.text, textAlign: 'center' },
  tag: { fontFamily: fonts.displayItalic, fontSize: 20, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
  back: { position: 'absolute', left: 20, paddingVertical: 6 },
  backText: { fontFamily: fonts.sans, fontSize: 13, letterSpacing: 1, color: colors.textMuted },
  card: { padding: 22, marginTop: 32 },
  h: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, color: colors.text, marginBottom: 16 },
  p: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 20, color: colors.textMuted, marginBottom: 18 },
  input: {
    marginTop: 8, marginBottom: 20, height: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.hairline,
    backgroundColor: colors.glass, paddingHorizontal: 16, color: colors.text, fontFamily: fonts.sans, fontSize: 16,
  },
  cells: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  cell: {
    width: 40, height: 56, borderRadius: 12, borderWidth: 1, borderColor: colors.hairline,
    backgroundColor: colors.glass, alignItems: 'center', justifyContent: 'center',
  },
  cellActive: { borderColor: alpha(colors.gold, 0.8), backgroundColor: alpha(colors.gold, 0.06) },
  cellInvalid: { borderColor: alpha(colors.terracotta, 0.8) },
  cellText: { fontFamily: fonts.displayLight, fontSize: 28, color: colors.text, fontVariant: ['lining-nums'] },
  codeHidden: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.015, color: 'transparent' },
  bigCode: {
    fontFamily: fonts.displayLight, fontSize: 52, letterSpacing: 6, color: colors.gold, textAlign: 'center',
    marginVertical: 14, fontVariant: ['lining-nums'],
  },
  waitRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginVertical: 22 },
  waitDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.gold },
  waitText: { fontFamily: fonts.sans, fontSize: 12.5, color: colors.textMuted },
  btn: {
    height: 52, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginTop: 8,
    borderWidth: 1, borderColor: alpha(colors.gold, 0.5), backgroundColor: alpha(colors.gold, 0.08),
  },
  btnGhost: { borderColor: colors.hairline, backgroundColor: 'transparent' },
  btnText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 3, textTransform: 'uppercase', color: colors.text },
  err: { marginTop: 16, fontFamily: fonts.sans, fontSize: 12.5, lineHeight: 18, color: colors.terracotta, textAlign: 'center' },
});
