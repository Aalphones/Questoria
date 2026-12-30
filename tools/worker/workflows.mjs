import { randomInt } from 'node:crypto';
import { RenderError } from './profile.mjs';

const krea = { name: 'Krea2 Txt2Img', prompt: 19, sampler: 3, latent: 5, save: 29, steps: 8 };
const flux = { name: 'Flux2 Txt2Img', prompt: 720, noise: 715, scheduler: 726, scale: 717, reference: 731, latent: 725, save: 732, steps: 4 };

export const workflows = {
  background: { graph: krea, role: 'background', extension: 'webp' },
  map: { graph: krea, role: 'map', extension: 'webp' },
  card: { graph: krea, role: 'card', extension: 'png' },
  answer_image: { graph: krea, role: 'answer', extension: 'png' },
  icon: { graph: krea, role: 'achievement', extension: 'png', cutout: true },
  sprite: { graph: krea, role: 'sprite', extension: 'png', cutout: true },
  prop: { graph: krea, role: 'prop', extension: 'png', cutout: true },
};

// Referenzbilder verarbeitet nur Flux, ohne Vorlage gilt das Modell der Rolle.
export const graphOf = input => input.references?.length ? flux : workflows[input.role].graph;

// Die Vorlage wird höchstens so groß wie die Ausgabe. Der Abstand fängt das Runden beim Skalieren auf.
export const referenceMegapixels = ({ width, height }) => Math.floor(width * height * 0.99 / 1024 ** 2 * 100) / 100;

function attach(workflow, target, file) {
  const node = workflow.nodes.find(n => n.id === target);
  const slot = node?.inputs.findIndex(i => i.name === 'image');
  if (!(slot >= 0)) throw new Error('Workflow geändert');
  const id = 1 + Math.max(...workflow.nodes.map(n => n.id), workflow.last_node_id ?? 0);
  const link = 1 + Math.max(...workflow.links.map(l => l[0]), workflow.last_link_id ?? 0);
  workflow.nodes.push({
    id, type: 'LoadImage', pos: [0, 0], size: [320, 320], flags: {}, order: 0, mode: 0, inputs: [], properties: {},
    outputs: [{ name: 'IMAGE', type: 'IMAGE', links: [link] }, { name: 'MASK', type: 'MASK', links: null }],
    widgets_values: [file, 'image'],
  });
  workflow.links.push([link, id, 0, target, slot, 'IMAGE']);
  node.inputs[slot].link = link;
  Object.assign(workflow, { last_node_id: id, last_link_id: link });
}

function widgets(nodes, id, type) {
  const node = nodes.find(n => n.id === id && n.type === type);
  if (!node?.widgets_values) throw new Error('Workflow geändert');
  return node.widgets_values;
}

// Äußere Verbindungen überschreiben sonst die hier gesetzten Werte, etwa der ResolutionSelector die Größe.
function unlink(workflow, id, names) {
  const group = workflow.definitions.subgraphs.find(g => g.nodes.some(n => n.id === id));
  const slots = group.nodes.find(n => n.id === id).inputs.filter(i => names.includes(i.name));
  group.links = group.links.filter(link => !slots.some(slot => slot.link === link.id));
  for (const slot of slots) slot.link = null;
}

export function configure(workflow, input, prefix, size, source) {
  const graph = graphOf(input);
  const inner = workflow.definitions.subgraphs.flatMap(group => group.nodes);
  const { width, height } = size;
  const prompt = input.style_sentence + '\n' + input.prompt;
  const seed = randomInt(2 ** 47);
  widgets(workflow.nodes, graph.save, 'SaveImage')[0] = prefix;
  if (graph === krea) {
    widgets(inner, graph.prompt, 'PrimitiveStringMultiline')[0] = prompt;
    widgets(inner, graph.sampler, 'KSampler').splice(0, 7, seed, 'fixed', graph.steps, 1, 'euler', 'simple', 1);
    widgets(inner, graph.latent, 'EmptyLatentImage').splice(0, 3, width, height, 1);
  } else {
    widgets(inner, graph.prompt, 'CLIPTextEncode')[0] = prompt;
    widgets(inner, graph.noise, 'RandomNoise').splice(0, 2, seed, 'fixed');
    widgets(inner, graph.scheduler, 'Flux2Scheduler').splice(0, 3, graph.steps, width, height);
    widgets(inner, graph.scale, 'ImageScaleToTotalPixels')[1] = referenceMegapixels(size);
    widgets(inner, graph.latent, 'EmptyFlux2LatentImage').splice(0, 3, width, height, 1);
    unlink(workflow, graph.scale, ['megapixels']);
    if (source) attach(workflow, graph.reference, source);
  }
  unlink(workflow, graph.latent, ['width', 'height', 'batch_size']);
  return workflow;
}

// Letzte Prüfung vor der Warteschlange: Größen müssen als feste Werte im Ablauf stehen und ins Profil passen.
export function verify(workflow, maxPixels) {
  const nodes = [workflow, ...workflow.definitions.subgraphs].flatMap(group => group.nodes).filter(n => n.mode !== 4);
  const linked = node => node.inputs.some(i => ['width', 'height', 'batch_size', 'megapixels'].includes(i.name) && i.link != null);
  let latents = 0;
  for (const node of nodes) {
    if (/upscale|latentscale/i.test(node.type)) throw new RenderError('render_limit');
    if (/^Empty.*Latent/.test(node.type)) {
      const [width, height, batch] = node.widgets_values;
      if (linked(node) || batch !== 1 || width % 16 || height % 16 || !(width * height <= maxPixels)) {
        throw new RenderError('render_limit');
      }
      latents += 1;
    }
    if (node.type === 'ImageScaleToTotalPixels' && (linked(node) || !(node.widgets_values[1] * 1024 ** 2 <= maxPixels))) {
      throw new RenderError('render_limit');
    }
  }
  if (latents !== 1) throw new RenderError('render_limit');
}
