import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Line, RadialGradient, Stop } from 'react-native-svg';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import * as feel from '../lib/haptics';
import { Overlay } from './Overlay';
import { Micro } from './primitives';
import type { Prompt } from '../data/content';
import { alpha, colors, fonts } from '../theme/tokens';

export type EnvelopeData = { id: number; day: number; prompt: Prompt };

const SEAL = 96;
const INK = 'rgba(14,14,16,0.55)'; // what is pressed into warm wax: the card showing through

/**
 * The seal carries the app's own mark — two rings that overlap — pressed into the wax. It used to
 * carry a letter D, left over from when this was called Duo.
 */
function WaxSeal() {
  const c = SEAL / 2;
  const r = SEAL * 0.175;
  const off = r * 0.556;
  const stroke = r * 0.215;
  return (
    <Svg width={SEAL} height={SEAL}>
      <Defs>
        <RadialGradient id="wax" cx={c * 0.78} cy={c * 0.7} r={SEAL * 0.78} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#F1D9A8" />
          <Stop offset="0.55" stopColor={colors.gold} />
          <Stop offset="1" stopColor="#A98648" />
        </RadialGradient>
      </Defs>
      <Circle cx={c} cy={c} r={SEAL * 0.456} fill="url(#wax)" />
      <Circle cx={c} cy={c} r={SEAL * 0.372} fill="none" stroke="rgba(14,14,16,0.3)" strokeWidth={1} />
      <Circle cx={c} cy={c} r={SEAL * 0.33} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth={0.8} />
      <Circle cx={c - off} cy={c} r={r} fill="none" stroke={INK} strokeWidth={stroke} />
      <Circle cx={c + off} cy={c} r={r} fill="none" stroke={INK} strokeWidth={stroke} />
    </Svg>
  );
}

/** The two folds of an envelope flap, meeting behind the seal. */
function Flap({ w, h, apex }: { w: number; h: number; apex: number }) {
  const line = alpha(colors.gold, 0.16);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Line x1={0} y1={0} x2={w / 2} y2={apex} stroke={line} strokeWidth={1} />
      <Line x1={w} y1={0} x2={w / 2} y2={apex} stroke={line} strokeWidth={1} />
    </Svg>
  );
}

/** A card that flips open to show one thing to do or ask each other. */
export function MysteryEnvelope({ data, onClose }: { data: EnvelopeData | null; onClose: () => void }) {
  const last = useRef<EnvelopeData | null>(data);
  if (data) last.current = data;
  const d = data ?? last.current;

  const { width, height } = useWindowDimensions();
  // The card follows the screen: at 288 fixed it overhung the overlay on a 320px phone.
  const W = Math.round(Math.min(300, Math.max(240, width - 56)));
  const H = Math.round(Math.min(W * 1.35, Math.max(320, height - 190)));
  const iw = W - 20;
  const ih = H - 20;
  const apex = Math.round(ih * 0.44);

  const [flipped, setFlipped] = useState(false);
  const flip = useSharedValue(0);
  const lift = useSharedValue(0);

  // Every new envelope starts sealed. Keyed on the modal id, NOT the data object (a new object every render).
  const id = data?.id;
  useEffect(() => {
    if (id != null) {
      setFlipped(false);
      flip.value = 0;
      lift.value = 0;
    }
  }, [id, flip, lift]);

  const open = () => {
    if (flipped) return;
    setFlipped(true);
    feel.heartbeat();
    lift.value = withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.cubic) });
    flip.value = withTiming(1, { duration: 1500, easing: Easing.bezier(0.45, 0, 0.2, 1) });
    setTimeout(() => feel.success(), 1100);
  };

  const front = useAnimatedStyle(() => ({
    transform: [{ perspective: 1400 }, { rotateY: `${flip.value * 180}deg` }, { scale: 1 + 0.04 * Math.sin(Math.PI * lift.value) }],
  }));
  const back = useAnimatedStyle(() => ({
    transform: [{ perspective: 1400 }, { rotateY: `${180 + flip.value * 180}deg` }, { scale: 1 + 0.04 * Math.sin(Math.PI * lift.value) }],
  }));

  return (
    <Overlay visible={!!data} onClose={flipped ? onClose : () => {}}>
      <View style={{ alignItems: 'center' }} pointerEvents="box-none">
        <Pressable onPress={open} style={{ width: W, height: H }} accessibilityLabel="Open the card">
          {/* front: sealed */}
          <Animated.View style={[styles.face, { zIndex: flipped ? 0 : 2 }, front]} pointerEvents={flipped ? 'none' : 'auto'}>
            <View style={styles.inner}>
              <Flap w={iw} h={ih} apex={apex} />

              <View style={styles.top}>
                <Micro color={colors.gold} style={{ letterSpacing: 3.4 }}>
                  A card for you two
                </Micro>
              </View>

              <View style={[styles.sealSlot, { top: apex - SEAL / 2 }]} pointerEvents="none">
                <WaxSeal />
              </View>

              <View style={styles.bottom}>
                <Text style={styles.dayLine}>Day {d?.day}</Text>
                <View style={styles.rule} />
                <Micro color={colors.textFaint} style={{ letterSpacing: 3 }}>
                  Tap to open
                </Micro>
              </View>
            </View>
          </Animated.View>

          {/* back: the prompt */}
          <Animated.View style={[styles.face, { zIndex: flipped ? 2 : 0 }, back]} pointerEvents={flipped ? 'auto' : 'none'}>
            <View style={[styles.inner, styles.innerBack]}>
              <Micro color={colors.gold} style={{ letterSpacing: 3.4 }}>
                {d?.prompt.kind}
              </Micro>
              <View style={styles.ruleWide} />
              <Text
                style={styles.prompt}
                numberOfLines={6}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                allowFontScaling={false}
              >
                {d?.prompt.text}
              </Text>
              <View style={styles.ruleWide} />
              <Pressable onPress={onClose} hitSlop={12}>
                <Micro color={colors.textMuted} style={{ letterSpacing: 3 }}>
                  Keep for tonight
                </Micro>
              </Pressable>
            </View>
          </Animated.View>
        </Pressable>
      </View>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  face: {
    ...StyleSheet.absoluteFill,
    borderRadius: 28,
    backgroundColor: '#17171A',
    borderWidth: 1,
    borderColor: alpha(colors.gold, 0.32),
    backfaceVisibility: 'hidden',
    overflow: 'hidden',
  },
  inner: {
    flex: 1,
    margin: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: alpha(colors.gold, 0.14),
    overflow: 'hidden',
  },
  // The back is a plain reading surface: no flap, no fixed slots, just centred type.
  innerBack: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 26,
  },
  top: { position: 'absolute', top: 24, left: 0, right: 0, alignItems: 'center' },
  sealSlot: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bottom: { position: 'absolute', bottom: 26, left: 0, right: 0, alignItems: 'center' },
  dayLine: {
    fontFamily: fonts.displayItalic,
    fontSize: 22,
    color: colors.text,
    fontVariant: ['lining-nums'],
  },
  rule: { width: 22, height: 1, backgroundColor: alpha(colors.gold, 0.35), marginVertical: 14 },
  ruleWide: { width: 28, height: 1, backgroundColor: alpha(colors.gold, 0.4), marginVertical: 24 },
  prompt: {
    alignSelf: 'stretch',
    fontFamily: fonts.display,
    fontSize: 25,
    lineHeight: 32,
    textAlign: 'center',
    color: colors.text,
  },
});
