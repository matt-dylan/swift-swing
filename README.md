# Swift Swing

![CI](https://github.com/matt-dylan/swift-swing/actions/workflows/ci.yml/badge.svg)

An installable PWA for auto-run, randomized kettlebell interval workouts. Pick a muscle group and a total duration — the app builds a workout you've never done before, runs it hands-free with a big countdown, rings cues at every transition (including beeps on the final 3 seconds), and shows each exercise as a **shaped, animated vector figure from two angles** (a side view and a 3⁄4 front view) so you always know exactly what's up.

![setup](docs/setup.png)
![workout](docs/work.png)
![rest](docs/rest.png)

## Features

- **Muscle groups:** Full Body · Upper Body · Lower Body · Core (29 exercises, tagged and leveled). Full Body draws from *every* group so nothing gets skipped.
- **Two modes:** classic Intervals (your chosen work/rest seconds) or **EMOM** — one fixed set of moves every minute; the seconds left in each minute after your set are your rest.
- **Total duration:** 15 / 20 / 30 / 40 min or any custom length (default 30) — the app calculates how many exercises fit
- **Work & rest intervals:** selectable on/off seconds (default 40s work / 20s rest); leftover time is added to a final "finisher" push so you finish exactly on time
- **Fully automated:** get-ready countdown → work → rest → next, all hands-free until done
- **Sound cues (Web Audio):** bright ding-ding when work starts, low bong for rest, **beeps at 3…2…1** before every transition (each EMOM move slice too), one long steady beep when the workout is done — no audio files needed; mute toggle included
- **Animated exercise figures:** every move is a shaped mannequin (torso mass, tapered limbs, hands, feet) posed on a real 3D rig and shown from **two angles at once** — a pure side view and a 3⁄4 front view — so both the technique and the depth read clearly. Each rep is played keyframe by keyframe (six to twelve keyframes per rep) at a realistic tempo, with a motion arrow tracing the bell's actual path and a coaching cue. One-arm moves show a big **L / R** badge — and the other side always follows immediately so both arms get worked.
- **"Up next" during rest:** the whole exercise card switches to your *next* move (name, figure, L/R) on every rest period so you can set up before the bell rings; a small "Next" preview stays visible during work blocks too
- **Voice announcements:** during each rest the app *speaks* your upcoming exercise ("Up next: Clean & Press, left side") using the device's built-in text-to-speech — toggleable under settings
- **Always different:** exercises are dealt from a shuffled deck each session (no repeats until the whole pool cycles)
- **Swap:** mid-exercise, tap **Swap** to trade the current move for a random different one from the same pool — its L/R partner and any EMOM repeats follow, and unilateral moves always swap for other unilateral moves so the pairing stays intact
- **Skip & Redo:** skip ahead past an exercise you can't do, or redo the previous one — each lands you on a rest period so you can catch your breath, with the same chime that opens each phase
- **Repeat last workout:** one tap re-runs your most recent session's exact setup (group, mode, duration, work/rest)
- **Finish summary:** minutes, exercises, and your current day-streak when a workout ends — plus a streak card on the History tab
- **Pause & resume** (figure animation freezes and resumes in place), stop with confirmation, screen wake-lock while running; pausing silences any pending voice announcement
- **Workout history** stored locally on your device (sessions, time, completion)
- **Offline-first:** service worker caches everything — works in the gym with no signal
- **Kettlebell weight** shown on-screen and selectable in settings

![all exercises](docs/exercises-contact.png)

## Run it locally

Any static file server works:

```bash
cd swift-swing
python3 -m http.server 8080
# open http://localhost:8080
```

### Install on your phone (recommended)

1. Make sure your phone is on the same Wi-Fi as the machine running the server above.
2. Open `http://<machine-ip>:8080` in Safari/Chrome.
3. Share menu → **Add to Home Screen**. It launches fullscreen, works offline, and keeps your workout history on-device.

> Note: iOS only allows installing PWAs from `https` or localhost — for a home LAN, some browsers block the "install" prompt over plain HTTP. If your phone refuses, run it through any free static host (GitHub Pages, Netlify Drop, Cloudflare Pages) and install from there. GitHub Pages is the easiest: push this repo → Settings → Pages → deploy from branch.

## Tests

Every suite is dependency-free — plain `node` and `python3`, no `npm install`:

```bash
node test-library.mjs   # Moves-tab library screen: list, filters, detail, mirror
node test-rotate.mjs    # recency-weighted exercise rotation across sessions
node test-skip.mjs      # skip / redo / persistence round-trips
node test-finish.mjs    # finish-summary smoke test
node verify-anim.mjs    # verifies the shipped rig data against the renderer
(cd tools && python3 check.py)  # data + rig integrity checks
```

GitHub Actions runs all of these on every push to `main` and every pull request (see `.github/workflows/ci.yml`).

## Project layout

```
index.html              app shell + screens (setup / workout / history / settings / safety & legal) + first-run notice
styles.css              dark gym theme
legal.css               shared styling for the standalone legal pages
manifest.webmanifest    PWA manifest
sw.js                   offline-first service worker
js/data.js              exercise database: names, groups, levels, cues, vector poses
js/app.js               pose renderer (SVG), Web Audio bell engine, workout state machine, UI
icons/                  generated app icons (tools/make_icons.py)
privacy.html            privacy policy (public URL for store listings)
terms.html              terms of use + safety notice
support.html            support / FAQ page
docs/                   preview screenshots, store screenshots (docs/store/), selling + store-listing notes
native/                 Capacitor wrapper skeleton for App Store / Play builds (see native/README.md)
tools/                  pose rig + emit, icon + store-screenshot generators
```

## How a workout is built

1. `pool = exercises tagged with the chosen group`. Full Body uses the entire pool, so a session mixes every movement pattern.
2. **Interval mode:** rounds `n = floor((total + rest) / (work + rest))`; each deal gets `work` seconds with `rest` between them; leftover seconds extend the final work block ("finisher push").
3. **EMOM mode:** one set of `K` moves is dealt up front (`K ≈ active seconds / 10`, clamped to 3–6) and repeats every minute; each move gets an equal slice of the "active seconds per minute" you pick, and whatever seconds remain in the minute become rest. The final minute has no trailing rest.
4. Exercises are dealt from a shuffled deck; when it empties, a new shuffle is dealt that doesn't repeat the last exercise.
5. Any `unilateral` (one-arm/leg) move is always dealt as an **L then R pair back-to-back**, so both sides get worked in every session.

## Adding exercises

Poses are **generated, not hand-drawn**. Each keyframe is authored once as a 3D rig spec in `tools/poses.py`, solved by `tools/rig.py` (two-bone IK keeps bones rigid, plants the feet and puts the hands on the bell handle), and projected into *both* views by `tools/emit.py` — so the side and 3⁄4 front angles can never disagree. The side camera looks straight at the sagittal plane; the front camera sits 30° off square so depth reads and floor work is not squashed flat. A few specs round out the rig: `roll` (side plank), `twist` (russian twist), `armang` (straight-arm holds — the bell is placed at arm's length from the shoulder, so it can never be authored out of reach), `hold(deg, out)` (straight-arm bell position: `out=0` hangs, `out=1` continues the arm line, i.e. the float at the top of a swing or an overhead lockout), and `TEMPO` (one rep in ms — the app derives `seg` from it).

1. Add a metadata entry (`id`, `name`, `groups`, `level`, `cue`, `unilateral`) to `EXERCISES` in `js/data.js` — copy a similar move, strip its pose arrays — and add the matching 3D keyframe specs for that `id` in `tools/poses.py` (plus a `TEMPO` entry: one rep in ms).
2. Run `python3 tools/emit.py` — it fills in the pose blocks in `js/data.js` (metadata is preserved), sets `seg` from `TEMPO` and the keyframe count, and re-derives the motion arrows from each bell's keyframe path. It errors if any exercise in `data.js` has no spec in `poses.py`.
3. Run the checks: `node verify-anim.mjs` and `(cd tools && python3 check.py)`. CI runs both on every push, plus the app-behavior suites.

For reference, the emitted frame fields in `js/data.js`: `head [x,y]` · `spine [[neck],[hip]]` · `armsF/armsB` and `legsF/legsB` as flat joint coordinates `[x1,y1,x2,y2,x3,y3,x4,y4]` (shoulder–elbow–wrist / hip–knee–ankle–toe) · `kb [x,y]` bell center · `bw`/`bd` the projected shoulder-line and chest-depth vectors the renderer needs for the torso silhouette · `fc` the facing vector (nose direction) · `kn` the bell's depth relative to the shoulders — in an `0 -20 220 200` viewBox with the ground at y=170 (the extra 20 units of headroom are for overhead lockouts). `poses` and `posesFront` always carry the same number of keyframes so both angles animate in sync. Set `unilateral: true` for single-arm/leg moves to get automatic L/R pairing; `SINGLE_VIEW` drops the second view for a move the 3⁄4 angle adds nothing to (side plank); `KB_BACK` draws the bell behind the body (halo).

## Safety, privacy & selling

- **First-run safety notice.** Tapping Start / Resume / Repeat for the first time shows a short
  "Before you swing" acknowledgement (not medical advice · check with a doctor · learn the moves
  first · you train at your own risk). It is remembered on the device (`settings.ackAt`).
- **In-app legal screen** — Settings → *Safety notice, terms & privacy*: safety notice, plain-language
  terms, privacy policy, credits.
- **Privacy by construction** — no account, no analytics, no ads, no third-party SDK; settings and
  history live in `localStorage` and the voice uses the device's own speech synthesis. The store
  privacy answer is simply "Data Not Collected".
- **Store pack** — `docs/STORE-LISTING.md` (name, subtitle, keywords, description, review notes),
  `docs/store/*.png` (1290×2796 screenshots, regenerate with `python3 tools/make_store_shots.py`),
  `native/` (Capacitor wrapper for iOS/Android + the native-hook checklist).
- `docs/SELLING.md` is the running checklist of what is done and what still needs a human decision
  (business model, support email, repo visibility, accounts).

## Licence

Proprietary — see [`LICENSE`](LICENSE). The source is public for viewing/evaluation; no reuse,
redeployment or resale without written permission.

## Known limitations

- Timer accuracy depends on the page staying in the foreground; the app requests a wake lock and re-acquires it when you return to the tab, but if your phone locks mid-workout the session pauses until you reopen it (remaining time is wall-clock based, so nothing is lost).
- Illustrations are stylized mannequins, not photos — clear enough for the movement pattern and its flow; cue text covers the details.
