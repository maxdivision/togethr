# Togethr (Expo, real two-phone version)

> **This repository is the app.** `main` is what gets built and what the APK on your
> phone comes from. The folders `Desktop\\Togethr` and `Desktop\\togethr-notifier` on
> the laptop are not this: the first is an abandoned prototype, the second is the
> Cloudflare worker that delivers notifications and is not needed to build or run
> the app. Nothing outside this repository has to be opened to work on Togethr.

No demo data. Two phones pair with a 6-digit code, set their own habits and plans, and sync through
Firebase.

## Firebase setup (once)
1. Firebase console: create a project; Build > Authentication > Sign-in method > enable **Anonymous**.
2. Build > Firestore Database > create (production mode), then paste `firestore.rules` into Rules and publish.
3. Project settings > Your apps > add a **Web** app and copy its config into `src/backend/config.ts`.
4. Project settings > Your apps > add an **Android** app with package `com.togethr.app`, download
   `google-services.json` and put it in the repository root (already committed for `togethr-6704e`).

## Notifications

There are two different kinds, and they fail for different reasons.

**Reminders** (your own plan: "5 × glass of water", "Lights out at 23:00"). Scheduled by the phone
itself through Android's alarm scheduler, so they arrive when the app is closed or killed, need no
server, and survive a reboot. Set them per habit: *Edit > Edit plan > Reminders*. Nothing else is
required beyond allowing notifications once.

**Nudges and finished habits.** These have to reach a phone whose app is closed, and on Android only
FCM can wake it. A Cloud Function in `functions/` does the sending: it watches `pulses` and
`completions` in Firestore and calls FCM with the Admin SDK, which authenticates itself from the
function's own runtime. No service-account key is downloaded or uploaded anywhere, so an
organisation policy that blocks key creation does not get in the way. Sending from the server also
survives the sender locking their phone a moment later, which a phone-to-phone send did not.

Both kinds of habit are announced: a shared one says whose turn it is (or that you are both done,
which the function checks rather than assumes), and a personal one says it was theirs alone, because
telling someone it is their turn on a habit they do not owe would be a lie.

Two things make it work:

1. `android.googleServicesFile` in `app.json` (already set) puts `google-services.json` into the
   build, so each phone can register with FCM. Without it nothing can ever be delivered.
2. The function has to be deployed. It needs the **Blaze** plan on the Firebase project (usage here
   is far inside the free allowance, but a billing account must exist):

```
npx firebase login
cd functions && npm install && cd ..
npx firebase deploy --only functions
```

Until it is deployed, *··· > Notifications > Send a test nudge* reports that the server never
answered. After each send the function writes the result back to the pair document, so that screen
shows whether the other phone was actually reached, and why not when it was not.

Scheduled reminders are separate and need no server. They do depend on Android's exact-alarm
permission: Android 14 and later deny it to newly installed apps, and without it the system delivers
scheduled notifications "at an approximate time", which on a sleeping phone can be hours.
`SCHEDULE_EXACT_ALARM` is declared, the Notifications screen asks for it, and reminders are scheduled
with `delivery: 'alarmClock'` by default (Android downgrades that by itself when the permission is
missing, so it can never break scheduling).

## Cards

Closing a day opens a sealed card: one small thing to do or ask that evening. There are 60 of them
in `src/data/content.ts`, and the day's streak number picks which — never a random draw, because
both phones have to land on the same card and nothing is synced for it.

## Icons

`assets/` is generated, not hand-drawn: `python3 scripts/make-icons.py` writes the launcher icon,
both Android adaptive layers, the themed (monochrome) icon, the favicon and the splash mark from one
definition, so they cannot drift apart. The mark is two overlapping rings, and the same two rings are
pressed into the card's wax seal.

## Run / build
- `npm install && npx expo start` (Expo Go on both phones), or
- APK: `eas build -p android --profile preview` (profile in `eas.json`).

The home-screen widget and local reminders are native: they do **not** work in Expo Go, only in a
built APK.

## Checks
- `npx tsc --noEmit`, `npx expo lint`, `npx tsx scripts/streak.test.ts` (28 tests), and
  `cd functions && npx tsc --noEmit`.
- `node` layout audit: every screen at 320, 360 and 412 px, checking that no text or field is cut off.
- Web smoke test of the full flow with `EXPO_PUBLIC_DEV_BACKEND=1` (two tabs = two phones). Never set it in a shipped build.

## Habits and plans
A habit is `check` (one hold a day) or `count` (`target` steps a day, e.g. 5 × glass of water), it
applies on chosen weekdays only, carries its own reminder times, and is either **shared** (the streak
waits for both of you) or **personal** (only its owner closes it). Documents written by the first
version have none of these fields; `normalizeHabit` fills them in with the old behaviour, so nothing
has to be migrated.

Holding a full ring for a second reopens the day. There is no confirmation dialog anywhere in the
daily loop; only deleting a habit and disconnecting a pair ask.

## Not verified
Real Firebase sync between two devices, haptics, native blur, the Android widget's rendering, and
whether partner pushes actually arrive (that depends on the FCM step above, which needs the Expo
account).

## The iOS widget

`targets/widget/` is a WidgetKit extension, added to the build by `@bacons/apple-targets`.
It draws the same card as the Android widget in `src/widget/TogethrWidget.tsx`: the palette,
type sizes, weights, radii and gaps are copied across, and `snapshotStatus` is mirrored in
Swift so both read the same line.

How the data gets there: an iOS widget runs in its own process and cannot read AsyncStorage,
so the app also writes the snapshot JSON into the App Group `group.com.togethr.app` through
`modules/widget-bridge`, and asks WidgetKit to redraw. Android is untouched by this.

The Nudge pill differs by necessity. Android taps a button inside the widget and the task
handler sends the pulse. A WidgetKit view cannot run code, so on iOS the pill opens
`togethr://nudge` and `App.tsx` sends the pulse as the app comes up.

Building it:

```bash
npm install
npx expo prebuild -p ios        # generates the target and the entitlements
npx eas build -p ios --profile preview
```

Both the app and the widget target must carry the same App Group. That needs an Apple
Developer account: the group is registered on the developer portal, and a widget cannot be
seen on a simulator from Expo Go — only from a real build.

## Push on iPhone

An Android phone is issued an FCM token by the system. An iPhone is issued an APNs
token, which FCM cannot address, so `src/lib/push.ts` hands that token to Firebase
Messaging, which registers it with FCM and returns one that can be addressed. Both
tokens land in the same `fcmTokens` map on the pair, so whatever sends — the Cloud
Function or the Cloudflare worker — treats the two phones alike. A pair made of one
Android and one iPhone needs nothing extra in the app.

Three things have to exist outside the code before an iPhone receives anything:

1. An iOS app registered in the Firebase project (bundle id `com.togethr.app`),
   and its `GoogleService-Info.plist` downloaded into the repository root. It is
   listed in `app.json` as `ios.googleServicesFile`. Keep it out of git if the
   repository is public.
2. An **APNs authentication key** (`.p8`) created in the Apple developer portal
   and uploaded to Firebase under Project settings → Cloud Messaging → Apple app
   configuration. Without it FCM accepts the token and delivers nothing.
3. A real device. The iOS simulator is never issued an APNs token.

`react-native-firebase` needs static frameworks on iOS, which `expo-build-properties`
sets in `app.json`. After adding the plist:

```bash
npm install
npx expo prebuild -p ios
npx eas build -p ios --profile preview
```

Until all three are in place `deviceToken()` returns null on iOS and the app carries
on: local reminders still work, partner notifications do not.
