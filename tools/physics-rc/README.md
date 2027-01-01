# RC 2.5D profile (rc-rigid-v1)

This isolated adapter depends on Questoria Physics Core 0.21.0 plus the shared
synchronous prepare/static polyline seam. No existing content is migrated or
published by these files. Old 20 released courses stay on the original physics
until their individual new releases deliberately opt in. Never change this
profile's solver or coefficients after release without a new profile version.

## Physical contract

- One Rapier XY chassis, with rectangle mass/inertia, CCD, low-friction shell,
  forces at four separate wheel-contact anchors, and true off-center resultant
  torque. Dynamic small props (cones) receive real impulses. Rails follow the
  actual course geometry, not the rendered pixels.
- Motor torque and wheel angular momentum produce longitudinal slip. Lateral
  tire slip and longitudinal traction share one load-dependent friction circle.
  The local vertical profile integrates four spring/damper loads, pitch, roll,
  continuous authored ramp height and actual airborne/landing transition.
  Height-based Core pair exclusions apply only to separated vertical intervals.
- Surface coefficients use authored mud/ice/boost/road/shoulder geometry at
  each wheel, not raster classification. The authored boost pickup effects
  retain existing game rules; AI has no rank-based speed or force advantage.
  Bot and lane-assist controllers send throttle/brake/steer into the same tire
  model as manual input. Recovery is an actual reversing/steering manoeuvre.
- Packed 14-bit controls are quantized **before** simulation and replayed from
  initial state. The profile includes a SHA256 physical-config identity, bounded
  540-second/32,400-tick history and 100 KB checkpoint. The synchronous direct
  game reducer accepts only a reconstructed canonical result, never submitted
  pose/progress. Existing legacy 5 KB snapshots and scoring/reward rules are
  unchanged. PHP validates closed wire shape and bounds; JS performs actual
  deterministic replay verification. Cross-engine/device QA remains a pilot
  requirement before enabling real-world releases.

## Modular raster contract for asset production

The vehicle frame is world-space +X forward (nose to the right in a native
90-degree top-down image, +Y down). All artwork has transparent padding removed
for bounds calculation. Shell/body art must exclude the wheels and suspension.
The complete assembled contact footprint is 2.42 m long x 1.50 m wide; the
separate shell should be narrower than the tread track so wheels remain visible.
Anchor centers in metres: front (+0.85, ±0.60), rear (-0.85, ±0.60). Four tires
use the same separate +X-facing raster, radius 0.32 m and width 0.23 m.
A suspension raster may be registered separately, between each tire and shell.
Its extension is driven by actual compression, not a canned animation.
Register `rally_body_sprite` and `rally_tire_sprite` as protected sprite media
together; optionally `rally_suspension_sprite` with the same role. The renderer
uses actual wheel steering, spin, compression, pitch and roll. Existing
`race_sprite` remains compatible as fallback until full modular art is present.
A new release must include stylistically matching actual raster art and review
alignment in portrait/landscape, mouse/touch/controller on real devices.

## Shared sound telemetry

`rigidRallyVisual(state)` exposes Core contact events (pair, material, impulse,
relative speed, tangential impulse/slip/load) and actual car height/landing,
wheel load, ground-contact state, spin, steer, longitudinal/lateral slip,
compression and authored surface. These are the data sources for the planned
shared contact-driven sound consumer. The existing engine/landing/slip audio
reads actual wheel state for opted-in profiles; there are no new audio assets.

## Technical checks (offline only)

From repository root, with locked dependencies installed:

    node tools/physics-rc/run.mjs
    php tools/physics-rc/probe.php
    node tools/rally/physics-probe.cjs tools/physics-rc/actual-course-fixtures.json

The fixtures are all 20 real released RC course configurations (physics fields
and required prop sprite identity only), with profile opt-in added in memory for
the tests. No authenticated account, live game, game progress, replay rewards or
production data is touched. Probe covers assisted route finish, real ramp
airborne/landing, mud grip, race contacts, wheel-state reconstruction on pause,
manual acceleration/steer/reverse, same input direct game batches,
wrong-config/forged poses and progress rejection, actual cone angular impulse
and vertical clearance, plus high-speed rear CCD and side chassis impacts. The PHP fixture is an actual deterministic JS checkpoint
at Rampen-Rodeo tick480; regenerate with RC_PHP_FIXTURE=path on the runner.
