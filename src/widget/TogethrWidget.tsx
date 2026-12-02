import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { snapshotStatus, type Snapshot } from '../domain/snapshot';
import { isoDate } from '../domain/streak';

const GOLD = '#E5C185';
const SILVER = '#B7C1CC';
const TEXT = '#F3EEE6';
const MUTED = '#9A968F';

/** Home-screen widget: streak on the left, who has finished what on the right. Tap opens the app. */
export function TogethrWidget({ snap }: { snap: Snapshot | null }) {
  const stale = !!snap && snap.date !== isoDate();
  const accent = snap?.atRest ? SILVER : GOLD;

  let status = 'Open Togethr to connect';
  let mine = '';
  let theirs = '';
  if (snap) {
    status = stale ? 'New day. Open Togethr.' : snapshotStatus(snap);
    mine = `${snap.myName}  ${stale ? 0 : snap.myDone}/${snap.total}`;
    theirs = `${snap.partnerName}  ${stale ? 0 : snap.partnerDone}/${snap.total}`;
  }

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#141417',
        borderRadius: 24,
        padding: 16,
      }}
    >
      <FlexWidget style={{ alignItems: 'center', justifyContent: 'center', width: 96 }}>
        <TextWidget
          text={snap ? String(snap.streak) : '–'}
          style={{ fontSize: 44, color: accent, fontWeight: '300' }}
        />
        <TextWidget
          text={snap?.streak === 1 ? 'DAY' : 'DAYS'}
          style={{ fontSize: 10, color: MUTED, letterSpacing: 2 }}
        />
      </FlexWidget>
      <FlexWidget style={{ flex: 1, justifyContent: 'center' }}>
        <TextWidget text="TOGETHR" style={{ fontSize: 10, color: accent, letterSpacing: 3 }} />
        <TextWidget text={status} style={{ fontSize: 15, color: TEXT, marginTop: 4 }} maxLines={2} />
        {snap ? (
          <FlexWidget style={{ flexDirection: 'row', marginTop: 8 }}>
            <TextWidget text={mine} style={{ fontSize: 11, color: MUTED, marginRight: 14 }} />
            <TextWidget text={theirs} style={{ fontSize: 11, color: MUTED }} />
          </FlexWidget>
        ) : null}
      </FlexWidget>
    </FlexWidget>
  );
}
