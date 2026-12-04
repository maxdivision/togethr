import { Platform } from 'react-native';

type Bridge = {
  setSnapshot(json: string | null): Promise<void>;
  reload(): Promise<void>;
};

/**
 * iOS only. On every other platform, and in Expo Go where the native module is absent, every call
 * is a no-op: the widget is a nicety and must never break the app.
 */
const noop: Bridge = { setSnapshot: async () => {}, reload: async () => {} };

function load(): Bridge {
  if (Platform.OS !== 'ios') return noop;
  try {
    const { requireNativeModule } = require('expo-modules-core');
    return requireNativeModule('WidgetBridge') as Bridge;
  } catch {
    return noop;
  }
}

export const WidgetBridge: Bridge = load();
