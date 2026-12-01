# ADR 002: A second BLE source for the heart-rate strap

- Status: Accepted
- Date: 2026-12-01

## Context

The Yesoul S3 does not report heart rate. The dashboard already has a complete
HR display path — ride tile, zone colours, session average, Three.js palette —
but only the mock fed it. A Polar H9 chest strap now needs to provide HR while
the bike continues to provide cadence, power, resistance, and distance.

The existing `TelemetrySource` contract owns the bike session: one source, one
raw state, one subscription, and a `disconnected` event that tears down the
session. It also feeds `SessionTracker.ingest()` on every `data` event, and
`RollingAverage` is count-weighted. Routing strap notifications through that
stream would either fake bike packets, add extra ingest calls that skew
cadence/speed smoothing, or make a strap dropout end the ride.

Web Bluetooth adds two constraints: `requestDevice()` requires user activation
and returns one device, and the bike already owns a single saved-device key.
The strap therefore needs a separate pairing gesture, a second saved ID, and a
lifecycle that can run alongside — not inside — the bike source.

## Decision

1. **Use a separate `HeartRateSource` port.** It has connect/disconnect/
   subscribe, but its events are heart-rate samples, battery, diagnostics, and
   a local disconnect. It never enters `TelemetryController` as a bike event.
2. **Resolve HR at bike-snapshot time.** `TelemetryController` keeps its raw
   bike state bike-only and asks an injected `HeartRateProvider` for a fresh
   bpm for each bike `data` event. The bpm is written only into the sample
   passed to `SessionTracker.ingest()`, so the returned snapshot, zone display,
   averages, and renderer see it while the bike data-event rate and
   count-weighted smoothing are unchanged. The snapshot reports
   `heartRateOrigin: 'strap' | 'bike'`.
3. **Define freshness and precedence in a service.** `HeartRateController`
   timestamps samples with the injected clock. A bpm is valid only when the
   strap is connected, in contact (or contact is unsupported), within
   `15..255`, and at most 3 seconds old. A fresh strap bpm wins; otherwise the
   bike's own HR is used; otherwise HR is absent. Contact loss takes effect
   immediately; staleness is evaluated on the next bike pull.
4. **Keep the strap lifecycle independent.** The strap has its own saved ID
   (`yesoul-hr-device-id`), its own menu button/chip/help panel, and its own
   connect/disconnect/forget/pair-new actions. A strap drop leaves the bike
   session running. Connecting or dropping the strap mid-ride does not reset
   session stats, averages, or the scene. A bike disconnect leaves the strap
   connected.
5. **Generate the same merge path in mock mode.** A `MockHeartRateSource`
   reads the simulation inputs and emits 1 Hz samples; the mock bike keeps its
   own HR as a fallback. The simulation panel can toggle the simulated strap
   independently, so fallback and no-HR behaviour are testable without
   hardware.
6. **Expose the strap in the CLI.** A noble `HeartRateNotifications` adapter
   subscribes to 0x180D/0x2A37, and `npm run hr` streams decoded bpm, contact,
   RR intervals, and energy using the same pure decoder.

## Consequences

- The pure `0x2A37` decoder, HR controller, and merge policy are testable in
  Node with fake sources and clocks; the browser adapter only handles GATT.
- Session smoothing, averages, scoring, and the bike raw-state reset semantics
  are untouched.
- The strap requires a separate user gesture and saved-device permission; the
  UI must recover with Pair new/Forget when the saved device disappears.
- RR intervals are decoded and carried through samples but not displayed yet,
  so future HRV work needs no adapter or parser changes.
- Strap battery and errors are separate from the bike battery/error slots, and
  a strap failure never masquerades as a bike disconnect.

## Alternatives considered

- **Reuse `TelemetrySource` for the strap.** Rejected: its `data` event carries
  bike fields and its `disconnected` event is terminal, so the strap would
  either add ingest calls or tear down the ride.
- **Composite TelemetrySource owning bike + strap.** Rejected for this
  iteration: it hides two independent lifecycles behind one connect, makes
  mid-ride strap attachment awkward, and still needs source-scoped battery/
  error handling.
- **Multi-source controller with source-tagged events.** Rejected as more
  surface than needed for one auxiliary scalar; it would change snapshots,
  handlers, and app state far beyond HR.
- **Auto-connect the strap with the bike.** Rejected: two chooser calls in one
  click are fragile, and a missing strap should not make the bike connection
  feel broken.
