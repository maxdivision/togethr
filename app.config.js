const fs = require('fs');

// google-services.json (Firebase > Project settings > Android app) enables push on Android.
// The build still works without it; push just stays off.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    ...(fs.existsSync('./google-services.json') ? { googleServicesFile: './google-services.json' } : {}),
  },
});
