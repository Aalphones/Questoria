# Zahlen-Memory (angenommener Vorschlag 329ab9663d733c3f57f2f47d4d3cddac)
Basis: master 3b741704aaebc3281fb4eae76bb6e3e3892a86e0. Isolierter Patch,
kein zweiter Memory-Renderer, keine Veröffentlichung vor Engine-Rollout.

1. Existing inline memory optionally uses number_groups v1 in place of pairs.
   Unique integer values 1–20, 3–6 groups, 2 or 3 distinct forms chosen from
   digit/quantity/fingers. Digit rendered as actual number; quantity uses
   existing shared semantic quantity arithmetic, five/ten structure, repeated
   truthful objects; fingers use five visually verified registered isolated
   hand sprites for 1–5, combined into groups of ten and remainder, no baked
   digits. Existing seed shuffle and common card renderer remain. Existing
   pair variants, outcomes and asset behavior stay exactly as before. Numeric
   values may be bound from a generated numeric list; pair variant files
   deliberately stay scored and do not silently mix practice with assessment.
2. Versioned bounded memoryGroups checkpoint owns group identity, open card
   IDs, matched group IDs, seen and mistakes. Deterministic shuffle under
   pinned event seed; verify against current resolved values/forms. Open a
   full set before comparison, matching only same numerical value with
   different forms, no repeated card can count twice. Pause freezes mismatch
   reveal; resume keeps partial sets and previously solved groups. Invalid
   checkpoint must not award. Number practice completion is story outcome,
   no inferred learning evidence or generic scored total; legacy pair scoring
   and existing save fields unchanged. Validate authoring and media role PHP
   + TS, bounded save parser both sides, real codec/journal and seeded rule
   probes, responsive board sizing, reduced motion and genuine tactile feedback.
3. Art: reuse Numeria world card-back and matching existing object sprite.
   Actual assets for poses 1 thumb, 2 thumb+index, 3 thumb+index+middle,
   4 thumb+index+middle+ring, 5 all fingers; same palm orientation, silhouette
   guide + count QA, transparent native ≤2MP per generation. No extra digits,
   no cropped fingers, no mixed poses. Worker/reusable asset roles sprite.
4. Actual Numeria private pilot after existing arithmetic-image mission draft
   is published and new code/schema deployed: one short mission uses three
   pair forms (digit/quantity, digit/fingers, quantity/fingers) and one triple
   round on values 1–10, then optional separate 11–20 short round. Use
   actual reviewed art, simple speech instruction if genuine available, no
   timer. Preserve world map, IDs, release and rewards. Existing single draft
   owner serializes content writes. User does his own private live play after
   normal rollout; no parallel device/browser playtest tasks.

Actual verified Numeria quantity object: de2ec0f21eb2a4e097d1fcb05bb550cb.png
(384² transparent lamb sprite + answer). Hand sheet request 610ceb54582526fc7b9ffea51cd5c3f6
1536×1024, exact geometry guide 9847431b67d6cb2745082c085f76080e.png;
cardback source 231301f740138ecd86d57951e216ad01 768² matching existing
7fdc4ab6b71c06ba9c2577891a78bfe5.png floral frame. These source jobs are
not final pose assets. Pilot JSON deliberately uses fixture IDs until
independent image-count/alpha/role QA and real registered individual IDs.
Use optional card_face_asset_id (already QA-approved actual 480² parchment frame) and card_back_asset_id for numeric memory only; do not overwrite
all-world card styles without explicit authoring. Square artwork and exact
measured hit geometry verified with 6,8,9,12,18 cards across portrait,
landscape and tablet. First pilot 3–4 groups. Backend static+bound inline
values only (legacy referenced variant files remain scored; no mixed mode).
