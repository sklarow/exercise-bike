# Yesoul S3 BLE telemetry PoC

Read-only proof of concept that talks directly to a Yesoul S3 indoor bike over Bluetooth LE, without the vendor app. Two ways to use it:

- **CLI (macOS)** — find the bike, dump its full GATT profile, and stream decoded telemetry to the terminal.
- **Web dashboard (Android / Chrome)** — a glanceable phone or tablet dashboard that connects to the bike directly via Web Bluetooth. No backend, no Mac required while riding.

## What the research found

The S3 is a standard **Bluetooth FTMS** (Fitness Machine Service) device, so no proprietary protocol is needed for reading.

| Fact | Detail |
|---|---|
| Advertising name | `YESOUL<serial>` on the tested unit (observed `YESOUL2802298`); other units report `YS_G1_xxxxxx` |
| Service | FTMS `0x1826` |
| Data characteristic | Indoor Bike Data `0x2AD2` (notify) |
| Manufacturer | `FUJIAN YESOUL` via Device Information `0x180A` / `0x2A29` (some units have a Huawei console) |
| Resistance | Manual knob with 100 levels; reported over BLE as 0-100, but **not settable** |
| Third-party apps | Yesoul officially supports Zwift / Kinomap / ROUVY |

Evidence: [qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift), which matches `YS_G1_` in `src/devices/bluetooth.cpp`; [TrackMyIndoorWorkout](https://deepwiki.com/TrackMyIndoorWorkout/TrackMyIndoorWorkout/3-workout-recording-system), which has an explicit Yesoul S3 descriptor and S3 packet fixtures; [Yesoul's third-party app guide](https://support.yesoulfitness.com/hc/en-001/articles/53047667311387-How-to-Connect-Your-YESOUL-Bike-to-Third-Party-Cycling-Apps-Kinomap-Zwift-ROUVY).

Some older Yesoul models (S1/M1) use a legacy proprietary service (`0xFFF0` service, `0xFFF1` write, `0xFFF4` notify) instead of FTMS. `npm run dump` reports whether that service is present on this unit.

### Confirmed on a real S3

- Two interleaved packet shapes arrive at about 1 Hz, matching the predicted Type A and Type B layouts. Run with `--json` to confirm the raw flags and lengths.
- Resistance tracks the manual knob on a 0-100 scale (16 through 100 were observed) and power rises with it: ~35 W at level 16, ~163 W at level 99.
- When pedaling stops, the bike **auto-pauses**: elapsed time, distance, and calories freeze while it keeps sending the same idle frame (0 rpm, 0 W). Values in the terminal therefore stop advancing even though notifications continue.

### Device profile of the tested unit

From `npm run dump` on `YESOUL2802298`:

| Field | Value |
|---|---|
| Model | `ys-001` |
| Manufacturer | `YESOUL` |
| Hardware | `STAYTRUE_S1_MAIN_V1.01` |
| Firmware / software | `V135` / `V4.0.2_20220112` |
| Battery service (`0x180F`) | present; 79% when dumped |
| FTMS features | Cadence, Total Distance, Resistance Level, Expended Energy, Elapsed Time, Power Measurement |
| Target-setting features | **none** |
| Supported resistance range | 0.0 - 100.0, increment 1.0 |
| Supported speed range | 7.59 - 94.94 km/h |
| Supported power range | 0 - 999 W |
| Heart rate | not supported (range 0 - 0) |

Consequences:

- `target=0x00000000` means the FTMS Control Point has no target resistance/speed/power support. The manual knob is the only resistance input.
- The bike never sets Average Speed, Heart Rate, MET, or Remaining Time in its data packets, so the decoder simply omits those fields.
- Training Status (`0x2AD3`) reports Idle while the bike is auto-paused — a cleaner idle signal than watching the timer freeze.
- The legacy Yesoul service (`0xFFF0`) is present alongside FTMS. `0xFFF1`, `0xFFF3`, and `0xFFF5` are readable and all return `f5 10 10 20 f6`, which looks like a framed `0xF5 ... 0xF6` command/state buffer. Unresolved, and not needed for telemetry.
- `0xD18D2C10-C44C-11E8-A355-529269FB1459` is Huawei's "Fitness Extension Data" write channel. Per [Huawei's documentation](https://developer.huawei.com/consumer/en/doc/HMSCore-Guides-V5/extension-data-0000001050145332-V5), it carries phone-side heart rate, calories, and step count to the machine's display; on treadmills it also carries an unlock code. Nothing here needs it.
- Service `0xFAB0` (write/notify characteristics, unidentified) remains unknown.

### The key quirk: two alternating packet types

Neither packet contains everything, so the decoder merges the latest of each into one state.

**Type A** — 6 bytes, flags `0x0800`: instantaneous speed + elapsed time

| Raw | Decoded |
|---|---|
| `00 08 16 0A 35 00` | 25.82 km/h, 53 s |
| `00 08 28 08 77 00` | 20.88 km/h, 119 s |

**Type B** — 18 bytes, flags `0x01F5`: cadence + distance + resistance + power + energy

| Raw | Decoded |
|---|---|
| `F5 01 88 00 F6 00 00 35 00 6B 00 47 00 04 00 FF FF FF` | 68 rpm, 246 m, res 53, 107 W, avg 71 W, 4 kcal |
| `F5 01 6E 00 84 02 00 34 00 4C 00 57 00 0D 00 FF FF FF` | 55 rpm, 644 m, res 52, 76 W, avg 87 W, 13 kcal |

Observed resistance values (52–53) fit a 0–100 scale. `0xFFFF` and `0xFF` are "unavailable" sentinels.

### Decode order (FTMS 1.0)

Flags are uint16 little-endian. Bit 0 is inverted — speed is present when bit 0 is **clear**. Fields are then consumed sequentially, only when their bit is set:

1. bit 0=0 → Instantaneous Speed, uint16, ÷100 km/h
2. bit 1 → Average Speed, uint16, ÷100 km/h
3. bit 2 → Instantaneous Cadence, uint16, ÷2 rpm
4. bit 3 → Average Cadence, uint16, ÷2 rpm
5. bit 4 → Total Distance, uint24, m
6. bit 5 → Resistance Level, **sint16**
7. bit 6 → Instantaneous Power, sint16, W
8. bit 7 → Average Power, sint16, W
9. bit 8 → Total Energy uint16 + Energy/Hour uint16 + Energy/Minute uint8
10. bit 9 → Heart Rate, uint8
11. bit 10 → Metabolic Equivalent, uint8, ÷10
12. bit 11 → Elapsed Time, uint16, s
13. bit 12 → Remaining Time, uint16, s

Resistance being sint16 rather than uint8 is verified against the captured packets: with uint8 the power value lands at the wrong offset.

## Setup

Requires Node 18+ (developed on Node 24). The CLI needs macOS (CoreBluetooth via noble); the web dashboard is static and runs in Chrome/Edge on Android or desktop. Dependencies are prebuilt — no compilation.

```bash
npm install
npm test        # domain, config, architecture, and web-pure tests; no bike needed
npm run check   # tests + root/web typechecks + production build
```

The first CLI run triggers a macOS Bluetooth permission prompt for your terminal. If it never appears, enable the terminal under **System Settings → Privacy & Security → Bluetooth**.

## Usage

```bash
npm run scan                 # list nearby BLE devices and flag the bike
npm run dump                 # connect and print the full GATT tree
npm run live                 # stream decoded telemetry
```

All commands accept `--name <substring>` (pick a device by advertised name) and `--timeout <seconds>` (scan duration, default 10).

`live` also accepts:

- `--json` — one JSON object per notification, including raw hex. Ideal for capture:
  ```bash
  mkdir -p logs && npm run live -- --json | tee logs/session.jsonl
  ```
- `--raw` — append packet hex to each human-readable line.

Example `live` output:

```
[18:04:12.3]   25.82 km/h    68 rpm    107 W     246 m     4 kcal  res  53  t 0:53
```

## Web dashboard (Android / Chrome)

`web/` is a static single-page dashboard that connects to the bike directly with Web Bluetooth — no server, no backend. The tablet talks to the bike itself.

```bash
npm run web:dev      # local dev server (Vite prints the URL)
npm run web:build    # static output in web/dist
npm run web:preview  # serve the production build locally
```

The app opens on the **Ride** view. The **Metrics** view, opened from the menu, shows **Power** as the hero figure, then Cadence, Speed, Resistance (with a meter), Elapsed, Distance, and Calories. A status dot on the top-left menu button reflects the connection, and the activity chip flips to **Idle** when the bike auto-pauses, so frozen totals aren't mistaken for a bug. It reconnects without the device chooser after the first grant, and keeps the screen awake while connected.

The top-left **hamburger menu** is a touch-first app launcher: connection/activity status and battery at the top, then large square cards for **Ride / Programs / Metrics** and **Appearance**, with a full-width **Connect** button below. There is no title bar. That keeps the top of the page for telemetry and program guidance instead of permanent chrome: only the menu button (and, in mock mode, the Sim pill at the top right) floats there.

### Ride view

The app opens on **Ride** — a full-screen **Three.js** neon road: a real perspective camera, gradient sky, bloom-lit road edges, instanced neon poles, and milestone signs. The road runs through a static low-poly **cyberpunk terrain** — seeded ridges, valleys, tilted slabs and a neon grid that follows every facet — with sparse wireframe monoliths on the outer slopes. The terrain is generated once for the full loop, so it doesn't pop in or stream while riding. The road is driven by a smoothed speed and gently reconciled to **actual distance travelled**, so 1 Hz telemetry doesn't make the camera pulse, with procedural curves. Its slope is **resistance-driven**: resistance 40 is flat, every level adds 0.15% grade (0 → −6%, 100 → +9%), and the old fixed sine hills are gone so neutral resistance is level. The rendered incline is exaggerated **2.5×** for an arcade feel, while the camera follows only part of the slope so the climbs stay visible. In programs the grade follows the phase's **planned target resistance** — the band midpoint for timed phases, the displayed target for distance segments; in free ride it follows the live knob. The grade is visual only and does not change speed, distance, power, or scoring. Displayed cadence and speed use a rolling **3-second average**, and the scene eases acceleration and coasts when braking, so raw RPM jitter doesn't flicker the readout or the road.

A compact **AVG** line sits below **cadence, resistance, heart rate, speed and calories**. The values are time-weighted over the current displayed session; the calories line shows average kcal/h from accumulated energy over the sampled time. Averages reset with the session stats: free-ride reset, program start/stop/finish, or a new connection. Heart-rate time is only counted while a heart-rate reading exists.

The **phase clock sits centered at the top** — `Phase: <name>`, the current targets, and a big, just-the-number countdown. Timed programs show cadence and resistance; distance programs show only the resistance target and a metres/kilometres countdown. On each new phase after the first, the title slides in and the countdown glows violet for the opening cue window (10 seconds timed, 50 metres distance); the last 10 seconds / 50 metres blink red. Timed programs also show a neon-purple **Adjust your cadence and resistance** cue; distance programs keep the cue suppressed and rely on the target plus the blocked or free-transition note. A transparent **Material 3-style deck floats at the bottom** with no panel or outline: the primary row is **cadence, resistance, heart rate, and Program left** ( **Distance left** plus a small **RACE** clock for distance programs); the secondary row is power, speed, distance, and calories at equal size. Both rows sit in a centered band with centered values, so they stay clear of the road edges. Resistance feedback sits right under the value as a compact chip — green on target, amber and blinking out of range; timed programs also show cadence feedback, while distance programs leave cadence as plain telemetry. The heart-rate number takes its five-zone colour. Large icon-only Pause/Stop controls sit at the top right (the Sim pill moves just below them); the pause icon stays a pause icon and blinks red while paused. In free ride, a **Reset** control replaces them; it asks for confirmation, then zeroes the app's elapsed time, distance, and calories and restarts the distance-based road trip. These are display-session counters — the bike's own totals are never written. **Stop asks for confirmation** before discarding progress. Milestone signs appear every 500 m, hung over the center of the road between their two marker poles; larger markers mark 1 km and 10 km, and their labels keep count across track loops.

The neon palette follows the five heart-rate zones (zone 1 light blue, 2 green, 3 yellow, 4 orange, 5 red) and the glow beats at the current heart rate, with stronger modulation at higher intensity. Without a heart-rate signal, the road edges, poles, streaks, and horizon sweep through a rainbow whose hue advances with pedal revolutions: it quickens with cadence and freezes when you stop. The mock panel drives this today; the Polar H9 will feed the same value.

The scene is a lazy-loaded Three.js chunk; after the first visit the service worker caches it for later rides.

### Programs

Choose **Programs** from the menu to run structured workouts — it never writes to the bike. Two built-ins share one data-driven card grid and modal; Start buttons are disabled while any program is active.

- **Cadence HIIT** is the 10-minute timed program: a 2-minute warm-up, four alternating climb/power/sprint intervals with recoveries, and a cool-down. The card headlines **10:00**, the name, and **4 intervals / 9 phases**.
- **Neon Flow** is a 3 km arcade distance time trial: Warm-Up 750 m → First Climb 800 m → Power Push 750 m → Cool-Down 700 m. Every segment is at least 700 m, with two intervals and one displayed resistance target per segment. The card headlines **3 km**, the name, and **2 intervals / 4 segments**.

**Show more info** opens a centered modal with the description, tappable timeline, and full plan. Timed phases show their time range, cadence, effort, resistance, and focus. Distance segments show only their distance range and resistance target — no cadence suggestions or focus copy. A live panel appears above the grid while a program is active and reflects the running program.

- **Start program** switches to the Ride view, resets the displayed distance and calories for the new session, and begins a fixed **30-second Initial Adjustment**, showing the first phase's targets. It waits for pedaling if the bike is idle and holds if activity stops. The adjustment is excluded from every result: timed-program scoring starts with the first phase, and distance programs start their progress and **RACE** clock at zero after it. Stopping or finishing the program resets the displayed distance and calories again for the next free ride.
- **Timed targets:** effort 1–10 maps to the bike's 0–100 scale at ×10. Point efforts get a ±5 window (8/10 → 75–85); explicit ranges pass through (warm-up 3–4 → 30–40). The Sprint's cadence is open-ended (100–110+) and resistance remains the manual knob.
- **Distance gate:** the reported resistance may round to **target ±1** to absorb the knob's imprecision; the tolerance is not shown as a range. Outside that window, program distance and the **Distance** readout stay frozen while the RACE clock continues, so wrong resistance costs time without padding the total. Segment progress is capped at its boundary, so the next segment must be earned against its own target. Backward samples and jumps over 250 m are ignored rather than credited.
- **Free transition:** the final **200 m before a new segment** is resistance-free. Program distance keeps advancing while the ride displays the next resistance and targets feedback against it, giving the rider time to turn the knob without losing the race. The final segment has no next phase and stays locked to the end.
- **Program elevation:** the road grade uses the planned target, not the rider's actual knob, so it is repeatable. Timed phases use the midpoint of their resistance band; distance segments use their displayed target. In free ride the grade follows the live knob.
- **Phase clock + ride deck:** `Phase: <name>`, the current targets, and a big, unlabeled countdown are centered at the top. Timed programs show cadence + resistance with a violet 10-second opening cue and adjust copy; distance programs show only resistance with a distance countdown and no cadence/focus cue. In the free transition, the target label changes to **Next resistance** and names the coming segment. Distance segments glow violet for their first 50 m and blink red for their last 50 m; timed phases use 10 seconds. The bottom deck has cadence, resistance, heart rate, and **Program left** — or **Distance left** with a small **RACE 3:42** line for distance programs — then power, speed, distance, and calories. During a distance program the **Distance** tile shows credited program distance, starting at zero after the adjustment and ending at exactly 3 km. Feedback under resistance is green on target or amber and blinking out of range; in the free transition it follows the next target. Timed programs keep cadence feedback, while distance programs keep current cadence and its AVG line as plain telemetry. The heart-rate number takes its five-zone colour. Large icon-only Pause/Stop controls sit at the top right, with Sim beneath in mock mode. When paused, the pause icon blinks red; pressing it resumes. Stop opens a confirmation that warns the program progress will be lost. Free ride has a Reset control in their place.
- **Auto-pause with the bike:** the program switches to auto-paused 3 seconds after activity stops (bike idle or disconnected) and resumes automatically when pedaling returns. Distance progress and RACE time count only active pedaling; paused time is excluded. Manual Pause stays paused until the pause button or Stop. The program keeps advancing while you switch tabs.
- **Finish:** timed programs show the 0–100 **score**, grade, cadence/resistance on-target breakdown, and score-scaled confetti. Distance programs skip scoring and show the **finish time** and final **3 km** program distance instead, with fixed confetti; the finish stats freeze at completion. Done returns to Programs. There are no saved best times, rankings, or progress history in this build; no audio either — RPM-synced music remains future work.
- **Score, timed programs only:** one sample per active program second. Each sample is 50% cadence and 50% resistance: full credit inside the target band, fading linearly to zero over a 10 rpm / 10 resistance-level near-miss window. The 30-second Initial Adjustment, the first 10 seconds of each phase, and paused time are excluded. On-target percentages are strict time-in-band and are shown separately from the score.

For quick testing, append `?programSpeed=30` to scale the Initial Adjustment and timed-program clock — useful with `?mock=1` to cycle through intervals and reach a timed finish in seconds. Distance progress and its RACE clock use real distance and seconds and are not accelerated by this flag.

### Heart-rate profile

The metrics view has an age setting. Max heart rate uses **MHR = 220 − age**, stored locally, and the five zones use the standard 50/60/70/80/90% bands. The age drives the zone readout, the ride-deck heart-rate tile, and the ride palette.

### Simulation mode

Append `?mock=1` to the URL to open a simulation panel (reopened from the **Sim** pill at the top right, under the ride's Pause/Stop controls) with sliders for cadence, power, resistance, and heart rate, plus a **Heart-rate sensor** toggle, idle, and auto-vary modes. Uncheck the sensor to exercise the no-strap UI and the cadence rainbow. It feeds the same state as live BLE data, so every view — including the road — can be exercised without a workout, and it shows the current heart-rate zone. The menu shows the **Simulated** connection chip; **Connect** there stops the simulation and connects the real bike.

### Install on the tablet (PWA)

The deployed dashboard is an installable **Progressive Web App**. On the tablet's Chrome, open the site, then use Chrome's **Install app** action (⋮ menu or the install icon in the address bar). The app menu also has an **Install app** button: when Chrome offers its native prompt it opens that; otherwise it shows the install steps (including the Incognito warning) and, on Android, an **Open this page in Chrome** link. Launch the installed app from the home screen and it opens **standalone — no address bar** — with the status bar and safe areas accounted for.

- Web Bluetooth works inside the installed app; grant **Nearby devices** when prompted.
- A build-generated service worker caches the app shell, hashed assets, and install icons in production builds. After the first online load, the interface can open with no network — useful if Wi-Fi drops while the bike is still connected over Bluetooth. The cache name is derived from the emitted bundle, so a new deploy replaces the old cache on the next online load.
- The install option only appears on HTTPS (or localhost in a production preview). It is not shown when the app is already installed.

If Chrome Android has no Install entry:

1. Open the page directly in Chrome — not from a link preview, social app, or in-app browser. Chrome may label the action **Install app**, **Add to Home screen**, or **Install and create shortcut**.
2. Use a normal tab (not Incognito), make sure **Desktop site** is off, and update Chrome.
3. If an older shortcut or app named Yesoul exists, remove it from the home screen and Android Settings → Apps, clear the site's Chrome storage, reload, and try again.
4. Chrome only offers installation after its installability checks and engagement heuristics pass; keep the tab open briefly and interact with it.

Requirements and notes:

- Chrome or Edge on Android (or desktop). Web Bluetooth is **not** available in Safari, Firefox, or any iOS browser.
- The page must be served over **HTTPS or localhost**; a LAN IP over plain HTTP will not expose the API.
- On Android 12+ grant the **Nearby devices** permission; on older versions, Location must be on for BLE scanning.
- The bike accepts one connection at a time — close the YESOUL app first.
- Pedal once to wake the bike before tapping Connect.

### Hosting

`.github/workflows/pages.yml` builds `web/` and deploys `web/dist` to GitHub Pages on every push to `main`, at `https://sklarow.github.io/exercise-bike/`. The page is static and sends no data anywhere. The manifest and service worker are generated during `npm run web:build` from `web/src/config/pwa.config.ts`, the token file, and the emitted bundle (see the Vite plugin in `vite.config.mts`); the favicon and icons are copied from `web/public`. The service worker registers only in production builds, so local dev does not cache between edits.

## Recommended first run

1. `npm test` — confirms the decoder against the Yesoul S3 packet fixtures.
2. `npm run scan` — look for an entry named `YESOUL*` or `YS_G1_*`. Pedal once if nothing shows.
3. `npm run dump` — save the output. This is the authoritative profile of the unit: services, firmware strings, FTMS feature bits, supported ranges, and whether the legacy `0xFFF0` service exists.
4. `npm run live` — pedal and compare against the bike's own console. Turn the resistance knob and watch the reported value change.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `No BLE devices found` | Bike asleep (pedal once), or Bluetooth is off |
| `No Yesoul bike found` | The YESOUL phone app holds the single BLE connection — force-quit it |
| `Bluetooth access denied` | Enable your terminal under System Settings → Privacy & Security → Bluetooth |
| FTMS service not found | Run `npm run dump`. If the unit only exposes `0xFFF0`, it uses the legacy protocol — port `yesoulbike.cpp` from qdomyos-zwift |
| Multiple FTMS devices found | Pass `--name <substring>` |

## Notes on macOS BLE

- macOS identifies peripherals by a host-specific UUID, not a MAC address; `peripheral.id` is that UUID.
- CoreBluetooth returns an empty `advertisement.serviceUuids` for every device. Detection therefore uses the advertised name and manufacturer data first, then falls back to a **service-filtered scan** for FTMS `0x1826`, which lets CoreBluetooth do the matching.
- Manufacturer data is available — the scan output prints the company id (Yesoul's legacy id is `0x027D`).

## Architecture

The codebase is layered so the tested protocol/workout core stays platform-free and the browser and Node runtimes can evolve separately. See `docs/adr/001-layered-architecture-and-theme-tokens.md` for the rationale.

| Layer | Location | Rule |
|---|---|---|
| Configuration | `src/config`, `web/src/config` | Typed, immutable policy: protocol UUIDs/scales, telemetry windows, workout tolerances, storage/query keys, render budgets, PWA identity. No DOM or Node access. |
| Pure helpers | `src/format` | Formatting, numeric/range helpers, UUID normalization. May depend on config only. |
| Domain | `src/domain` | Pure FTMS decoding, telemetry merge, metrics, workout catalog/phase/targets/scoring, grade math. No browser, Node, or Three.js imports. |
| Ports | `src/ports` | Small interfaces for clock, telemetry source, storage, BLE scanning/connection, and GATT exploration. No implementations. |
| Services | `src/services` | Session tracking, workout sessions, profiles, device ranking. Injected clock/ports; no DOM or hardware. |
| Adapters | `src/adapters/noble`, `web/src/adapters` | Concrete BLE/storage implementations. No UI imports. |
| CLI | `src/cli` | Pure options, command registry, and presenters; `src/cli/main.ts` is the only Node composition root. Commands reach hardware only through ports. |
| Web app | `web/src/app`, `web/src/state`, `web/src/platform`, `web/src/theme` | Composition, typed store, browser platform services, and the theme bridge/controller. |
| UI | `web/src/ui` | Views, templates, dialogs, and presenters. No hardware adapters or render imports. |
| Render | `web/src/render` | Renderer port/host, Three.js features, and canvas effects. No UI, app, or adapter imports. |
| Entry points | `src/index.ts`, `web/src/main.ts` | Composition only: construct, wire, start, and dispose. |

`npm test` includes architecture checks that enforce the non-negotiable boundary: shared `config`, `domain`, `format`, `ports`, and `services` code has no external packages, browser globals, Node built-ins, adapters, or CLI imports. It also checks UI/render/adapters separation, that noble imports stay inside its adapter, and that storage/query keys and color literals come from their config/token sources.

### Configuration and tokens

- Business and protocol policy: `src/config/*.config.ts`
- Web app/render/simulation/PWA policy: `web/src/config/*.config.ts`
- Design tokens: `web/src/styles/tokens.css` is the canonical color, spacing, type, motion, and layering source. CSS reads the variables directly; JS/Three/canvas code reads them through `web/src/theme/bridge.ts`.
- PWA manifest, service worker, theme-color meta, prepaint theme key, and app name are generated at dev/build time from `web/src/config/pwa.config.ts` and the token file by `vite.config.mts`. Cache names hash the emitted bundle, so offline reloads work after one online load and a new deploy purges the old cache.
- `web/index.html` is a minimal shell; app markup lives in `web/src/ui/templates/*.html` and mounts at boot.

### Verification

```bash
npm run check       # tests, root/web typechecks, production build
npm run web:dev     # dashboard on the Vite dev server
npm run web:preview # production build; test install and offline here
```

Browser behavior is verified with the `playwright-cli` skill (never Playwright packages): use `?mock=1` for simulated telemetry, `?programSpeed=100` to reach a program finish quickly, and exercise menus/dialogs/focus plus the production preview offline after the service worker takes control. Real-hardware CLI checks (`npm run scan`, `dump`, `live`) require the bike and are run manually.

## Project layout

```
src/                         # shared, runtime-neutral code
  config/                    typed protocol/device/telemetry/workout/HR/grade/CLI policy
  domain/
    telemetry/               FTMS decode, merge, types, packet fixtures
    metrics/                 heart-rate zones, rolling/session averages
    workout/                 catalog, phases, targets, scoring, types
    elevation/               resistance -> grade and camera-relative lift
  format/                    duration/distance/workout/range/numeric/UUID/byte helpers
  ports/                     clock, telemetry source, storage, BLE/GATT contracts
  services/                  session tracker, workout session, profile, device ranking
  adapters/noble/            noble scanner/connection/GATT reader + peripheral registry
  cli/                       options, command registry, presenters, Node composition
  platform/async.ts          timeout/delay helpers for the Node adapter
  index.ts                   CLI entry (calls the CLI composition root)
  config.test.ts             config invariants
  architecture.test.ts       layer boundary enforcement
  theme-contract.test.ts     token/CSS/renderer color contract

web/
  index.html                 minimal shell (templates mount into #app-root)
  src/
    main.ts                  browser composition root
    adapters/                Web Bluetooth, mock telemetry source, local storage
    app/                     telemetry source factory
    config/                  app/simulation/render/UI/PWA config
    platform/                clock, Bluetooth support, PWA platform
    pwa/                     build-time manifest/service-worker/token generators
    render/
      ride-renderer.ts       renderer port + null renderer
      host.ts                lazy scene host, fallback, teardown
      three/                 engine, road, terrain, poles, milestones, streaks, sky, motion, palette, elevation
      effects/               confetti + shared RAF/canvas/motion primitives
    state/                   typed store
    theme/                   token names, runtime bridge, controller, zone colours
    ui/                      views, dialogs, templates, program presenters
    styles/                  tokens.css + layered base/layout/components/views/motion CSS
  public/                    favicon and PWA icons (manifest and service worker are generated)

docs/adr/                    architecture decision records
vite.config.mts              web build + PWA generation
.github/workflows/pages.yml  GitHub Pages deploy
```

## Out of scope

Electronic resistance control (the S3 knob is manual), Zwift bridging, custom/imported programs and a program editor, saved distance-program best times/leaderboards, audio cues and RPM-synced music, HR-driven program targets, workout recording/export, charts, and heart-rate strap pairing. The decoders in `src/domain/telemetry` and the workout model in `src/domain/workout` are the reusable cores for those.
