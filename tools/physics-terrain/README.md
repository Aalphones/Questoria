# Terrain and long-travel physical suspension
Offline authoring/solver fixtures, not a released content change. The old RC
rc-rigid-v1 config with neither optional field keeps exactly its original
simulation and physical hash (historical 480-tick checkpoint reconstructs).
Only a deliberately opted release may add suspension_profile "trail-v1" or
terrain_patches. The bounded 1–16 circular signed elevation fields use the same
four individual wheel positions, continuous squared radial profile, local
terrain velocity, spring-damper normal load and tire grip. No impulses are
scripted and no second solver is used. Physical tuning: equilibrium compression
.18 vs .09m, max .44 vs .22m; damping ratio .59 vs .68. Asset has no influence on
simulation or its hash. Individual wheel heights and real spring endpoint
separation now drive the renderer; chassis pitch and roll drive the planar
projection. Actual loaded spring speed feeds the existing contact sound gate.
The user can choose the previous profile; replays are pinned to their release.

Private current Lab RC release 02f03edaf8bea2574ff504d6f81cda58, mission
901c9666e732e399784f389a869663f5. Exact configs in rc-pilot-release.json. Proposed
content change after engine deploy and media QA: dry stage only trail-v1 (retain
existing wooden ramp); Rampen-Rodeo trail-v1 + rc_7 patches; Matschgarten
trail-v1 + rc_10 patches. Replace fixture-only sprite IDs with genuinely
validated matching registered assets. Dirt decals are not automatically used
on differently styled floors. Each circle is drawn in the exact world-space
diameter; alpha is clipped to the physical footprint. Signed relief fallback
is only for loading/failure; review raster before publishing. Preserve all
laps, gates, obstacles, other media and reward metadata. Old 20 released
courses stay unchanged; the fixtures prove rc_7/rc_10 as representative
optional future content revisions.

Actual three private Lab stages: dry full lap 2603 vs2591 ticks, spring travel
peak-to-peak .382 vs .213m; ramp stage 2408 both, travel .173m vs .137m with
same patch/short suspension; mud stage 2528 vs2530 ticks, travel .159 vs .110m
with same patch/short suspension. All gates remain reachable, paused solver
state replays exactly. Existing 20-course RC regression stays intact.

hill-track-proposals.json contains real 220m/172m Heimat route revisions and
220m Lab tractor, retaining coin list/IDs, garage/progression IDs and x goals.
The first existing steep grades were not viable on the true solver. Sam final
append matches independent true trailer validation (1818 ticks, 12/60 coins).
The wheeled proxy tests prove all proposed contours are viable and show
measured suspension travel; do not infer actual unicorn-gait validation from
the wheeled proxy. The Hill renderer already draws the exact physics
polyline, so potholes and rounded bumps are genuine terrain, not decorative
sprite collisions. Final actual mount/trailer acceptance is separate work.

    node tools/physics-terrain/run-hill.mjs
    node tools/physics-terrain/run-rc.mjs
    php tools/physics-terrain/probe.php

No browser, real device, account progress or publication was exercised.
