# Physics Core: Platformer, profile v1

The existing platformer map, checkpoint, collectible IDs, powers, jump/coyote/buffer and
keyboard/touch/controller input contract stay intact when `physics_profile` is absent.
With an explicit v1 profile, the shared deterministic 2D Rapier Core owns props,
material contacts, gravity, hinge/rope/slider/spring constraints and sensor events.
The legacy player locomotion controller queries the real rotated circle/box contact
geometry; touching, pushing, landing and standing produce bounded impulses on the
props. Solid cells are merged into static Core rectangles at 0.5 m per tile.
The adapter currently requires fixed solid/air maps (no authored magic, learning
gates, breakable/glowing terrain, one-way platforms or critters). No replacement
engine, no scripts, no new learning requirement. Existing games do not opt in.

A named exit sensor is a physical puzzle objective. Each sensor latches when a genuine
dynamic-body contact is emitted by the Core. Different bodies can satisfy it. The
plate reaction sprite/halo, door illumination, optional world repair sound and
particles follow the contact, not a separately scripted solution. Reduced motion
suppresses decorative particles/waves, not physical motion; hints illuminate the
actual untriggered plate. Renderer anchors, collider bounds and joint connection
points come from the same world data.

The profile stores a bounded versioned replay of **controller-generated contact
intents**, not WASM snapshots, raw arbitrary actions or trusted reward results.
Replay identity binds the solver configuration plus actual exit sensors, route
start/door and checkpoint cells. The browser rebuilds the same world via Core, and
replays only contact impulses at the recorded cadence/point within the actual
collider. Legacy climb checkpoints and found IDs remain in the same nested save,
with absent field for legacy. Reload starts at the same authored checkpoint and
reconstructs the physics state; in-session pause does not advance ticks; manual
checkpoint return/fall restores the matching physical snapshot. A corrupt or
foreign checkpoint is never silently accepted: retry or explicitly reset the
physics checkpoint, retaining recorded finds. The bounded replay limit resets to
start with an indication and persists a consistent checkpoint.

The actual pilot data used by the headless probes is
`tools/platformer/physics-pilot.json` (28 x 10, fixed ground, ball/crate, rope
pendulum, physical pressure plate, original-format collectible/checkpoint/door).
Two genuine approaches from the **same start**:
1. Walk/push the ball onto the plate.
2. Jump over ball and crate, turn, and push the crate onto that same plate.

The player can then continue to the restored checkpoint and door. The second probe
uses a hinged plank and verifies rotation from the player's actual landing/weight,
not a programmed animation. The fixture media names are **art requirements**, not
existing files or permission to publish: ball and crate cleanly freestanding,
plate idle/activated pair matched to same footprint, pendulum silhouette with
anchor center, separately rendered neutral room/background in the world style.
Later content work should supply actual appropriate assets; do not activate any
existing production level merely to insert this fixture.

Run the technical checks:
- `node tools/platformer/physics-probe.mjs`: actual solver, both routes from the same
  initial position, rope constraint/motion, hinge response, exact replay and snapshot
  restore, real checkpoint resume and no repeated door/find.
- `node tools/platformer/physics-save-probe.cjs`: actual recorded pilot checkpoint
  fixture through save codec and journal, malformed replay rejection, legacy save
  compatibility and no reward/event advance during save update.
- `php tools/platformer/physics-probe.php`: actual PHP authoring and save validator,
  real fixture accepted and seven invalid configurations/five invalid saves rejected.
- `node tools/platformer/probe.cjs regeln` and `aufbau`: original control and level
  structure regression checks.
- `RECORD_PLATFORMER_PILOT=1 node tools/platformer/physics-probe.mjs` regenerates
  the exact persisted checkpoint in the regression fixture.

No live level publication, device playthrough, or visual/audio acceptance is
represented by these headless checks. 3D later implements the same dimensioned Core
contracts; this adapter is explicitly 2D. Water/rails/winches/rewind/melting and
auto-runner puzzle zones remain follow-up profile modules, not fake versions here.
