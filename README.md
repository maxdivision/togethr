# Togethr (Expo, real two-phone version)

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

**Partner pushes** (your partner finished a habit, or nudged you). These travel phone → Expo push
service → FCM → the other phone, so Android needs FCM credentials **on the Expo project**:

1. Firebase console > Project settings > **Service accounts** > *Generate new private key* (a `.json`).
2. In the project folder: `npx eas credentials` > Android > the build profile > **FCM V1** >
   upload that `.json`. (Or expo.dev > the project > Credentials > Android > FCM V1.)
3. Google Cloud console for the same project: make sure **Firebase Cloud Messaging API (V1)** is enabled.
4. Rebuild and reinstall the APK, open the app on both phones once (that registers the tokens).

Without step 1–3 Expo answers every send with `MismatchSenderId` or `InvalidCredentials` and nothing
is delivered. The app no longer hides that: *··· > Notifications* shows permission, this phone's
token, whether the token reached your partner, and the exact error of the last push that was sent.

## Run / build
- `npm install && npx expo start` (Expo Go on both phones), or
- APK: `eas build -p android --profile preview` (profile in `eas.json`).

The home-screen widget and local reminders are native: they do **not** work in Expo Go, only in a
built APK.

## Checks
- `npx tsc --noEmit`, `npx tsx scripts/streak.test.ts` (22 tests).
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
