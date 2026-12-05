const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Settles one Android manifest conflict.
 *
 * expo-notifications declares the notification icon and its colour, and so does
 * @react-native-firebase/messaging, which is here only so an iPhone can be issued an FCM token.
 * Two different values for the same meta-data stop the merger, so this marks ours as the one that
 * wins: the gold from app.json rather than the library's white.
 *
 * Without this the Android build fails at :app:processReleaseMainManifest.
 */
module.exports = function withFirebaseManifestFix(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;

    manifest.$ = manifest.$ ?? {};
    manifest.$['xmlns:tools'] = manifest.$['xmlns:tools'] ?? 'http://schemas.android.com/tools';

    const application = manifest.application?.[0];
    if (!application) return cfg;

    const contested = new Set([
      'com.google.firebase.messaging.default_notification_color',
      'com.google.firebase.messaging.default_notification_icon',
      'com.google.firebase.messaging.default_notification_channel_id',
    ]);

    for (const meta of application['meta-data'] ?? []) {
      const name = meta.$?.['android:name'];
      if (!contested.has(name)) continue;
      // Name only the attributes this element actually carries: aapt rejects a tools:replace
      // that points at an attribute which is not there.
      const attrs = ['android:resource', 'android:value'].filter((a) => meta.$[a] !== undefined);
      if (attrs.length === 0) continue;
      const existing = meta.$['tools:replace'];
      const merged = new Set([...(existing ? existing.split(',') : []), ...attrs]);
      meta.$['tools:replace'] = [...merged].join(',');
    }

    return cfg;
  });
};
