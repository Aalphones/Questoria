import './hud.css';
import { build } from './metrics.ts';
import type { Meta } from './renderer.ts';

export function hud(meta: Meta) {
  const root = document.createElement('main');
  root.innerHTML = `
    <div id="bar"><strong id="score"></strong><button id="retry">Retry</button>
      <button id="pause">Pause</button><button id="menu" aria-controls="panel">Messen</button></div>
    <div id="stick" hidden></div><button id="jump">Sprung</button>
    <aside id="panel" hidden aria-label="Messprogramm">
      <h2>Kanalhof</h2><small>Build ${build}</small>
      <p id="stats"></p>
      <fieldset>
        <label>Licht<select id="lighting"><option>baked</option><option>dynamic</option></select></label>
        <label>Ansicht<select id="view"><option>game</option><option>iso</option></select></label>
        <label>Qualität<select id="quality"><option>standard</option><option>tablet</option></select></label>
        <label>Gerätekürzel<input id="device" required maxlength="80" pattern="[a-z0-9\\-]+" placeholder="tablet-1"></label>
        <label>Notizen<textarea id="notes" placeholder="Steuerung, Kamera, Ruckler"></textarea></label>
        <button id="program">Messprogramm starten</button><button id="free">Freies Spiel messen</button>
      </fieldset>
      <details><summary>Steuerung</summary>WASD oder Pfeile · Leertaste springt · Q/E dreht · R startet neu · Esc pausiert · M misst. Links ziehen zum Laufen, rechts zum Drehen. Iso: ziehen, mit zwei Fingern oder Rad zoomen, tippen zum Bauen.</details>
    </aside>
    <output id="message" role="status"></output><span id="placement"></span>
    <dialog><h2>Ziel erreicht</h2><p id="time"></p><p id="receipt" role="status"></p><button id="again">Retry</button></dialog>`;
  document.body.append(root);
  function get<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = root.querySelector<T>(selector);
    if (!element) throw Error(selector);
    return element;
  }
  const score = get('#score');
  const message = get('#message');
  return {
    root,
    get,
    message,
    score,
    total: meta.collectibles.length,
    required: meta.required_collectibles,
    panel: get('#panel'),
    dialog: get<HTMLDialogElement>('dialog'),
    device: get<HTMLInputElement>('#device'),
    notes: get<HTMLTextAreaElement>('#notes'),
    controls: get<HTMLFieldSetElement>('fieldset'),
    jump: get('#jump'),
    stats: get('#stats'),
    placement: get('#placement'),
  };
}
