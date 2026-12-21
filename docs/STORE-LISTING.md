# App Store listing — Swift Swing

Copy-paste pack for App Store Connect / Google Play. Character counts are noted
(Apple limits: name 30, subtitle 30, keywords 100, promotional text 170,
description 4000).

## Identity

| field | value |
|---|---|
| App name (29/30) | `Swift Swing: Kettlebell Timer` |
| Subtitle (29/30) | `Auto-run kettlebell intervals` |
| Bundle ID (suggestion) | `app.swiftswing.kettlebell` |
| Primary category | Health & Fitness |
| Secondary category | Sports |
| Price | Free with one-time unlock (suggested $4.99) — or $3.99 paid up front |
| Age rating | 4+ (answer "No" to medical/treatment info, unrestricted web access) |
| Privacy label | **Data Not Collected** (no analytics, no ads, no accounts, no third-party SDKs) |

## Promotional text (170 max)

> No planning, no staring at a whiteboard. Pick a muscle group and a time — Swift
> Swing deals the moves, shows each one from two angles, calls the next exercise
> out loud and keeps time hands-free. 100% offline, no account. (219 chars — trim to:)

> No planning, no whiteboard. Pick a group and a time — the app deals the moves,
> shows each one from two angles and calls the next exercise out loud, hands-free.

## Description

> **Hands-free kettlebell workouts that build themselves.**
>
> Pick a muscle group and how long you've got — 15 to 40 minutes or any custom
> length. Swift Swing deals a fresh, randomised session from 29 kettlebell
> exercises, then runs it for you: a big countdown, bell cues, beeps on the final
> three seconds and a voice that tells you what's coming next. You just pick up
> the bell.
>
> **See every move before you do it.** Each exercise is an animated figure shown
> from two angles at once (side and 3/4 front) with a short coaching cue — so you
> know the swing, the clean, the snatch, the get-up and the rest before you load
> them.
>
> **Built for the gym floor**
> · Interval mode: your work/rest seconds (20/40s, 40/20s, or custom)
> · EMOM mode: one fixed set of moves every minute; leftovers are your rest
> · Full Body, Upper, Lower or Core — or let Full Body mix them all
> · Left/right moves are dealt back-to-back so both sides get worked
> · Swap any move mid-exercise, Skip one you can't do, or Redo the last one
> · Pause, resume, and a progress bar that reaches zero exactly on time
> · Workout history, streaks, and a share card for your log
>
> **Private by design**
> No account. No ads. No analytics. No tracking. Your settings and history stay
> on your device and the app works completely offline — in a basement gym, a
> garage or a hotel room.
>
> **29 exercises, 4 muscle groups, 3 levels** — from the two-hand swing and
> goblet squat to the overhead squat, Turkish get-up and single-leg deadlift.
> Learn them in the Moves tab, then let the app call the session.
>
> Swift Swing is a general fitness tool, not medical advice. Check with a doctor
> before starting a new exercise programme and learn the technique with a light
> bell first.

## Keywords (89/100)

```
kettlebell,timer,interval,workout,swing,emom,tabata,circuit,hiit,fitness,routine,gym,home
```

## What's New (first release)

> First release. 29 kettlebell exercises with animated two-angle demos, interval
> and EMOM training, voice call-outs, offline support and no account required.

## URLs

| field | value |
|---|---|
| Support URL | `https://matt-dylan.github.io/swift-swing/support.html` (add a short page) or the GitHub repo issues page |
| Privacy Policy URL | `https://matt-dylan.github.io/swift-swing/privacy.html` |
| Terms / EULA | `https://matt-dylan.github.io/swift-swing/terms.html` (Apple uses its standard EULA by default) |
| Marketing URL (optional) | `https://matt-dylan.github.io/swift-swing/` |

## Review notes for App Review

> Swift Swing is fully functional offline with no account, login or purchase
> required to test. To try it: tap **Start Workout** on the first screen, accept
> the safety notice on first run, and the session runs itself (Skip / Pause /
> Swap are on the workout screen). The Moves tab shows all 29 exercises.

## Screenshots (1290 × 2796, `docs/store/`)

| file | screen | headline |
|---|---|---|
| `01-workout-setup.png` | setup | Kettlebell workouts that run themselves |
| `02-two-angles.png` | workout (swing) | Every move, two angles |
| `03-hands-free.png` | rest / Up Next | Hands-free from start to finish |
| `04-learn-the-moves.png` | Moves detail (TGU) | Learn the moves before you load them |

Raw captures (no captions) are in `docs/store/raw/`; regenerate the set with
`python3 tools/make_store_shots.py` after UI changes.

Google Play: reuse the same four screenshots (Play wants 1080×1920+ PNG/JPG;
1290×2796 is accepted), plus a 1024×500 feature graphic (headline + the swing
card) and a 512×512 icon from `icons/icon-512.png`.

## Before you submit — fill these in

- [ ] A monitored **support email** (replace the "store listing support link" line
      in `privacy.html`, `terms.html` and the in-app legal screen).
- [ ] Copyright holder name in `LICENSE` / `©` lines if you sell under a company.
- [ ] App Store Connect **Privacy** answers: "Data Not Collected"; no tracking.
- [ ] Export compliance: no encryption beyond HTTPS → "No".
- [ ] Check the name: USPTO search + App Store search for "Swift Swing" (no hits
      found for the exact phrase on 2026-12-21; "SWIFT"/"SWING" are used in
      fitness marks so avoid a logo that imitates them).
