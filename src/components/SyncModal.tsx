import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, Polygon, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Overlay } from './Overlay';
import { GlassCard, Micro } from './primitives';
import { alpha, colors, fonts } from '../theme/tokens';

export type SyncData = { minutes: number; habit: string };

function Aura() {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withRepeat(withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [p]);
  const s = useAnimatedStyle(() => ({
    opacity: 0.6 + 0.4 * p.value,
    transform: [{ scale: 0.95 + 0.1 * p.value }],
  }));
  return (
    <Animated.View style={[styles.aura, s]} pointerEvents="none">
      <Svg width={460} height={460}>
        <Defs>
          <RadialGradient id="syncAura" cx={230} cy={230} r={230} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={colors.gold} stopOpacity={0.34} />
            <Stop offset="0.5" stopColor={colors.gold} stopOpacity={0.1} />
            <Stop offset="1" stopColor={colors.gold} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={230} cy={230} r={230} fill="url(#syncAura)" />
      </Svg>
    </Animated.View>
  );
}

function Star({ size = 20 }: { size?: number }) {
  const c = size / 2;
  const k = size / 2;
  const pts = `${c},0 ${c + k * 0.22},${c - k * 0.22} ${size},${c} ${c + k * 0.22},${c + k * 0.22} ${c},${size} ${c - k * 0.22},${c + k * 0.22} 0,${c} ${c - k * 0.22},${c - k * 0.22}`;
  return (
    <Svg width={size} height={size}>
      <Polygon points={pts} fill={colors.gold} />
    </Svg>
  );
}

/** "One minute between you." — the gap reads better as its own sentence than as a clause. */
function gap(minutes: number): string {
  const n = Math.max(0, Math.round(minutes));
  if (n === 0) return 'Within the same minute';
  if (n === 1) return 'One minute between you';
  return `${n} minutes between you`;
}

/** Shown when both of you closed the same shared habit at nearly the same time. */
export function SyncModal({ data, onClose }: { data: SyncData | null; onClose: () => void }) {
  const last = useRef<SyncData | null>(data);
  if (data) last.current = data;
  const d = data ?? last.current;
  const { width } = useWindowDimensions();

  // The headline is the widest thing here; the card follows the screen so it never has to wrap.
  const cardWidth = Math.min(320, Math.max(248, width - 56));

  return (
    <Overlay visible={!!data} onClose={onClose}>
      <View style={styles.wrap} pointerEvents="box-none">
        <Aura />
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
          <GlassCard strong style={[styles.card, { width: cardWidth }]} radius={30}>
            <Star />
            {!!d?.habit && (
              <Micro color={colors.textMuted} style={styles.eyebrow} numberOfLines={1}>
                {d.habit}
              </Micro>
            )}
            <Text
              style={styles.title}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
              allowFontScaling={false}
            >
              Same hour
            </Text>
            <View style={styles.rule} />
            <Text style={styles.body}>{gap(d?.minutes ?? 0)}</Text>
          </GlassCard>
        </Pressable>
      </View>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  aura: { position: 'absolute', width: 460, height: 460 },
  card: {
    paddingTop: 28,
    paddingBottom: 30,
    paddingHorizontal: 24,
    alignItems: 'center',
    borderColor: alpha(colors.gold, 0.28),
    backgroundColor: 'rgba(24,24,27,0.95)',
  },
  // The habit sits above the headline: it names what this is about before the moment lands.
  eyebrow: { marginTop: 14 },
  title: {
    marginTop: 6,
    alignSelf: 'stretch',
    textAlign: 'center',
    fontFamily: fonts.display,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: 3,
    textTransform: 'uppercase',
    color: colors.gold,
  },
  rule: { width: 28, height: 1, backgroundColor: alpha(colors.gold, 0.4), marginVertical: 18 },
  body: {
    fontFamily: fonts.displayItalic,
    fontSize: 19,
    lineHeight: 25,
    textAlign: 'center',
    color: colors.text,
    fontVariant: ['lining-nums'],
  },
});
