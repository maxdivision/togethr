import React from 'react';
import { FlexWidget, SvgWidget, TextWidget, type ColorProp } from 'react-native-android-widget';
import { snapshotStatus, type SnapHabit, type Snapshot } from '../domain/snapshot';
import { isoDate } from '../domain/streak';

/*
 * The home-screen widget, drawn to the 4x2 design in Togethr — Home Screen Widget.
 *
 * Reading it: the flame and the streak sit on the top line with how much is left today. Under it,
 * one split ring per shared habit — the left half is yours, the right half is theirs, and the ring
 * closes only when both of you have. Personal habits sit in their own pills below. The right column
 * carries your partner's side of today and the Nudge button.
 */

// Surfaces and type, from the design's shared tokens.
const SURFACE = '#15171C';
const PANEL = '#22262E';
const PILL = '#1E2127';
const TRACK = '#262B33';
const FLAME = '#FFB347';
const FLAME_DEAD = '#4A515C';
const FLAME_BG = '#2A2113';
const TEXT = '#F7F8FA';
const TEXT_DIM = '#E6E9EE';
const LABEL = '#B9BFC9';
const MUTED = '#9AA2AE';
const FAINT = '#7D8694';
const HOLLOW = '#4A515C';

export const NUDGE_ACTION = 'NUDGE';

/** The widget types colours as literals; snapshot colours are plain strings from Firestore. */
const col = (c: string) => c as ColorProp;

type Size = { width: number; height: number };

/** Below this there is no room for the right column, so the card drops to the streak and rings. */
function pick(size?: Size): 'small' | 'full' {
  const w = size?.width ?? 332;
  const h = size?.height ?? 158;
  return w < 250 || h < 120 ? 'small' : 'full';
}

/* ------------------------------------------------------------------ pieces */

const FLAME_PATH =
  'M7.5 1C7.5 1 2 5.2 2 10.1C2 13.4 4.5 16.5 7.5 16.5C10.5 16.5 13 13.9 13 10.6C13 7 9.8 5.4 9.8 5.4C10.2 7.6 9.4 8.8 8.6 9.2C9 7 7.5 1 7.5 1Z';

function Flame({ alive }: { alive: boolean }) {
  return (
    <SvgWidget
      style={{ width: 14, height: 17 }}
      svg={`<svg width="14" height="17" viewBox="0 0 15 18" xmlns="http://www.w3.org/2000/svg"><path d="${FLAME_PATH}" fill="${alive ? FLAME : FLAME_DEAD}"/></svg>`}
    />
  );
}

/**
 * One habit as a split ring: your half sweeps up from the top, theirs sweeps down. A half that is
 * not yours to close is drawn as track, so a personal habit never looks half failed.
 */
function Ring({ h, you, partner }: { h: SnapHabit; you: string; partner: string }) {
  const mineDone = h.mineRequired && h.mine >= h.target;
  const theirsDone = h.theirsRequired && h.theirs >= h.target;
  const both = mineDone && theirsDone;

  const svg = `<svg width="42" height="42" viewBox="0 0 42 42" xmlns="http://www.w3.org/2000/svg">
    <circle cx="21" cy="21" r="17.5" fill="none" stroke="${TRACK}" stroke-width="4"/>
    <circle cx="21" cy="21" r="17.5" fill="none" stroke="${mineDone ? you : TRACK}" stroke-width="4" stroke-linecap="round" stroke-dasharray="53 110" transform="rotate(-90 21 21)"/>
    <circle cx="21" cy="21" r="17.5" fill="none" stroke="${theirsDone ? partner : TRACK}" stroke-width="4" stroke-linecap="round" stroke-dasharray="53 110" transform="rotate(90 21 21)"/>
    <circle cx="21" cy="21" r="3.1" fill="${both ? TEXT : '#8A93A1'}"/>
  </svg>`;

  return (
    <FlexWidget style={{ flexDirection: 'column', alignItems: 'center', width: 46, marginRight: 3 }}>
      <SvgWidget style={{ width: 42, height: 42 }} svg={svg} />
      <TextWidget
        text={h.title}
        style={{ fontSize: 8.5, color: LABEL, marginTop: 3 }}
        maxLines={1}
        truncate="END"
      />
    </FlexWidget>
  );
}

/** Who is who, so the two halves of a ring can be read without opening the app. */
function Legend({ snap, you, partner }: { snap: Snapshot; you: string; partner: string }) {
  const row = (color: string, name: string) => (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 3 }}>
      <FlexWidget style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: col(color) }} />
      <TextWidget text={name} style={{ fontSize: 9, color: TEXT_DIM, marginLeft: 4 }} maxLines={1} truncate="END" />
    </FlexWidget>
  );
  return (
    <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center', marginLeft: 4 }}>
      {row(you, 'You')}
      {row(partner, snap.partnerName ?? 'Partner')}
    </FlexWidget>
  );
}

/** A personal habit: whose it is, what it is, and whether it is closed. */
function PersonalPill({ h, snap, you, partner }: { h: SnapHabit; snap: Snapshot; you: string; partner: string }) {
  const mine = h.mineRequired;
  const done = mine ? h.mine >= h.target : h.theirs >= h.target;
  return (
    <FlexWidget
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: PILL,
        borderRadius: 16,
        paddingHorizontal: 8,
        paddingVertical: 5,
        marginRight: 6,
      }}
    >
      <FlexWidget style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: col(mine ? you : partner) }} />
      <FlexWidget style={{ flex: 1, marginLeft: 5 }}>
        <TextWidget text={h.title} style={{ fontSize: 10, color: TEXT_DIM }} maxLines={1} truncate="END" />
      </FlexWidget>
      {done ? (
        <SvgWidget
          style={{ width: 12, height: 12 }}
          svg={`<svg width="12" height="12" viewBox="0 0 12 12" xmlns="http://www.w3.org/2000/svg"><path d="M2.5 6.2L4.8 8.5L9.5 3.8" stroke="${mine ? you : partner}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`}
        />
      ) : (
        <FlexWidget
          style={{ width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: col(HOLLOW) }}
        />
      )}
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
        backgroundColor: SURFACE,
        borderRadius: 28,
        padding: 12,
        flexDirection: 'row',
      }}
    >
      {children}
    </FlexWidget>
  );
}

/** The top line: flame, streak, and what today still owes. */
function Header({ snap, left }: { snap: Snapshot; left: number }) {
  return (
    <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent', height: 24 }}>
      <Flame alive={!snap.atRest} />
      <TextWidget
        text={String(snap.streak)}
        style={{ fontSize: 18, color: TEXT, fontWeight: 'bold', marginLeft: 5 }}
      />
      <TextWidget
        text={snap.streak === 1 ? 'DAY STREAK' : 'DAY STREAK'}
        style={{ fontSize: 9, color: MUTED, letterSpacing: 0.6, marginLeft: 5 }}
        maxLines={1}
      />
      <FlexWidget style={{ flex: 1 }} />
      {left > 0 ? (
        <FlexWidget style={{ backgroundColor: FLAME_BG, borderRadius: 20, paddingHorizontal: 7, paddingVertical: 3 }}>
          <TextWidget text={`${left} left`} style={{ fontSize: 9, color: FLAME }} maxLines={1} />
        </FlexWidget>
      ) : (
        <FlexWidget style={{ backgroundColor: FLAME_BG, borderRadius: 20, paddingHorizontal: 7, paddingVertical: 3 }}>
          <TextWidget text="done" style={{ fontSize: 9, color: FLAME }} maxLines={1} />
        </FlexWidget>
      )}
    </FlexWidget>
  );
}

/** The right column: your partner's side of today, and the only button on the card. */
function Side({ snap, you }: { snap: Snapshot; you: string }) {
  const name = snap.partnerName ?? 'Partner';
  const behind = snap.partnerDone < snap.partnerTotal;
  return (
    <FlexWidget style={{ width: 84, flexDirection: 'column', marginLeft: 10 }}>
      <FlexWidget
        style={{
          height: 76,
          borderRadius: 20,
          backgroundColor: PANEL,
          padding: 7,
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <TextWidget text={name.toUpperCase()} style={{ fontSize: 8, color: FAINT, letterSpacing: 0.6 }} maxLines={1} truncate="END" />
        <TextWidget
          text={`${snap.partnerDone}/${snap.partnerTotal}`}
          style={{ fontSize: 17, color: TEXT, fontWeight: 'bold' }}
          maxLines={1}
        />
        <TextWidget
          text={behind ? 'still going' : 'done today'}
          style={{ fontSize: 9, color: TEXT_DIM }}
          maxLines={1}
        />
      </FlexWidget>

      <FlexWidget
        clickAction={NUDGE_ACTION}
        style={{
          height: 40,
          marginTop: 7,
          borderRadius: 20,
          backgroundColor: col(you),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <TextWidget text={behind ? 'Nudge' : 'Pulse'} style={{ fontSize: 12, color: SURFACE, fontWeight: 'bold' }} maxLines={1} />
      </FlexWidget>
    </FlexWidget>
  );
}

/* ------------------------------------------------------------------ widget */

export function TogethrWidget({ snap, size }: { snap: Snapshot | null; size?: Size }) {
  const layout = pick(size);

  if (!snap) {
    return (
      <Shell>
        <FlexWidget style={{ flex: 1, flexDirection: 'column', justifyContent: 'center' }}>
          <TextWidget text="TOGETHR" style={{ fontSize: 10, color: FLAME, letterSpacing: 2 }} />
          <TextWidget
            text="Open the app to connect with your partner"
            style={{ fontSize: 12, color: MUTED, marginTop: 8 }}
            maxLines={3}
          />
        </FlexWidget>
      </Shell>
    );
  }

  const you = snap.myColor;
  const partner = snap.partnerColor;
  const shared = snap.habits.filter((h) => h.mineRequired && h.theirsRequired);
  const personal = snap.habits.filter((h) => !(h.mineRequired && h.theirsRequired));
  const left = Math.max(0, snap.myTotal - snap.myDone) + Math.max(0, snap.partnerTotal - snap.partnerDone);

  if (!snap.partnerName) {
    return (
      <Shell>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
          <Header snap={snap} left={left} />
          <FlexWidget style={{ flexDirection: 'row', marginTop: 7 }}>
            {shared.slice(0, 3).map((h) => (
              <Ring key={h.id} h={h} you={you} partner={partner} />
            ))}
          </FlexWidget>
          <TextWidget
            text={snap.code ? `Share your code · ${snap.code}` : 'Waiting for your partner'}
            style={{ fontSize: 10, color: MUTED, marginTop: 8 }}
            maxLines={1}
          />
        </FlexWidget>
      </Shell>
    );
  }

  if (snap.date !== isoDate()) {
    return (
      <Shell>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
          <Header snap={snap} left={left} />
          <TextWidget text="A new day. Open Togethr." style={{ fontSize: 12, color: TEXT, marginTop: 10 }} maxLines={2} />
        </FlexWidget>
      </Shell>
    );
  }

  if (layout === 'small') {
    return (
      <Shell>
        <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
          <Header snap={snap} left={left} />
          <FlexWidget style={{ flexDirection: 'row', marginTop: 7 }}>
            {shared.slice(0, 3).map((h) => (
              <Ring key={h.id} h={h} you={you} partner={partner} />
            ))}
          </FlexWidget>
          <TextWidget text={snapshotStatus(snap)} style={{ fontSize: 9, color: MUTED, marginTop: 6 }} maxLines={1} />
        </FlexWidget>
      </Shell>
    );
  }

  return (
    <Shell>
      <FlexWidget style={{ flex: 1, flexDirection: 'column' }}>
        <Header snap={snap} left={left} />

        <FlexWidget style={{ flexDirection: 'row', marginTop: 7 }}>
          {shared.slice(0, 3).map((h) => (
            <Ring key={h.id} h={h} you={you} partner={partner} />
          ))}
          <Legend snap={snap} you={you} partner={partner} />
        </FlexWidget>

        {personal.length > 0 ? (
          <FlexWidget style={{ flexDirection: 'row', width: 'match_parent', marginTop: 7 }}>
            {personal.slice(0, 2).map((h) => (
              <PersonalPill key={h.id} h={h} snap={snap} you={you} partner={partner} />
            ))}
          </FlexWidget>
        ) : (
          <TextWidget text={snapshotStatus(snap)} style={{ fontSize: 10, color: MUTED, marginTop: 8 }} maxLines={1} />
        )}
      </FlexWidget>

      <Side snap={snap} you={you} />
    </Shell>
  );
}
