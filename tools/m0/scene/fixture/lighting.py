"""Gemeinsames Himmelsmodell für HDR-Umgebung, Vorschau und Bake."""

import math
import tempfile
from pathlib import Path

import bpy
import numpy
from mathutils import Vector


def camera() -> bpy.types.Object:
    scene = bpy.context.scene
    if not scene.camera:
        scene.camera = bpy.data.objects.new('Camera', bpy.data.cameras.new('Camera'))
        scene.collection.objects.link(scene.camera)
    return scene.camera


def render_sky(scene: dict, target: Path) -> None:
    config = scene['sky']
    x, y, z = (-v for v in scene['sun']['direction'])
    azimuth = math.atan2(z, x)
    world = bpy.data.worlds.new('World')
    current = bpy.context.scene
    current.world = world
    nodes = world.node_tree.nodes
    sky = nodes.new('ShaderNodeTexSky')
    sky.sky_type = config['model']
    sky.sun_disc = False
    sky.sun_elevation = math.asin(y)
    sky.sun_rotation = azimuth + math.pi / 2
    background = nodes['Background']
    world.node_tree.links.new(sky.outputs['Color'], background.inputs['Color'])
    background.inputs['Strength'].default_value = 1

    cam = camera()
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.rotation_euler = (math.pi / 2, 0, -math.pi / 2)
    render = current.render
    width, height = config['size_px']
    render.resolution_x, render.resolution_y = width, height
    render.resolution_percentage = 100
    render.image_settings.file_format = 'HDR'
    current.cycles.samples = config['samples']
    with tempfile.TemporaryDirectory() as folder:
        render.filepath = str(Path(folder) / 'sky.hdr')
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(render.filepath)
        rgba = numpy.empty((height, width, 4), dtype=numpy.float32)
        image.pixels.foreach_get(rgba.ravel())
        rgb = rgba[:, :, :3]
        # Blender zählt Zeilen von unten. Die untere Halbkugel bekommt den Horizont jeder Spalte.
        elevation = ((numpy.arange(height) + 0.5) / height - 0.5) * math.pi
        upper = elevation > 0
        solid_angle = (2 * math.pi / width) * (math.pi / height) * numpy.cos(elevation)
        radiance = rgb.mean(axis=2)
        energy = numpy.sum(radiance[upper].sum(axis=1) * numpy.sin(elevation[upper]) * solid_angle[upper])
        strength = config['strength']
        suggested = config['sky_to_sun_ratio'] * scene['sun']['intensity'] * y / energy
        band = radiance[(numpy.degrees(elevation) >= 15) & (numpy.degrees(elevation) <= 35)]
        peak = ((band.argmax() % width + 0.5) / width - 0.5) * 2 * math.pi
        print(f'[sky] Azimut {math.degrees(peak):.2f}°, Sonne {math.degrees(azimuth):.2f}°', flush=True)
        if abs(math.remainder(peak - azimuth, 2 * math.pi)) > math.radians(15):
            raise ValueError('Himmelsausrichtung weicht um mehr als 15° ab')
        rgb *= strength
        rgb[~upper] = rgb[upper.argmax()]
        horizon = rgb[upper & (numpy.degrees(elevation) <= 5)].mean(axis=(0, 1), dtype=numpy.float64)
        expected = scene['atmosphere']['horizon_color']
        warn = abs(suggested / strength - 1) > 0.02 or numpy.max(abs(horizon - expected)) > 0.02
        print(f'[sky] {"WARNUNG " if warn else ""}strength {strength} → {suggested:.7f}, '
              f'horizon_color {expected} → {horizon.round(4).tolist()}', flush=True)
        image.pixels.foreach_set(rgba.ravel())
        image.filepath_raw = str(target)
        image.file_format = 'HDR'
        image.save()
        bpy.data.images.remove(image)
    background.inputs['Strength'].default_value = strength


def render_previews(folder: Path) -> None:
    cam = camera()
    scene = bpy.context.scene
    # Für die Kamera den Horizont wie im HDR nach unten fortsetzen. Lichtstrahlen bleiben unverändert.
    tree = scene.world.node_tree
    sky = next(node for node in tree.nodes if node.type == 'TEX_SKY')
    direction = tree.nodes.new('ShaderNodeTexCoord').outputs['Generated']
    split = tree.nodes.new('ShaderNodeSeparateXYZ')
    tree.links.new(direction, split.inputs[0])
    combine = tree.nodes.new('ShaderNodeCombineXYZ')
    for axis in ('X', 'Y'):
        tree.links.new(split.outputs[axis], combine.inputs[axis])
    minimum = tree.nodes.new('ShaderNodeMath')
    minimum.operation = 'MULTIPLY_ADD'
    tree.links.new(tree.nodes.new('ShaderNodeLightPath').outputs['Is Camera Ray'], minimum.inputs[0])
    minimum.inputs[1].default_value = 1.003
    minimum.inputs[2].default_value = -1
    clamp = tree.nodes.new('ShaderNodeMath')
    clamp.operation = 'MAXIMUM'
    tree.links.new(split.outputs['Z'], clamp.inputs[0])
    tree.links.new(minimum.outputs[0], clamp.inputs[1])
    tree.links.new(clamp.outputs[0], combine.inputs['Z'])
    tree.links.new(combine.outputs[0], sky.inputs['Vector'])
    scene.cycles.samples = 64
    render = scene.render
    render.resolution_x, render.resolution_y = 1280, 720
    render.image_settings.file_format = 'WEBP'
    render.image_settings.quality = 85
    for suffix, position, target in [('', (0, -9, 5.5), (-2, 12, 3)), ('-iso', (22, -22, 20), (0, 0, 2))]:
        cam.location = position
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.type = 'ORTHO' if suffix else 'PERSP'
        cam.data.ortho_scale = 40
        cam.data.sensor_fit = 'VERTICAL' if not suffix else 'HORIZONTAL'
        cam.data.lens = cam.data.sensor_height / (2 * math.tan(math.radians(30)))
        render.filepath = str(folder / f'vergleich-3a{suffix}.webp')
        bpy.ops.render.render(write_still=True)
