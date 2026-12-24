const fs = require('fs'); const {execFileSync} = require('child_process');
const style = 'Contemporary 3D animated feature film look set in a present-day European city, original character designs, expressive faces, clean modern shapes, clear silhouettes and slightly exaggerated gestures, vivid colours, warm evening light against deep teal shadows, fine realistic fabric textures.';
const sicht = 'It stands on its own square plot that reads as a flat diamond, one corner pointing straight down towards the viewer. The camera looks down from the front corner at a classic two-to-one isometric angle like a building in a city-building strategy game, so the left facade and the right facade are both fully visible and all vertical lines stay parallel.';
const ende = 'Rich hand-crafted detail in every corner, crisp edges, sunlight from the upper left with a soft shadow kept inside the plot. The yard lies deserted, every sign is a plain blank board. The whole object floats centred with a wide empty margin on a plain pure white background.';
const h = (n, was) => [n, `Isometric game building sprite: ${was} ${sicht} ${style} ${ende}`];
const jobs = [
  h('haus-1', 'a tiny crooked one-storey cottage with a patched terracotta tile roof, ochre plaster walls, a blue wooden door, one round attic window with warm light, a small vegetable patch, a wooden fence and a rain barrel.'),
  h('haus-2', 'a charming two-storey half-timbered house with a steep terracotta roof, two dormer windows, green shutters, flower boxes, a small brick extension, a bicycle leaning at the wall and a washing line with colourful cloth in the yard.'),
  h('haus-3', 'an elegant four-storey corner townhouse with brick and cream plaster, wrought-iron balconies full of plants, a slate mansard roof with a rooftop garden and string lights, striped awnings on the ground floor and a small paved forecourt with two trees.'),
  h('atelier', 'a tall whimsical tailor workshop with a crooked main tower, a large glazed attic studio glowing from inside, teal walls with mustard trim, a huge golden sewing needle and a giant spool of orange thread mounted on the roof, bolts of fabric under a porch and a paved courtyard with a dress form.'),
  h('waschsalon', 'a cheerful laundry house with rows of round porthole windows, turquoise tiled walls, copper pipes and small chimneys with white steam, a rounded metal roof and a courtyard with baskets and long lines of drying coloured sheets.'),
  h('baeckerei', 'a cosy corner bakery with a big round brick oven at the side, a large chimney, a red striped awning, lit shop windows full of loaves, a warm orange tiled roof, flour sacks and a small terrace with two round tables.'),
  h('faerberei', 'a dye works with a long timber-framed drying loft full of hanging cloths in crimson, indigo and saffron, a brick workshop, three round open vats with bright red, blue and yellow dye in the yard, wooden stairs and stacked barrels.'),
  h('markt', 'an open-air market on a flat ground-level cobblestone plaza that is only as thick as a paving slab: a small stone fountain in the centre, five wooden market stalls with coloured canopies in teal, mustard and red standing directly on the pavement, crates with yarn balls and fruit, two small trees and a lamp post.'),
  h('theater', 'a grand round opera theatre with a large green copper dome, white stone columns, tall arched glowing windows, wide front steps, red banners, ornate gables, side wings with slate roofs and a paved forecourt with lamps and clipped trees.'),
  h('park', 'a small city park with a round pond, a little curved wooden bridge, a pink blossoming tree, two lush green trees, flower beds, a winding gravel path, a park bench and a lamp post.'),
  h('baustelle', 'a building site with a half-finished brick house inside wooden scaffolding, a small wooden crane, stacks of bricks and beams, a canvas cover and a handcart.'),
  h('baum', 'a single lush round deciduous city tree with a short trunk on a tiny patch of grass.'),
  ['gras', 'A perfectly flat top-down texture photograph seen exactly from above: short lively meadow grass in soft green with tiny lighter and darker patches, a few small clover leaves and tiny scattered daisies, evenly spread over the whole picture from edge to edge, even diffuse light, uniform and calm, fine hand-painted animated film look.'],
  ['pflaster', 'A perfectly flat top-down texture photograph seen exactly from above: pale warm sand-coloured old town cobblestones, small rounded square setts laid in regular rows with narrow darker joints, evenly spread over the whole picture from edge to edge, even diffuse light, uniform and calm, fine hand-painted animated film look.'],
  h('gartenhaus', 'a narrow two-storey garden house with a mossy green tile roof, pale yellow plaster, a glass conservatory full of plants, a climbing rose, beehives and a small orchard corner.'),
  h('kanalhaus', 'a pair of slim gabled canal houses side by side, one brick red and one deep blue, stepped gables, tall white windows, a cargo hoist beam under the roof and potted plants on the steps.'),
  h('knopfmacher', 'a button maker workshop with a round wooden waterwheel, a barrel-shaped copper roof, huge colourful sewing buttons decorating the facade and crates of bright buttons in the yard.'),
  h('cafe', 'a corner cafe with a glass pavilion, a big striped mustard parasol terrace with little tables, string lights and a giant teacup on the roof.'),
  h('uhrturm', 'a slender brick clock tower with a blank round golden clock face, a pointed green copper spire and a small arcade at its foot.'),
  h('brunnen', 'a small round stone fountain with splashing clear water and a ring of flowers on cobblestones.'),
  h('blumen', 'a small raised flower bed with dense red, yellow and violet flowers and one low round hedge.'),
  h('sternwarte', 'an elegant old city observatory with a round brick tower, a large open copper dome, a huge polished brass telescope pointing at the sky, a lower side wing with arched glowing windows, a spiral outer staircase and a courtyard with a brass sundial.'),
  h('ruine-sternwarte', 'the abandoned ruin of an old city observatory: a broken round brick tower, the copper dome collapsed to a bare rusty skeleton of ribs, a bent brass telescope hanging over the edge, crumbled side wing without a roof, ivy climbing over the walls, heaps of fallen bricks and wild weeds in the courtyard.'),
  h('ruine-theater', 'the abandoned ruin of a grand round opera theatre: the large green copper dome half collapsed with bare ribs, cracked white stone columns, one of them lying broken on the front steps, empty dark arched windows, a torn faded red banner, ivy over the ornate gables, fallen stones and wild bushes on the forecourt.'),
];
const nur = process.argv.slice(2), l = jobs.filter(j => !nur.length || nur.includes(j[0]));
l.forEach(([n, p], i) => {
  console.log(`[${i}/${l.length}] ${n}`);
  const w = JSON.parse(fs.readFileSync('krea2.json', 'utf8')), pk = w.definitions.subgraphs[0], inn = id => pk.nodes.find(x => String(x.id) === String(id));
  inn(19).widgets_values[0] = p; inn(3).widgets_values[0] = Math.floor(Math.random() * 1e15); inn(3).widgets_values[2] = 8; inn(3).widgets_values[3] = 1;
  w.nodes.find(x => x.id === 49).widgets_values = ['1:1 (Square)', 1, 8];
  (w.nodes.find(x => x.type === 'SaveImage') || pk.nodes.find(x => x.type === 'SaveImage')).widgets_values[0] = 'Entwurf/stadt-' + n;
  fs.writeFileSync('stadt_lauf.json', JSON.stringify(w));
  try { execFileSync('comfy', ['run', '--workflow', 'stadt_lauf.json', '--wait', '--timeout', '400', '--no-notify'], {stdio: 'pipe'}); } catch (e) { console.log('Fehler', String(e.stdout).slice(-300)); }
});
console.log(`[${l.length}/${l.length}] fertig`);
