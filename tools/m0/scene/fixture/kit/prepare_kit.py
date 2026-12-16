"""Übernimmt die benötigten glTF-Teile aus dem entpackten Standard-Bausatz in Blender."""

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

import bpy

KIT = Path(__file__).resolve().parent


def part_names(scene: dict) -> list[str]:
    names = {scene['curbs']['part']}
    names.update(piece['part'] for piece in scene['kit_pieces'])
    for prefab in scene['prefabs'].values():
        kit = prefab.get('kit', {})
        names.update(piece['part'] for piece in kit.get('pieces', []))
        if 'flat_roof' in kit:
            names.add(kit['flat_roof']['part'])
        for key in ('corners', 'band'):
            if key in kit:
                names.add(kit[key])
        for side in kit.get('facade', {}).values():
            for row in side:
                for segment in row:
                    names.update([segment] if isinstance(segment, str) else segment)
    return sorted(names)


def local_name(name: str, suffix: str) -> str:
    if not re.fullmatch(r'[A-Za-z0-9_-]+\.' + suffix, name):
        raise ValueError(f'Ungültiger Dateiname im Bausatz: {name}')
    return name


def convert_texture(source: Path, target: Path) -> None:
    image = bpy.data.images.load(str(source))
    image.colorspace_settings.name = 'sRGB' if source.stem.endswith('_BaseColor') else 'Non-Color'
    size = 1024 if source.stem.endswith(('_BaseColor', '_Normal')) else 512
    image.scale(size, size)
    image.filepath_raw = str(target)
    image.file_format = 'PNG' if target.suffix == '.png' else 'JPEG'
    image.save(quality=90)
    bpy.data.images.remove(image)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--source', required=True, type=Path)
    source = parser.parse_args(sys.argv[sys.argv.index('--') + 1:]).source
    scene = json.loads((KIT.parent / 'scene.json').read_text(encoding='utf-8'))
    parts = KIT / 'parts'
    textures = KIT / 'textures'
    parts.mkdir(exist_ok=True)
    textures.mkdir(exist_ok=True)
    converted = set()
    names = part_names(scene)
    for index, name in enumerate(names, 1):
        print(f'[{index}/{len(names)}] {name}', flush=True)
        filename = local_name(f'{name}.gltf', 'gltf')
        model = json.loads((source / filename).read_text(encoding='utf-8'))
        for buffer in model['buffers']:
            binary = local_name(buffer['uri'], 'bin')
            shutil.copyfile(source / binary, parts / binary)
        for image in model.get('images', []):
            path = source / local_name(image['uri'], 'png')
            alpha = path.name in ('T_VineLeaf.png', 'T_VineLeaf_png.png')
            target = textures / ('T_VineLeaf.png' if alpha else path.with_suffix('.jpg').name)
            if path not in converted:
                convert_texture(path, target)
                converted.add(path)
            image['uri'] = f'../textures/{target.name}'
            if 'mimeType' in image:
                image['mimeType'] = 'image/png' if alpha else 'image/jpeg'
        (parts / filename).write_text(json.dumps(model, indent=2) + '\n', encoding='utf-8')
    shutil.copyfile(source.parent / 'License_Standard.txt', KIT / 'LICENSE.txt')


if __name__ == '__main__':
    main()
