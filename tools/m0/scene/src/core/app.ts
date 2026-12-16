import standard from '../../replays/standard.json';
import { sound } from './audio.ts';
import { Chase, photo } from './camera.ts';
import { Clock } from './controller.ts';
import { Game } from './game.ts';
import { hud } from './hud.ts';
import { bindInput } from './input.ts';
import { Iso } from './iso.ts';
import { distribution, heap, Measurement, type Stage } from './metrics.ts';
import { Replay } from './replay.ts';
import type { Frame, Meta, Options, Renderer } from './renderer.ts';

export async function start(name: string, create: () => Renderer): Promise<void> {
  const surface = document.querySelector('canvas');
  if (!surface?.getContext('webgl2'))
    throw Error('Kanalhof braucht WebGL 2. Bitte Grafikbeschleunigung aktivieren.');
  const canvas = surface;
  const response = await fetch('fixture/meta.json');
  if (!response.ok) throw Error('Kanalhof fehlt (HTTP ' + response.status + ')');
  const meta: Meta = await response.json();
  const ui = hud(meta);
  const params = new URLSearchParams(location.search);
  const shot = photo(params.get('shot'), meta);
  const opts: Options = {
    lighting: params.get('lighting') === 'dynamic' ? 'dynamic' : 'baked',
    view: shot?.width ? 'iso' : 'game',
    quality: params.get('quality') === 'tablet' ? 'tablet' : 'standard',
  };
  const lifetime = new AbortController();
  const signal = lifetime.signal;
  const audio = sound(signal);
  let game = new Game(meta),
    iso = new Iso(meta.iso),
    camera = new Chase(),
    clock = new Clock();
  let pose = camera.follow(game.player);
  let adapter = create();
  let paused = false,
    loading = true,
    last: number | null = null,
    raf = 0;
  let cold = 0,
    warm: number | null = null;
  let measurement: Measurement | null = null;
  let replay: Replay | null = null;
  let finished: Game | null = null;
  const samples: number[] = [];
  const message = (text: string): void => {
    ui.message.textContent = text;
    ui.get('#receipt').textContent = ui.dialog.open ? text : '';
  };
  const input = bindInput(
    canvas,
    ui.jump,
    ui.get('#stick'),
    () => (opts.view === 'iso' && !loading && !paused && !measurement ? iso : null),
    (x, y) => adapter.pickGround(x, y),
    (code) => {
      if (code === 'KeyM') ui.panel.hidden = !ui.panel.hidden;
      if (code === 'Escape') pause(!paused);
      if (code === 'KeyR' && !ui.controls.disabled && !loading) reset();
    },
    signal,
  );

  function pause(value: boolean): void {
    paused = value;
    last = null;
    input.clear();
    audio.pause(value || document.hidden);
    ui.get('#pause').textContent = value ? 'Weiter' : 'Pause';
  }
  function reset(): void {
    game = new Game(meta);
    iso = new Iso(meta.iso);
    camera = new Chase();
    pose = camera.follow(game.player);
    clock = new Clock();
    ui.dialog.close();
    pause(false);
  }
  function sync(): void {
    const { player, events, collected } = game;
    const animation: Frame['animation'] = !player.grounded
      ? 'jump'
      : events.includes('land')
        ? 'land'
        : Math.hypot(player.velocity[0], player.velocity[2]) > 0.1
          ? 'run'
          : 'idle';
    adapter.syncFrame({
      position: player.position,
      yaw: player.yaw,
      animation,
      lift: player.lift,
      collected,
      events,
      buildings: iso.buildings,
      ghost: opts.view === 'iso' ? iso.ghost : null,
      camera: shot ?? (opts.view === 'iso' ? iso.camera() : pose),
    });
    audio.play(events);
    events.length = 0;
    adapter.render();
  }

  async function rebuild(first = false): Promise<void> {
    loading = true;
    last = null;
    const begin = performance.now();
    if (!first) {
      adapter.dispose();
      adapter = create();
    }
    adapter.init(canvas, meta, { ...opts });
    await adapter.load((n) => message('Kanalhof lädt · ' + Math.round(n * 100) + ' %'));
    sync();
    if (first) cold = performance.now();
    else warm = performance.now() - begin;
    message('');
    loading = false;
  }

  function display(): void {
    const seconds = (game.result().elapsed_ms / 1000).toFixed(1) + ' s';
    const score = game.collected.size + '/' + ui.total + ' · Ziel ' + ui.required + ' · ' + seconds;
    if (ui.score.textContent !== score) ui.score.textContent = score;
    const placement = iso.ghost
      ? iso.ghost.valid
        ? 'Bauplatz frei'
        : 'Belegt oder außerhalb'
      : 'Zum Bauen tippen';
    ui.placement.textContent =
      opts.view === 'iso' ? placement + ' · ' + iso.buildings.length + '/10' : '';
    if (game.completed && !replay && !ui.dialog.open) {
      ui.get('#time').textContent = seconds + ' · ' + game.retries + ' Rücksetzungen';
      ui.dialog.showModal();
    }
    if (!ui.panel.hidden && samples.length) {
      const stats = adapter.stats();
      const fps = (1000 * samples.length) / samples.reduce((a, b) => a + b, 0);
      ui.stats.textContent =
        fps.toFixed(1) +
        ' FPS · p95 ' +
        distribution(samples).p95?.toFixed(1) +
        ' ms · ' +
        stats.drawCalls +
        ' Draw Calls · ' +
        Math.round(stats.triangles) +
        ' Dreiecke';
    }
  }

  function draw(now: number): void {
    if (signal.aborted) return;
    raf = requestAnimationFrame(draw);
    if (paused || loading || document.hidden) {
      last = null;
      return;
    }
    const ms = last === null ? 0 : now - last;
    last = now;
    if (ms > 0) {
      samples.push(ms);
      if (samples.length > 120) samples.shift();
      measurement?.sample(ms, adapter);
    }
    if (opts.view === 'game' && !shot)
      clock.advance(ms / 1000, () => {
        if (game.completed && replay) {
          finished = game;
          game = new Game(meta);
          camera = new Chase();
          replay = new Replay(standard);
        }
        game.step(replay ? replay.read(game.tick) : input.read());
        pose = camera.follow(game.player);
      });
    if (measurement) {
      if (measurement.stage === 'iso') iso.tour(measurement.duration / 1000);
      message(measurement.stage + ' · ' + Math.floor(measurement.duration / 1000) + ' s');
    }
    sync();
    display();
  }
  function view(): void {
    input.clear();
    ui.jump.hidden = opts.view === 'iso';
    adapter.setView(opts.view);
  }
  const fields = ['lighting', 'quality', 'view'] as const;
  function showOptions(): void {
    for (const key of fields) ui.get<HTMLSelectElement>('#' + key).value = opts[key];
  }
  for (const key of fields) {
    const select = ui.get<HTMLSelectElement>('#' + key);
    select.onchange = () => {
      if (loading) return;
      if (key === 'lighting')
        adapter.setLighting((opts.lighting = select.value === 'dynamic' ? 'dynamic' : 'baked'));
      if (key === 'quality')
        adapter.setQuality((opts.quality = select.value === 'tablet' ? 'tablet' : 'standard'));
      if (key === 'view') {
        opts.view = select.value === 'iso' ? 'iso' : 'game';
        view();
      }
      select.blur();
    };
  }
  async function stage(kind: Stage): Promise<void> {
    reset();
    const free = kind === 'free';
    replay = free ? null : new Replay(standard);
    finished = null;
    opts.view = kind === 'iso' ? 'iso' : 'game';
    if (!free) opts.lighting = kind === 'dynamic' ? 'dynamic' : 'baked';
    showOptions();
    view();
    adapter.setLighting(opts.lighting);
    const run = new Measurement(kind);
    if (kind === 'switches') {
      for (let i = 0; i < 10; i++) {
        if (signal.aborted) return;
        message('Szenenwechsel ' + (i + 1) + '/10');
        await rebuild();
        if (warm === null) throw Error('Ladezeit fehlt');
        run.switches.push({ heap_mb: heap(), load_ms: warm });
        run.duration += warm;
        await new Promise(requestAnimationFrame);
      }
    } else {
      const limit = free ? 600000 : kind === 'iso' ? 60000 : 180000;
      sync();
      last = null;
      measurement = run;
      while (run.duration < limit && !(free && game.completed)) {
        await new Promise(requestAnimationFrame);
        if (signal.aborted) return;
      }
      measurement = null;
    }
    await run.send(
      name,
      adapter,
      canvas,
      ui.device.value,
      ui.notes.value,
      opts,
      cold,
      warm,
      finished ?? game,
    );
  }
  async function program(free: boolean): Promise<void> {
    if (loading || ui.controls.disabled || !ui.device.reportValidity()) return;
    ui.controls.disabled = true;
    ui.panel.hidden = true;
    ui.get<HTMLButtonElement>('#retry').disabled = true;
    try {
      const stages: Stage[] = free ? ['free'] : ['baked', 'dynamic', 'iso', 'switches'];
      for (const kind of stages) {
        await stage(kind);
        if (signal.aborted) return;
      }
      message(free ? 'Freies Spiel gesendet' : 'Vier Messdateien gesendet');
    } catch (error) {
      message(String(error));
    } finally {
      measurement = null;
      replay = null;
      ui.controls.disabled = false;
      ui.get<HTMLButtonElement>('#retry').disabled = false;
    }
  }
  ui.get('#program').onclick = () => void program(false);
  ui.get('#free').onclick = () => void program(true);
  ui.get('#retry').onclick = ui.get('#again').onclick = reset;
  ui.dialog.oncancel = (e) => e.preventDefault();
  ui.get('#pause').onclick = () => pause(!paused);
  ui.get('#menu').onclick = () => {
    ui.panel.hidden = !ui.panel.hidden;
  };
  document.addEventListener(
    'visibilitychange',
    () => {
      input.clear();
      last = null;
      audio.pause(paused || document.hidden);
    },
    { signal },
  );
  for (const type of ['resize', 'orientationchange'])
    window.addEventListener(
      type,
      () => {
        if (!loading) adapter.resize();
      },
      { signal },
    );
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault();
      pause(true);
      message('Grafik neu starten · warte auf Wiederherstellung');
    },
    { signal },
  );
  canvas.addEventListener('webglcontextrestored', () => location.reload(), { signal });
  window.addEventListener(
    'pagehide',
    (event) => {
      if (event.persisted) return;
      lifetime.abort();
      cancelAnimationFrame(raf);
      adapter.dispose();
    },
    { signal },
  );
  ui.root.hidden = !!shot;
  showOptions();
  await rebuild(true);
  view();
  document.body.dataset.ready = 'true';
  raf = requestAnimationFrame(draw);
}
