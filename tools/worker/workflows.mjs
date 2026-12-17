import { randomInt } from 'node:crypto';

const krea = { name: 'Krea2 Txt2Img', prompt: 19, sampler: 3, latent: 5, resolution: 49, save: 29, steps: 8 };
const flux = { name: 'Flux2 Txt2Img', prompt: 720, noise: 715, scheduler: 726, scale: 717, latent: 725, resolution: 921, save: 732, steps: 4 };
const wide = [1920, 1080, '16:9 (Widescreen)', 1.98];
const square = [1024, 1024, '1:1 (Square)', 1];

export const workflows = {
  background: { graph: krea, size: wide, role: 'background', extension: 'webp' },
  map: { graph: krea, size: wide, role: 'map', extension: 'webp' },
  card: { graph: krea, size: [1024, 1432, '3:4 (Portrait Standard)', 1.40], role: 'card', extension: 'png' },
  answer_image: { graph: krea, size: square, role: 'answer', extension: 'png' },
  icon: { graph: krea, size: square, role: 'achievement', extension: 'png', cutout: true },
  sprite: { graph: flux, size: [1024, 1536, '2:3 (Portrait Photo)', 1.57], role: 'sprite', extension: 'png', cutout: true },
};

function widgets(nodes, id, type) {
  const node = nodes.find(n => n.id === id && n.type === type);
  if (!node?.widgets_values) throw new Error('Workflow geändert');
  return node.widgets_values;
}

export function configure(workflow, input, prefix) {
  const { graph, size } = workflows[input.role];
  const inner = workflow.definitions.subgraphs.flatMap(group => group.nodes);
  const [width, height, ratio, mp] = size;
  const prompt = input.style_sentence + '\n' + input.prompt;
  const seed = randomInt(2 ** 47);
  widgets(workflow.nodes, graph.save, 'SaveImage')[0] = prefix;
  if (graph === krea) {
    widgets(inner, graph.prompt, 'PrimitiveStringMultiline')[0] = prompt;
    widgets(inner, graph.sampler, 'KSampler').splice(0, 7, seed, 'fixed', graph.steps, 1, 'euler', 'simple', 1);
    widgets(inner, graph.latent, 'EmptyLatentImage').splice(0, 3, width, height, 1);
    if (input.role === 'card') {
      // Der ResolutionSelector bietet das Kartenformat nicht an. Nur diese beiden Eingänge lösen.
      const group = workflow.definitions.subgraphs.find(g => g.nodes.some(n => n.id === graph.latent));
      const inputs = group.nodes.find(n => n.id === graph.latent).inputs;
      const dimensions = inputs.filter(i => ['width', 'height'].includes(i.name));
      group.links = group.links.filter(link => !dimensions.some(i => i.link === link.id));
      for (const dimension of dimensions) dimension.link = null;
    }
  } else {
    widgets(inner, graph.prompt, 'CLIPTextEncode')[0] = prompt;
    widgets(inner, graph.noise, 'RandomNoise').splice(0, 2, seed, 'fixed');
    widgets(inner, graph.scheduler, 'Flux2Scheduler').splice(0, 3, graph.steps, width, height);
    widgets(inner, graph.scale, 'ImageScaleToTotalPixels')[1] = mp;
    widgets(inner, graph.latent, 'EmptyFlux2LatentImage').splice(0, 3, width, height, 1);
  }
  // Die äußeren Verbindungen überschreiben die Größe der inneren Knoten.
  widgets(workflow.nodes, graph.resolution, 'ResolutionSelector').splice(0, 3, ratio, mp, 8);
  return workflow;
}
