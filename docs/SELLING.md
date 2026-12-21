# Selling Swift Swing — first-pass checklist

Status of the "sellable first pass". Everything marked ✅ is in the repo now;
anything in "You decide / fill in" needs a human decision or account.

## 1. Product & legal cover (in-app) — ✅ done

- ✅ **First-run safety acknowledgement** — the first time you tap Start (or Resume / Repeat),
  a "Before you swing" dialog appears: not medical advice · check with a doctor · learn the moves
  first · you train at your own risk. "I understand — let's go" starts the workout. The
  acknowledgement is stored in settings (`settings.ackAt`) so it is shown once per device.
- ✅ **Safety & legal screen** (`Settings → Safety notice, terms & privacy`, also linked from the
  Start line and from the acknowledgement): safety notice, plain-language terms of use, privacy
  policy, credits, version.
- ✅ **Standalone legal pages** for store listings: `privacy.html`, `terms.html`, `support.html`
  (+ shared `legal.css`, cached by the service worker).
- ✅ **`LICENSE`** — proprietary, all rights reserved (public repo, no reuse without a licence).
- ✅ **Consent line** under Start on the setup screen.

## 2. Store pack — ✅ draft done

- ✅ `docs/STORE-LISTING.md` — name (29/30), subtitle (29/30), keywords (89/100), promotional text,
  full description, review notes, category/age/privacy answers, URLs.
- ✅ `docs/store/*.png` — four 1290×2796 App Store screenshots composed from real app captures
  (setup, swing workout, rest/Up Next, Moves detail). Raw captures in `docs/store/raw/`.
  Regenerate: `python3 tools/make_store_shots.py` (needs macOS Avenir Next; edit SHOTS for copy).
- ✅ Icon: `icons/icon-512.png` (already 512×512, used by the manifest).

## 3. You decide / fill in — ⚠️ before submitting

- [ ] **Business model.** Options: (a) paid app (e.g. $3.99) — simplest, no IAP code;
      (b) free + one-time unlock (e.g. $4.99) — needs an IAP product and an entitlement check;
      (c) white-label licence to coaches — no store needed.
      The app currently has **no paywall**; nothing is gated.
- [ ] **Repo / demo visibility.** The repo is public and GitHub Pages serves the full app for free.
      Selling the store build while the web app stays fully usable undercuts it. Pick one:
      keep Pages as a limited demo, make the repo private (note: Pages on a private repo needs a
      paid GitHub plan; otherwise host elsewhere or take the demo down), or keep it public as
      marketing and sell only the native app.
- [ ] **Support email.** Replace "use the developer support link…" in `privacy.html`, `terms.html`,
      `support.html`, and the in-app legal screen with a real, monitored address.
- [ ] **Copyright holder name** in `LICENSE` and the © lines if selling as a company.
- [ ] **Name check.** USPTO + App Store search for "Swift Swing" (only this repo came up on
      2026-12-21; SWIFT/SWING exist in fitness marks — avoid a logo that echoes them). Grab a domain.
- [ ] **Apple Developer Program** ($99/yr) and **Google Play Console** ($25 one-off) accounts.
- [ ] Not legal advice: have a lawyer read the safety notice/terms once before you publish if the
      app is a paid product.

## 4. Native packaging (next engineering step) — scaffolded

The web app is a PWA; stores want a real app. `native/` holds a Capacitor project skeleton that
wraps the same files (no fork of the code) — see `native/README.md` for build steps.

Native hooks worth adding (also the answer to Apple guideline 4.2 "minimum functionality" — a bare
website in a WebView gets rejected):

1. **HealthKit**: write completed workouts as `HKWorkout` (functional strength training), request
   write-only permission with a clear purpose string.
2. **Live Activity / lock-screen countdown** (ActivityKit) — timer visible with the screen off.
3. **Local notifications** for phase changes when the app is backgrounded (browser JS timers are
   throttled/suspended there; the current web build relies on staying foreground with a wake lock).
4. **Background audio / haptics** through Capacitor plugins (`@capacitor/haptics`, `@capacitor/local-notifications`).
5. **Apple Watch companion** (later) — interval timer + haptic taps.

Until (3) exists, a backgrounded native wrapper would miss its bells (Safari PWAs already do).

## 5. Pricing & positioning notes

- Category is crowded and mostly free+IAP (KBMH $29.99/mo; Kettlebell Protocol, Bellmade,
  Kettlebell Monster are free with IAP). Don't price on "it's a timer" — price on "it runs the
  session for you": zero setup, randomised, voice call-outs, two-angle form demos, offline, no data.
- Suggested: one-time unlock $4.99 (free tier: 1 muscle group or 15-min sessions) or a paid app
  at $3.99. A subscription is hard to justify at this scope.
- ASO: the listing keywords above target `kettlebell timer / interval / emom / swing`; the name
  carries "Kettlebell Timer". A 20-second demo video (swing → voice call → rest → next move) is
  the best single asset for social posts.
- Content roadmap that deepens the moat: double-kettlebell moves, complexes/flows, a "program"
  mode (multi-week), custom exercise decks, Apple Watch.

## 6. Where things live

| path | what |
|---|---|
| `index.html` | app shell + legal screen + safety dialog |
| `js/app.js` | `ensureAck()` gate, `openLegal()`, `APP_VERSION` |
| `privacy.html` `terms.html` `support.html` `legal.css` | public legal pages (store URLs) |
| `LICENSE` | proprietary licence |
| `docs/STORE-LISTING.md` | store copy pack |
| `docs/store/` | store screenshots |
| `tools/make_store_shots.py` | screenshot compositor |
| `native/` | Capacitor wrapper skeleton (see its README) |
