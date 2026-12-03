import React from 'react';
import { FlexWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { snapshotStatus, type SnapHabit, type Snapshot } from '../domain/snapshot';
import { isoDate } from '../domain/streak';

const GOLD = '#E5C185';
const SILVER = '#B7C1CC';
const TEXT = '#F3EEE6';
const MUTED = '#8F8B84';
const CARD = '#121214';
const INSET = '#1C1C20';
const EMPTY = '#2E2E34';
const RULE = '#232329';

export const NUDGE_ACTION = 'NUDGE';

/** The widget types colours as literals; snapshot colours are plain strings from Firestore. */
const col = (c: string) => c as ColorProp;

type Size = { width: number; height: number };

/**
 * Two layouts, not three. The old middle size listed nothing and left a band of empty card between
 * the streak and the footer; every size now shows the same thing, only more of it when there is room.
 */
function pick(size?: Size): 'small' | 'full' {
  const w = size?.width ?? 320;
  const h = size?.height ?? 110;
  return w < 180 || h < 90 ? 'small' : 'full';
}

/** How many habit lines fit without the card having to stretch to hold them. */
function capacity(size?: Size): number {
  const h = size?.height ?? 110;
  if (h >= 220) return 5;
  if (h >= 160) return 4;
  return 3;
}

function Dot({ on, color, size = 8 }: { on: boolean; color: string; size?: number }) {
  return (
    <FlexWidget
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: on ? col(color) : EMPTY,
      }}
    />
  );
}

/** A filled pip per finished habit, a hollow one per habit still open. */
function Pips({ rows, who, color, max = 6 }: { rows: SnapHabit[]; who: 'mine' | 'theirs'; color: string; max?: number }) {
  const mine = who === 'mine';
  const list = rows.filter((r) => (mine ? r.mineRequired : r.theirsRequired)).slice(0, max);
  if (list.length === 0) {
    return <TextWidget text="—" style={{ fontSize: 11, color: MUTED }} />;
  }
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
      {list.map((r) => {
        const done = (mine ? r.mine : r.theirs) >= r.target;
        const started = (mine ? r.mine : r.theirs) > 0;
        return (
          <FlexWidget
            key={r.id}
            style={{
              width: 9,
              height: 9,
              borderRadius: 5,
              marginRight: 5,
              backgroundColor: done ? col(color) : started ? INSET : EMPTY,
            }}
          />
        );
      })}
    </FlexWidget>
  );
}

/**
 * The streak reads as one line — "3 DAYS TOGETHER" — instead of a large numeral stacked over a
 * caption. It costs half the height and stops the number floating alone in the corner.
 */
function Streak({ snap, accent }: { snap: Snapshot | null; accent: string }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center' }}>
      <TextWidget
        text={snap ? String(snap.streak) : '–'}
        style={{ fontSize: 26, color: col(accent), fontWeight: '300' }}
      />
      <TextWidget
        text={snap?.streak === 1 ? 'DAY TOGETHER' : 'DAYS TOGETHER'}
        style={{ fontSize: 9, color: MUTED, letterSpacing: 1.4, marginLeft: 8 }}
        maxLines={1}
      />
    </FlexWidget>
  );
}

function NudgeButton({ label }: { label: string }) {
  return (
    <FlexWidget
      clickAction={NUDGE_ACTION}
      style={{
        backgroundColor: INSET,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <TextWidget text={label} style={{ fontSize: 10, color: GOLD, letterSpacing: 1.4 }} maxLines={1} />
    </FlexWidget>
  );
}

/**
 * Content is packed from the top. `space-between` used to spread three blocks across whatever height
 * the launcher gave the widget, which is what made a half-empty card look broken rather than roomy.
 */
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: CARD,
        borderRadius: 22,
        paddingHorizontal: 12,
        paddingVertical: 11,
        flexDirection: 'column',
        justifyContent: 'flex-start',
      }}
    >
      {children}
    </FlexWidget>
  );
}

function Rule() {
  return <FlexWidget style={{ width: 'match_parent', height: 1, backgroundColor: RULE, marginTop: 9, marginBottom: 8 }} />;
}

/** One habit: your dot, the name, a count when it is a counted habit, their dot. */
function HabitLine({ h, snap }: { h: SnapHabit; snap: Snapshot }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginBottom: 6 }}>
      <Dot on={h.mineRequired && h.mine >= h.target} color={snap.myColor} />
      <FlexWidget style={{ flex: 1, marginLeft: 8, marginRight: 8 }}>
        <TextWidget text={h.title} style={{ fontSize: 12, color: TEXT }} maxLines={1} />
      </FlexWidget>
      {h.kind === 'count' ? (
        <TextWidget text={`${h.mine}/${h.target}`} style={{ fontSize: 10, color: MUTED, marginRight: 8 }} maxLines={1} />
      ) : null}
      <Dot on={h.theirsRequired && h.theirs >= h.target} color={snap.partnerColor} />
    </FlexWidget>
  );
}

/**
 * Home-screen widget. Small: the streak and two rows of pips. Everything larger: the streak, a nudge,
 * and today's habits with a dot each side — yours on the left, theirs on the right.
 */
export function TogethrWidget({ snap, size }: { snap: Snapshot | null; size?: Size }) {
  const layout = pick(size);
  const stale = !!snap && snap.date !== isoDate();
  const accent = snap?.atRest ? SILVER : GOLD;

  if (!snap) {
    return (
      <Shell>
        <TextWidget text="TOGETHR" style={{ fontSize: 10, color: col(accent), letterSpacing: 3 }} />
        <TextWidget
          text="Open the app to connect with your partner"
          style={{ fontSize: 12, color: MUTED, marginTop: 8 }}
          maxLines={3}
        />
      </Shell>
    );
  }

  if (!snap.partnerName) {
    return (
      <Shell>
        <Streak snap={snap} accent={accent} />
        <Rule />
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          <FlexWidget style={{ flex: 1 }}>
            <Pips rows={snap.habits} who="mine" color={snap.myColor} />
          </FlexWidget>
          <TextWidget text={`${snap.myDone}/${snap.myTotal}`} style={{ fontSize: 11, color: MUTED }} />
        </FlexWidget>
        <TextWidget
          text={snap.code ? `Waiting for your partner · ${snap.code}` : 'Waiting for your partner'}
          style={{ fontSize: 11, color: MUTED, marginTop: 8 }}
          maxLines={1}
        />
      </Shell>
    );
  }

  if (stale) {
    return (
      <Shell>
        <Streak snap={snap} accent={accent} />
        <Rule />
        <TextWidget text="A new day. Open Togethr." style={{ fontSize: 12, color: TEXT }} maxLines={2} />
      </Shell>
    );
  }

  const status = snapshotStatus(snap);

  if (layout === 'small') {
    return (
      <Shell>
        <Streak snap={snap} accent={accent} />
        <Rule />
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginBottom: 6 }}>
          <Dot on={snap.myDone >= snap.myTotal} color={snap.myColor} size={7} />
          <FlexWidget style={{ flex: 1, marginLeft: 8 }}>
            <Pips rows={snap.habits} who="mine" color={snap.myColor} max={5} />
          </FlexWidget>
        </FlexWidget>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
          <Dot on={snap.partnerDone >= snap.partnerTotal} color={snap.partnerColor} size={7} />
          <FlexWidget style={{ flex: 1, marginLeft: 8 }}>
            <Pips rows={snap.habits} who="theirs" color={snap.partnerColor} max={5} />
          </FlexWidget>
        </FlexWidget>
      </Shell>
    );
  }

  const rows = snap.habits.slice(0, capacity(size));
  const hidden = snap.habits.length - rows.length;
  const behind = snap.partnerDone < snap.partnerTotal;

  return (
    <Shell>
      <FlexWidget
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 'match_parent' }}
      >
        <Streak snap={snap} accent={accent} />
        <NudgeButton label={behind ? 'NUDGE' : 'PULSE'} />
      </FlexWidget>

      <Rule />

      {rows.map((h) => (
        <HabitLine key={h.id} h={h} snap={snap} />
      ))}

      <FlexWidget
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 'match_parent', marginTop: 2 }}
      >
        <TextWidget text={status} style={{ fontSize: 10, color: col(accent) }} maxLines={1} />
        <TextWidget
          text={hidden > 0 ? `+${hidden} more` : `${snap.myDone}/${snap.myTotal} · ${snap.partnerDone}/${snap.partnerTotal}`}
          style={{ fontSize: 10, color: MUTED }}
          maxLines={1}
        />
      </FlexWidget>
    </Shell>
  );
}
