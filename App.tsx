import React, { useEffect, useMemo, useState } from 'react';
import { AppState, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createBackend } from './src/backend';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { MessageScreen, PairingScreen, WaitingScreen } from './src/screens/SetupScreens';
import { ensurePush } from './src/lib/push';
import { clearReminders } from './src/lib/reminders';
import { pushToWidget } from './src/widget/sync';
import { useSession } from './src/state/useSession';
import { useDuoFonts } from './src/theme/fonts';
import { colors } from './src/theme/tokens';

function Root() {
  const backend = useMemo(() => createBackend(), []);
  const [retry, setRetry] = useState(0);
  const session = useSession(backend, retry);
  const paired = session.kind === 'paired';

  // Ask for notification permission once paired, then keep handing this phone's token to the
  // partner's side: on every foreground, because a token can be replaced after an app update.
  useEffect(() => {
    if (!backend || !paired) return;
    let alive = true;
    const register = () => {
      ensurePush()
        .then((state) => {
          if (alive && state.token) return backend.setPushToken(state.token);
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
    case 'waiting':
      return <WaitingScreen code={session.code} name={session.me.name} onCancel={() => backend.leavePair()} />;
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
