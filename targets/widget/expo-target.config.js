/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'Togethr',
  icon: '../../assets/icon.png',
  entitlements: {
    'com.apple.security.application-groups': ['group.com.togethr.app'],
  },
  colors: {
    // The widget's own background, so the system never paints a white card behind it.
    WidgetBackground: '#121214',
  },
};
