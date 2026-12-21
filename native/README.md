# Swift Swing — native wrapper (Capacitor)

This folder packages the web app in the repo root as a real iOS / Android app.
There is **no fork of the app here**: `sync-web.sh` copies the root files into
`www/`, and Capacitor wraps that. Keep editing the root app and re-sync.

```
native/
  package.json            capacitor 7 + the plugins we intend to use
  capacitor.config.json   appId app.swiftswing.kettlebell · webDir www · dark bg
  sync-web.sh             root app -> native/www (run after every web change)
  www/                    generated, git-ignored
```

## Build steps (needs Node 20+, Xcode for iOS, Android Studio for Android)

```sh
cd native
npm install                 # one-off
npm run sync-web            # copy the web app into www/
npx cap add ios             # one-off (creates ios/, runs pod install)
npx cap add android         # one-off
npm run sync                # sync-web + npx cap sync, after any web change
npx cap open ios            # Xcode: set team/signing, bundle id, run on device
npx cap open android
```

Then in Xcode: **Signing & Capabilities** → add *HealthKit* (if you wire hook 1
below), set the iPhone-only / iPad devices, and the version to `1.0.0` (build 1).
In `Info.plist` add `NSHealthShareUsageDescription` / `NSHealthUpdateUsageDescription`
if you write workouts.

Before the first store upload: `icons/icon-512.png` is the source for the app
icon (Xcode wants a 1024×1024 asset — upscale or re-render from
`tools/make_icons.py`); screenshots are in `../docs/store/`.

## What the wrapper must add (Apple guideline 4.2)

A bare website in a WebView gets rejected under *Minimum Functionality*. The
points worth doing, in order:

1. **Local notifications for phase changes** (`@capacitor/local-notifications`).
   Web timers are suspended when the app is backgrounded or the screen locks;
   schedule one notification per upcoming boundary (or a few ahead) from the
   block list (`W.blocks[].endsAt`) so the bells/beeps still land. This is the
   difference between a demo and an app for anyone who pockets their phone.
2. **Haptics** (`@capacitor/haptics`) — replace the `navigator.vibrate` calls in
   `buzz()` with a `Haptics.impact()` when running natively.
3. **HealthKit** — write each completed session as an `HKWorkout`
   (`.functionalStrengthTraining`), duration `W.T`, plus active energy if you
   have it. Write-only permission; no reading of health data needed. In-app
   copy: "Save workouts to Apple Health".
4. **Live Activity** (ActivityKit) — lock-screen / Dynamic Island countdown of
   the current block and phase. Nice-to-have; needs a Swift widget extension.
5. **Keep-awake** — the web `navigator.wakeLock` works in WKWebView; keep it,
   and set the plist `UIRequiresFullScreen`-style behaviours only if needed.

Bridge sketch: a small custom plugin `NativeBridge` (Swift + Kotlin) exposing
`notifyPhase({ at, title, body })`, `haptic({ kind })`, `healthWrite({ start, end, seconds })`.
In `js/app.js` feature-detect `window.Capacitor?.Plugins?.NativeBridge` and call
it from `scheduleTransition()` / `buzz()` / `finishWorkout(true)`; on the web the
existing Web Audio / Vibration paths stay. That keeps one codebase for both.

## Store enrolment

- Apple Developer Program: $99/yr. App Store Connect → new app → bundle id above.
- Google Play Console: $25 one-off. Play wants an AAB (`./gradlew bundleRelease`).
- Review notes to paste: see `../docs/STORE-LISTING.md`.
- Privacy: the app collects nothing — "Data Not Collected" in App Store Connect.
