"""Postprocess already approved <=2MP RC track artwork. No new base generation.

Default: only SeedVR2 4K, no generative Flux refinement. Explicit legacy 8K
mode uses 1024² crops. Local output only;
server upload and course activation require visual/geometry review.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import re
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

import numpy as np
from PIL import Image

from refine_map_tiles import build_prompt as flux_prompt, seam_ramp

COMFY = 'http://127.0.0.1:8188'
SEED_MODEL = 'seedvr2_ema_3b_fp8_e4m3fn.safetensors'
SEED_VAE = 'ema_vae_fp16.safetensors'
TILE = 1024
OVERLAP = 128
NOISE = .35
STEPS = 2
TARGET = 8192
BASE = 4096
VERSION = 1
MAX_ASSET_BYTES = 8 * 1024 * 1024
POSITIVE = ('Refine only microtexture already implied by the supplied crop of an original miniature RC course. '
            'Preserve every road edge, turn, boundary, object, shadow, composition, geometry, material, scale, colour and illumination exactly. '
            'No new objects, obstacles, barriers, vehicles, text or markings. Natural sharp miniature diorama detail. '
            'Keep matching pixel position and exact framing, seamless grain and colour at tile boundaries.')
NEGATIVE = ('text, logos, watermarks, altered geometry, changed composition, changed crop, new objects, '
            'new obstacles, changed road width, new markings, people, cars, ghosting, tile edges, seams')


def atomic_json(path: Path, data: dict) -> None:
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(data, indent=2, sort_keys=True), encoding='utf-8')
    temp.replace(path)


def atomic_png(image: Image.Image, path: Path) -> None:
    temp = path.with_suffix('.tmp.png')
    image.save(temp, format='PNG', compress_level=1)
    temp.replace(path)


def hash_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def scaled_size(size: tuple[int, int], longest: int) -> tuple[int, int]:
    w, h = size
    if min(w, h) <= 0:
        raise ValueError('invalid dimensions')
    return max(1, round(w * longest / max(w, h))), max(1, round(h * longest / max(w, h)))


def tile_origins(total: int) -> list[int]:
    if total < TILE:
        raise ValueError('course aspect too narrow for 1024px tiles')
    if total == TILE:
        return [0]
    count = math.ceil((total - TILE) / (TILE - OVERLAP)) + 1
    return [round(i * (total - TILE) / (count - 1)) for i in range(count)]


def plan_tiles(size: tuple[int, int]) -> list[tuple[int, int, int, int]]:
    return [(x, y, ci, ri) for ri, y in enumerate(tile_origins(size[1]))
            for ci, x in enumerate(tile_origins(size[0]))]


def seed_graph(image_name: str, prefix: str) -> dict:
    # Exact settings from the supplied SeedVR2 API graph, replacing only the
    # historical batch-loader with a single unmodified input image.
    return {
        '1': {'class_type': 'LoadImage', 'inputs': {'image': image_name}},
        '2': {'class_type': 'SeedVR2LoadDiTModel', 'inputs': {
            'model': SEED_MODEL, 'device': 'cuda:0', 'blocks_to_swap': 36,
            'swap_io_components': False, 'offload_device': 'cpu', 'cache_model': False, 'attention_mode': 'sdpa'}},
        '3': {'class_type': 'SeedVR2LoadVAEModel', 'inputs': {
            'model': SEED_VAE, 'device': 'cuda:0', 'encode_tiled': True, 'encode_tile_size': 1024,
            'encode_tile_overlap': 128, 'decode_tiled': True, 'decode_tile_size': 1024,
            'decode_tile_overlap': 128, 'tile_debug': 'false', 'offload_device': 'cpu', 'cache_model': False}},
        '4': {'class_type': 'SeedVR2VideoUpscaler', 'inputs': {
            'seed': 42, 'resolution': BASE, 'max_resolution': BASE, 'batch_size': 1,
            'uniform_batch_size': False, 'color_correction': 'lab', 'temporal_overlap': 0,
            'prepend_frames': 0, 'input_noise_scale': 0, 'latent_noise_scale': 0,
            'offload_device': 'cpu', 'enable_debug': False,
            'image': ['1', 0], 'dit': ['2', 0], 'vae': ['3', 0]}},
        '5': {'class_type': 'SaveImage', 'inputs': {'filename_prefix': prefix, 'images': ['4', 0]}},
    }


def tile_graph(image_name: str, prefix: str, seed: int) -> dict:
    # User's Upscale API graph uses ImageAddNoise strength, not KSampler denoise.
    # Same reference/latent Flux2 route; explicit one-crop input replaces the
    # tile-list nodes, preventing accidental large-image denoising or batching.
    graph = flux_prompt(image_name, POSITIVE, STEPS, NOISE, seed)
    graph['6']['inputs']['text'] = NEGATIVE
    graph['19']['inputs']['filename_prefix'] = prefix
    return graph


class Comfy:
    def request(self, path: str, payload: bytes | None = None, content_type: str = 'application/json') -> bytes:
        request = urllib.request.Request(COMFY + '/' + path, data=payload,
                                         headers={'Content-Type': content_type} if payload else {})
        with urllib.request.urlopen(request, timeout=30) as response:
            return response.read()

    def get(self, path: str):
        return json.loads(self.request(path))

    def preflight(self, legacy_8k: bool = False) -> None:
        # Fail before any GPU submission for missing class, incompatible input,
        # or an unavailable exact local model. No auto-download/substitution.
        graphs = [seed_graph('source.png', 'probe')]
        if legacy_8k:
            graphs.append(tile_graph('source.png', 'probe', 42))
        for graph in graphs:
            for node in graph.values():
                cls = node['class_type']
                info = self.get('object_info/' + urllib.parse.quote(cls)).get(cls)
                if not info:
                    raise RuntimeError(f'Missing ComfyUI node {cls}; install supplied workflow dependencies first')
                inputs = info.get('input', {})
                declared = {**inputs.get('required', {}), **inputs.get('optional', {})}
                required = inputs.get('required', {})
                missing = set(required) - set(node['inputs'])
                if missing:
                    raise RuntimeError(f'{cls} requires unsupported input(s): {sorted(missing)}')
                for name in ('model', 'unet_name', 'clip_name', 'vae_name'):
                    value = node['inputs'].get(name)
                    spec = declared.get(name)
                    if isinstance(value, str) and spec and isinstance(spec[0], list) and value not in spec[0]:
                        raise RuntimeError(f'Missing exact local model {value} for {cls}')
        queue = self.get('queue')
        if queue.get('queue_running') or queue.get('queue_pending'):
            raise RuntimeError('ComfyUI is busy; wait for its current work before starting this local batch')

    def upload(self, image: Image.Image, name: str) -> str:
        data = io.BytesIO(); image.save(data, format='PNG', compress_level=1)
        boundary = 'Questoria-' + uuid.uuid4().hex
        body = (f'--{boundary}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\n'
                'Content-Type: image/png\r\n\r\n').encode() + data.getvalue() + (
                f'\r\n--{boundary}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{boundary}--\r\n').encode()
        return json.loads(self.request('upload/image', body, 'multipart/form-data; boundary=' + boundary))['name']

    def render(self, graph: dict, save: str, journal: Path, prefix: str, timeout: int = 1800) -> Image.Image:
        # One durable receipt per operation. A lost response is not authority
        # to re-render: recover by the unique output prefix or stop explicitly.
        receipt = json.loads(journal.read_text()) if journal.exists() else None
        if receipt is None:
            atomic_json(journal, {'state': 'submitting', 'prefix': prefix})
            try:
                prompt_id = json.loads(self.request('prompt', json.dumps({'prompt': graph}).encode()))['prompt_id']
            except Exception as exc:
                raise RuntimeError(f'Uncertain submission {prefix}; do not blindly rerun; inspect ComfyUI history/queue') from exc
            receipt = {'state': 'submitted', 'prefix': prefix, 'prompt_id': prompt_id}
            atomic_json(journal, receipt)
        if 'prompt_id' not in receipt:
            # Recover a submission whose HTTP response was lost. Exact unique
            # prefix, never another graph or unrelated queue entry.
            entries = self.get('history?max_items=100')
            matching = [key for key, entry in entries.items() if prefix in json.dumps(entry.get('prompt', []))]
            queue = self.get('queue')
            matching += [entry[1] for kind in ('queue_running', 'queue_pending') for entry in queue.get(kind, [])
                         if prefix in json.dumps(entry)]
            matching = sorted(set(matching))
            if len(matching) != 1:
                raise RuntimeError(f'Uncertain submission {prefix}; inspect local ComfyUI, no duplicate render')
            receipt = {'state': 'submitted', 'prefix': prefix, 'prompt_id': matching[0]}
            atomic_json(journal, receipt)
        prompt_id = receipt['prompt_id']
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            entry = self.get('history/' + urllib.parse.quote(prompt_id)).get(prompt_id, {})
            status = entry.get('status', {})
            if status.get('status_str') == 'error':
                raise RuntimeError(f'ComfyUI failed for {prefix}: {status.get("messages", [])}')
            images = entry.get('outputs', {}).get(save, {}).get('images', [])
            if images:
                if len(images) != 1:
                    raise RuntimeError('Expected exactly one image; no batch output accepted')
                info = images[0]
                path = 'view?' + urllib.parse.urlencode({k: info[k] for k in ('filename', 'subfolder', 'type')})
                return Image.open(io.BytesIO(self.request(path))).convert('RGB')
            time.sleep(2)
        raise RuntimeError(f'ComfyUI still pending/timed out for {prefix}, saved prompt {prompt_id}; resume without repeat')


def open_source(source: Path) -> Image.Image:
    with Image.open(source) as image:
        if image.width * image.height > 2_000_000:
            raise ValueError(f'{source}: source exceeds native 2,000,000 pixels')
        if image.mode in ('RGBA', 'LA') and image.getchannel('A').getextrema()[0] != 255:
            raise ValueError(f'{source}: course background must be fully opaque')
        if 'transparency' in image.info and image.convert('RGBA').getchannel('A').getextrema()[0] != 255:
            raise ValueError(f'{source}: course background must be fully opaque')
        return image.convert('RGB')


def save_asset(image: Image.Image, target: Path) -> dict:
    if max(image.size) > 4096:
        raise ValueError('Server asset dimension must not exceed 4096')
    for quality in (92, 88, 84, 80):
        image.save(target, 'WEBP', quality=quality, method=4)
        if target.stat().st_size <= MAX_ASSET_BYTES:
            return {'file': target.name, 'width': image.width, 'height': image.height,
                    'bytes': target.stat().st_size, 'sha256': hash_file(target), 'quality': quality}
    raise ValueError(f'{target}: exceeds 8 MiB server cap; no automatic destructive reduction')


def export_tiles(image: Image.Image, dest: Path, edge: int, prefix: str) -> list:
    w, h = image.size
    tiles = []
    for y in range(0, h, edge):
        for x in range(0, w, edge):
            x1, y1 = min(w, x+edge), min(h, y+edge)
            item = save_asset(image.crop((x, y, x1, y1)), dest / f'{prefix}-{x}-{y}.webp')
            item.update({'x': x, 'y': y, 'rect': [x/w, y/h, (x1-x)/w, (y1-y)/h]})
            tiles.append(item)
    assert len(tiles) <= 16 and sum(t['width'] * t['height'] for t in tiles) == w*h
    return tiles


def export_assets(canvas: Image.Image | None, base: Image.Image, dest: Path, source_id: str, source_hash: str) -> dict:
    # Overview is the complete small fallback. 4K/full 8K images remain
    # optional local files; the browser receives independently loaded tiles.
    if canvas is not None:
        atomic_png(canvas, dest / 'course-8k.png')
    base_entry = save_asset(base, dest / 'course-4k.webp')
    overview = base.resize(scaled_size(base.size, min(1024, max(base.size))), Image.Resampling.LANCZOS)
    overview_entry = save_asset(overview, dest / 'course-overview.webp')
    base_tiles = export_tiles(base, dest, 1024, 'base-tile')
    tiles = export_tiles(canvas, dest, 2048, 'tile') if canvas is not None else []
    w, h = (canvas or base).size
    # Additive manifest keys keep existing checkpoint settings compatible.
    manifest = {'version': VERSION, 'source_asset_id': source_id, 'source_sha256': source_hash,
                'width': w, 'height': h, 'overview': overview_entry, 'base': base_entry, 'base_tiles': base_tiles, 'tiles': tiles,
                'mode': 'legacy-8k' if canvas is not None else 'seed4k',
                'requires_visual_geometry_review': True}
    if canvas is not None:
        manifest.update(full_local='course-8k.png', noise_strength=NOISE, steps=STEPS, tile_size=TILE, overlap=OVERLAP)
    atomic_json(dest / 'manifest.json', manifest)
    return manifest


def validate_seed(path: Path, original: Image.Image) -> Image.Image:
    with Image.open(path) as raw:
        if raw.format != 'PNG':
            raise ValueError(f'Not a SeedVR2 PNG checkpoint: {path}')
        if raw.mode in ('RGBA', 'LA') and raw.getchannel('A').getextrema()[0] != 255:
            raise ValueError('SeedVR2 checkpoint is not opaque')
        result = raw.convert('RGB')
    if not BASE * .95 <= max(result.size) <= BASE + 16 or abs(result.width/result.height/(original.width/original.height)-1) > .005:
        raise ValueError(f'SeedVR2 checkpoint changed geometry or is not near 4K: {result.size}')
    return result


def process(source: Path, source_id: str, dest: Path, comfy: Comfy, dry_run: bool,
            legacy_8k: bool = False, reuse_seed_from: Path | None = None) -> dict:
    original = open_source(source)
    base_size = scaled_size(original.size, BASE)
    old_size = scaled_size(original.size, TARGET)
    size = old_size if legacy_8k else base_size
    positions = plan_tiles(size) if legacy_8k else []
    source_hash = hash_file(source)
    legacy_settings = {'version': VERSION, 'source_asset_id': source_id, 'source_sha256': source_hash,
                'native_size': list(original.size), 'target_size': list(old_size), 'seed_model': SEED_MODEL,
                'seed_vae': SEED_VAE, 'tile_size': TILE, 'overlap': OVERLAP, 'noise': NOISE, 'steps': STEPS}
    settings = legacy_settings if legacy_8k else {k: v for k, v in legacy_settings.items()
                if k not in ('tile_size', 'overlap', 'noise', 'steps', 'target_size')}
    if not legacy_8k:
        settings.update(mode='seed4k', target_size=list(base_size), seed_graph=seed_graph('source.png', 'checkpoint'))
    settings_file = dest / 'settings.json'
    if settings_file.exists() and json.loads(settings_file.read_text()) != settings:
        raise ValueError('Checkpoint source/settings mismatch; keep existing outputs and use a separate directory')
    if dest.exists() and not settings_file.exists() and any(dest.iterdir()):
        raise ValueError('Refusing to overwrite an untracked output directory')
    seed_raw = dest / 'seedvr2-raw.png'
    cached = seed_raw if seed_raw.exists() else None
    if reuse_seed_from is not None:
        if reuse_seed_from.resolve() == dest.resolve():
            raise ValueError('Reuse source must be a separate checkpoint directory')
        previous = json.loads((reuse_seed_from / 'settings.json').read_text())
        seed_settings = {k: v for k, v in legacy_settings.items()
                         if k not in ('tile_size','overlap','noise','steps','target_size')}
        seed_settings.update(mode='seed4k', target_size=list(base_size),
                             seed_graph=seed_graph('source.png', 'checkpoint'))
        if previous not in (legacy_settings, seed_settings):
            raise ValueError('Source, seed model or checkpoint settings mismatch; cannot reuse')
        prior = reuse_seed_from / 'seedvr2-raw.png'
        validate_seed(prior, original)
        if cached is None:
            cached = prior
        elif hash_file(cached) != hash_file(prior):
            raise ValueError('Destination seed differs from the requested checkpoint')
    if cached is not None:
        validate_seed(cached, original)
    if dry_run:
        print(json.dumps({**settings, 'seed_cached': cached is not None, 'gpu_seed_jobs': int(cached is None),
                          'gpu_tile_jobs': sum(not (dest / f'crop-{i:03d}.png').exists() for i in range(len(positions))),
                          'asset_tiles': math.ceil(size[0]/2048)*math.ceil(size[1]/2048) if legacy_8k else 0,
                          'base_asset_tiles': math.ceil(base_size[0]/1024)*math.ceil(base_size[1]/1024)}))
        return settings
    dest.mkdir(parents=True, exist_ok=True)
    if not settings_file.exists(): atomic_json(settings_file, settings)
    prefix = 'Questoria/RC-upscale/' + source_hash[:20]
    needs_gpu = cached is None or any(not (dest / f'crop-{i:03d}.png').exists() for i in range(len(positions)))
    if needs_gpu:
        comfy.preflight(legacy_8k)
    if cached is not None and cached != seed_raw:
        # Preserve the exact source checkpoint bytes. Never reuse refined crops.
        tmp = seed_raw.with_suffix('.tmp.png')
        tmp.write_bytes(cached.read_bytes())
        tmp.replace(seed_raw)
    if not seed_raw.exists():
        upload = comfy.upload(original, source_hash[:20]+'-source.png')
        result = comfy.render(seed_graph(upload, prefix+'-seed'), '5', dest/'seed-prompt.json', prefix+'-seed')
        atomic_png(result, seed_raw)
    base = validate_seed(seed_raw, original).resize(base_size, Image.Resampling.LANCZOS)
    if not legacy_8k:
        return export_assets(None, base, dest, source_id, source_hash)
    canvas = base.resize(size, Image.Resampling.LANCZOS)
    for index, (x, y, col, row) in enumerate(positions):
        box = (x, y, x+TILE, y+TILE)
        path = dest / f'crop-{index:03d}.png'
        if not path.exists():
            crop = canvas.crop(box)
            upload = comfy.upload(crop, source_hash[:20]+f'-{index:03d}.png')
            marker = prefix+f'-tile-{index:03d}'
            refined = comfy.render(tile_graph(upload, marker, 42+index), '19', dest/f'prompt-{index:03d}.json', marker)
            if refined.size != (TILE, TILE):
                raise ValueError(f'Tile {index} changed dimensions: {refined.size}; do not stretch')
            atomic_png(refined, path)
        refined = Image.open(path).convert('RGB')
        if refined.size != (TILE, TILE): raise ValueError('Invalid tile checkpoint')
        # Existing repository seam approach, sequential neighbours are used
        # as context. Only 32px feather across already-completed edges.
        weight = np.outer(seam_ramp(TILE, 32, row > 0), seam_ramp(TILE, 32, col > 0))
        old = np.asarray(canvas.crop(box), dtype=np.float32)
        new = np.asarray(refined, dtype=np.float32)
        blend = Image.fromarray(np.round(old*(1-weight[...,None])+new*weight[...,None]).clip(0,255).astype(np.uint8))
        canvas.paste(blend, (x, y))
        print(f'{source_id}: {index+1}/{len(positions)} crop ({x},{y})', flush=True)
    return export_assets(canvas, base, dest, source_id, source_hash)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--manifest', type=Path, required=True, help='JSON list [{"asset_id":"...webp","source":"path"}]')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--dry-run', action='store_true', help='Validate source/plan only, no ComfyUI requests')
    parser.add_argument('--reuse-seed-from', type=Path, help='Existing batch output root with matching SeedVR2 checkpoints; no Flux crops reused')
    parser.add_argument('--legacy-8k', action='store_true', help='Explicitly opt into old .35 Flux refinement (may invent objects)')
    args = parser.parse_args()
    items = json.loads(args.manifest.read_text(encoding='utf-8'))
    if not isinstance(items, list) or not 1 <= len(items) <= 20: parser.error('manifest must contain 1–20 sources')
    seen = set(); sources = []
    for item in items:
        identity = item.get('asset_id', '')
        if not re.fullmatch(r'[a-f0-9]{32}\.(png|webp|jpe?g)', identity) or identity in seen:
            parser.error('unique exact Questoria source asset IDs required')
        seen.add(identity)
        source = (args.manifest.parent / item['source']).resolve()
        open_source(source)  # all sources checked before any GPU work
        sources.append((source, identity))
    comfy = Comfy()
    for source, identity in sources:
        key = identity.split('.')[0]
        process(source, identity, args.out / key, comfy, args.dry_run, args.legacy_8k,
                args.reuse_seed_from / key if args.reuse_seed_from else None)


if __name__ == '__main__':
    main()
