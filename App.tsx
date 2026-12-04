import React, { useEffect, useMemo, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createBackend } from './src/backend';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { MessageScreen, PairingScreen } from './src/screens/SetupScreens';
import { deviceToken, ensurePush } from './src/lib/push';
import { clearReminders } from './src/lib/reminders';
import { prime as primeSound } from './src/lib/sound';
import { pushToWidget } from './src/widget/sync';
import { useSession } from './src/state/useSession';
import { useDuoFonts } from './src/theme/fonts';
import { colors } from './src/theme/tokens';

function Root() {
  const backend = useMemo(() => createBackend(), []);
  const [retry, setRetry] = useState(0);
  const session = useSession(backend, retry);
  const paired = session.kind === 'paired';

  // An iOS widget cannot run code of its own, so its Nudge pill opens togethr://nudge and the app
  // sends the pulse the moment it comes up. Android taps the button inside the widget instead and
  // never reaches this.
  useEffect(() => {
    if (Platform.OS !== 'ios' || !backend || !paired) return;
    let alive = true;
    const fire = (url: string | null | undefined) => {
      if (!alive || !url || !url.includes('nudge')) return;
      backend.sendPulse().catch(() => {});
    };
    Linking.getInitialURL().then(fire).catch(() => {});
    const sub = Linking.addEventListener('url', (e) => fire(e.url));
    return () => {
      alive = false;
      sub.remove();
    };
  }, [backend, paired]);

  // Ask for notification permission as soon as the app opens, not after pairing: reminders are
  // this app's own, they work with no partner at all, and Android shows the prompt only on request.
  // Then keep handing this phone's token to the partner's side on every foreground, because a
  // token can be replaced after an app update.
  useEffect(() => {
    if (!backend) return;
    let alive = true;
    const register = () => {
      ensurePush()
        .then(async (state) => {
          if (!alive || !paired || state.permission !== 'granted') return;
          const fcm = await deviceToken();
          if (alive && fcm) await backend.savePushTokens({ fcm });
        })
        .catch(() => {});
    };
    register();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') register();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [backend, paired]);

  // Decode the cues up front: the first ring someone holds should not be the one that waits for a
  // file to load.
  useEffect(() => {
    void primeSound();
  }, []);

  // Leaving a pair clears the widget and every reminder this phone was holding.
  useEffect(() => {
    if (session.kind === 'unpaired') {
      pushToWidget(null);
      void clearReminders();
    }
  }, [session.kind]);

  if (!backend) {
    return (
      <MessageScreen
        title="Setup required"
        body="Firebase is not configured. Paste your web config into src/backend/config.ts and rebuild."
      />
    );
  }
  switch (session.kind) {
    case 'loading':
      return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
    case 'error':
      return (
        <MessageScreen
          title="Cannot connect"
          body={session.message}
          action={{ label: 'Try again', onPress: () => setRetry((n) => n + 1) }}
        />
      );
    case 'unpaired':
      return <PairingScreen backend={backend} />;
    case 'paired':
      return <DashboardScreen pair={session.pair} backend={backend} />;
  }
}

export default function App() {
  const ready = useDuoFonts();
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="light" />
        <Root />
      </View>
    </SafeAreaProvider>
  );
}
