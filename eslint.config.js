// Flat config, on top of Expo's own rules for SDK 58.
//
// Three of the React Compiler rules in that preset do not model this codebase's two main
// idioms, so they fire on correct code rather than on mistakes:
//
//  * react-hooks/immutability — Reanimated's documented API is assigning to `sharedValue.value`,
//    which the rule reads as mutating a value it believes is frozen.
//  * react-hooks/refs        — the animation components read and write refs inside press and
//    timer callbacks, which the rule cannot tell apart from reads during render.
//  * react-hooks/purity      — `Date.now()` inside those same callbacks (hold timing), again not
//    during render.
//
// `import/namespace` is off because eslint-plugin-import does not follow `export *` into
// expo-notifications' enums: it reports `Notifications.AndroidImportance` as missing, while the
// package's compiled build/NotificationChannelManager.types.js defines it as a real runtime enum
// and re-exports it from index. Checked by hand before switching the rule off.
//
// react-hooks/set-state-in-effect is left on as a warning, not silenced: the places it points at
// (Banner, Overlay, MysteryEnvelope, useSession, NotificationsScreen) each set state once on mount
// or on a prop change to drive an animation or an async load. It is worth revisiting, and it should
// stay visible while it is.
const expo = require('eslint-config-expo/flat');

module.exports = [
  ...expo,
  {
    // functions/ is its own package with its own dependencies and tsconfig.
    ignores: ['dist/*', 'dist-dev/*', 'node_modules/*', '.expo/*', 'android/*', 'ios/*', 'functions/*'],
  },
  {
    rules: {
      'react-hooks/immutability': 'off',
      'react-hooks/refs': 'off',
      'react-hooks/purity': 'off',
      'import/namespace': 'off',
      'react-hooks/set-state-in-effect': 'warn',
      // The widget's headless task and the backend switch load modules with require() on purpose.
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
];
