import React from 'react';
import { Platform } from 'react-native';
import type { Snapshot } from '../domain/snapshot';
import { clearSnapshot, loadSnapshot, saveSnapshot } from './store';

/** Called by the app whenever its state changes: saves the summary and redraws the widget. Android only. */
export async function pushToWidget(snap: Snapshot | null): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    if (snap) await saveSnapshot(snap);
    else await clearSnapshot();
    const { requestWidgetUpdate } = require('react-native-android-widget') as typeof import('react-native-android-widget');
    const { TogethrWidget } = require('./TogethrWidget') as typeof import('./TogethrWidget');
    const current = snap ?? (await loadSnapshot());
    await requestWidgetUpdate({
      widgetName: 'Togethr',
      renderWidget: (info) =>
        React.createElement(TogethrWidget, {
          snap: current,
          size: info ? { width: info.width, height: info.height } : undefined,
        }),
    });
  } catch {
    /* the widget is a nicety, never break the app for it */
  }
}
