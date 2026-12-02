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

export const NUDGE_ACTION = 'NUDGE';

/** The widget types colours as literals; snapshot colours are plain strings from Firestore. */
const col = (c: string) => c as ColorProp;

type Size = { width: number; height: number };

/** Three honest layouts instead of one stretched one. */
function pick(size?: Size): 'small' | 'medium' | 'large' {
  const w = size?.width ?? 320;
  const h = size?.height ?? 110;
  if (w < 180) return 'small';
  if (h >= 200) return 'large';
  return 'medium';
}

/** A filled pip per finished habit, a hollow one per habit still open. */
function Pips({ rows, who, color, max = 6 }: { rows: SnapHabit[]; who: 'mine' | 'theirs'; color: string; max?: number }) {
  const mine = who === 'mine';
  const list = rows.filter((r) => (mine ? r.mineRequired : r.theirsRequired)).slice(0, max);
  if (list.length === 0) {
    return <TextWidget text="—" style={{ fontSize: 12, color: MUTED }} />;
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
              width: 10,
              height: 10,
              borderRadius: 5,
              marginRight: 6,
              backgroundColor: done ? col(color) : started ? INSET : EMPTY,
            }}
          />
        );
      })}
    </FlexWidget>
  );
}

function PersonRow({
  name,
  done,
  total,
  color,
  rows,
  who,
  compact,
}: {
  name: string;
  done: number;
  total: number;
  color: string;
  rows: SnapHabit[];
  who: 'mine' | 'theirs';
  compact?: boolean;
}) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', marginTop: compact ? 6 : 8 }}>
      <FlexWidget style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: col(color), marginRight: 8 }} />
      {!compact ? (
        <TextWidget text={name} style={{ fontSize: 12, color: TEXT, width: 68 }} maxLines={1} />
      ) : null}
      <FlexWidget style={{ flex: 1 }}>
        <Pips rows={rows} who={who} color={color} />
      </FlexWidget>
      <TextWidget text={`${done}/${total}`} style={{ fontSize: 11, color: MUTED }} />
    </FlexWidget>
  );
}

function Streak({ snap, accent, big }: { snap: Snapshot | null; accent: string; big: boolean }) {
  return (
    <FlexWidget style={{ alignItems: 'flex-start', justifyContent: 'center' }}>
      <TextWidget
        text={snap ? String(snap.streak) : '–'}
        style={{ fontSize: big ? 46 : 34, color: col(accent), fontWeight: '300' }}
      />
      <TextWidget
        text={snap?.streak === 1 ? 'DAY TOGETHER' : 'DAYS TOGETHER'}
        style={{ fontSize: 9, color: MUTED, letterSpacing: 1.5 }}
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
        paddingHorizontal: 14,
        paddingVertical: 8,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <TextWidget text={label} style={{ fontSize: 10, color: GOLD, letterSpacing: 1.5 }} maxLines={1} />
    </FlexWidget>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: CARD,
        borderRadius: 24,
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      {children}
    </FlexWidget>
  );
}

/**
 * Home-screen widget. Small: the streak and two rows of pips. Medium: names, pips, status and a
 * nudge. Large: every habit of the day listed, with both of your pips side by side.
 */
export function TogethrWidget({ snap, size }: { snap: Snapshot | null; size?: Size }) {
  const layout = pick(size);
  const stale = !!snap && snap.date !== isoDate();
  const accent = snap?.atRest ? SILVER : GOLD;

  if (!snap) {
    return (
      <Shell>
        <TextWidget text="TOGETHR" style={{ fontSize: 10, color: col(accent), letterSpacing: 3 }} />
        <TextWidget text="Open the app to connect with your partner" style={{ fontSize: 13, color: MUTED }} maxLines={3} />
      </Shell>
    );
  }

  if (!snap.partnerName) {
    return (
      <Shell>
        <Streak snap={snap} accent={accent} big={layout !== 'small'} />
        <FlexWidget style={{ width: 'match_parent' }}>
          <PersonRow
            name={snap.myName}
            done={snap.myDone}
            total={snap.myTotal}
            color={snap.myColor}
            rows={snap.habits}
            who="mine"
            compact={layout === 'small'}
          />
          <TextWidget
            text={snap.code ? `Waiting for your partner · ${snap.code}` : 'Waiting for your partner'}
            style={{ fontSize: 11, color: MUTED, marginTop: 8 }}
            maxLines={1}
          />
        </FlexWidget>
      </Shell>
    );
  }

  if (stale) {
    return (
      <Shell>
        <TextWidget text="TOGETHR" style={{ fontSize: 10, color: col(accent), letterSpacing: 3 }} />
        <Streak snap={snap} accent={accent} big={layout !== 'small'} />
        <TextWidget text="A new day. Open Togethr." style={{ fontSize: 13, color: TEXT }} maxLines={2} />
      </Shell>
    );
  }

  const status = snapshotStatus(snap);

  if (layout === 'small') {
    return (
      <Shell>
        <Streak snap={snap} accent={accent} big={false} />
        <FlexWidget style={{ width: 'match_parent' }}>
          <PersonRow
            name={snap.myName}
            done={snap.myDone}
            total={snap.myTotal}
            color={snap.myColor}
            rows={snap.habits}
            who="mine"
            compact
          />
          <PersonRow
            name={snap.partnerName ?? ''}
            done={snap.partnerDone}
            total={snap.partnerTotal}
            color={snap.partnerColor}
            rows={snap.habits}
            who="theirs"
            compact
          />
        </FlexWidget>
      </Shell>
    );
  }

  if (layout === 'large') {
    return (
      <Shell>
        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 'match_parent' }}>
          <Streak snap={snap} accent={accent} big />
          <NudgeButton label={snap.partnerDone < snap.partnerTotal ? 'NUDGE' : 'PULSE'} />
        </FlexWidget>

        <FlexWidget style={{ width: 'match_parent', flex: 1, justifyContent: 'flex-start', marginTop: 12 }}>
          {snap.habits.slice(0, 6).map((h) => (
            <FlexWidget
              key={h.id}
              style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', marginBottom: 7 }}
            >
              <FlexWidget
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 5,
                  marginRight: 8,
                  backgroundColor: h.mineRequired && h.mine >= h.target ? col(snap.myColor) : EMPTY,
                }}
              />
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget text={h.title} style={{ fontSize: 12, color: TEXT }} maxLines={1} />
              </FlexWidget>
              <TextWidget
                text={h.kind === 'count' ? `${h.mine}/${h.target}` : ''}
                style={{ fontSize: 10, color: MUTED, marginRight: 8 }}
              />
              <FlexWidget
                style={{
                  width: 9,
                  height: 9,
                  borderRadius: 5,
                  backgroundColor: h.theirsRequired && h.theirs >= h.target ? col(snap.partnerColor) : EMPTY,
                }}
              />
            </FlexWidget>
          ))}
        </FlexWidget>

        <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: 'match_parent' }}>
          <TextWidget text={`${snap.myName}  ${snap.myDone}/${snap.myTotal}`} style={{ fontSize: 11, color: MUTED }} maxLines={1} />
          <TextWidget text={status} style={{ fontSize: 11, color: col(accent) }} maxLines={1} />
          <TextWidget
            text={`${snap.partnerName}  ${snap.partnerDone}/${snap.partnerTotal}`}
            style={{ fontSize: 11, color: MUTED }}
            maxLines={1}
          />
        </FlexWidget>
      </Shell>
    );
  }

  // medium (4×2): the everyday one
  return (
    <Shell>
      <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
        <FlexWidget style={{ flex: 1 }}>
          <Streak snap={snap} accent={accent} big />
        </FlexWidget>
        <NudgeButton
          label={snap.partnerDone < snap.partnerTotal ? `NUDGE ${(snap.partnerName ?? '').toUpperCase()}` : 'SEND A PULSE'}
        />
      </FlexWidget>

      <FlexWidget style={{ width: 'match_parent' }}>
        <PersonRow
          name={snap.myName}
          done={snap.myDone}
          total={snap.myTotal}
          color={snap.myColor}
          rows={snap.habits}
          who="mine"
        />
        <PersonRow
          name={snap.partnerName ?? ''}
          done={snap.partnerDone}
          total={snap.partnerTotal}
          color={snap.partnerColor}
          rows={snap.habits}
          who="theirs"
        />
      </FlexWidget>

      <TextWidget text={status} style={{ fontSize: 11, color: col(accent), marginTop: 8 }} maxLines={1} />
    </Shell>
  );
}
