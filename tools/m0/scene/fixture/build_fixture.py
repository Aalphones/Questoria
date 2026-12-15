"""Baut das Szenen-Fixture „Kanalhof“ aus scene.json — läuft nur in Blender headless.

Aufruf aus tools/m0/scene/:
    blender --background --factory-startup --python-exit-code 1 --python fixture/build_fixture.py [-- --samples 16]

Ergebnis unter public/fixture/: fixture.glb (statische Geometrie mit UV2, Aufzug, Kugeln,
Vorlage prefab_house_a), lightmap.png (nur indirektes diffuses Licht, linear, 8 Bit) und
meta.json (Spielmetadaten). meta.json hängt nur an scene.json und ist bei gleicher Quelle
byte-gleich; GLB und Lightmap dürfen sich zwischen Läufen in Rauschen und Kodierung unterscheiden.

Koordinaten in scene.json und meta.json: rechtshändig, Y oben, Meter. Blender rechnet Z oben;
to_blender() setzt (x, y, z) auf (x, -z, y), der glTF-Export dreht es zurück.
"""

import argparse
import json
import math
import struct
import sys
import zlib
from pathlib import Path

import bmesh
import bpy
import numpy
from mathutils import Vector

FIXTURE_DIR = Path(__file__).resolve().parent
PACKAGE_DIR = FIXTURE_DIR.parent
SCENE_PATH = FIXTURE_DIR / 'scene.json'
TEXTURE_DIR = FIXTURE_DIR / 'textures'
OUTPUT_DIR = PACKAGE_DIR / 'public' / 'fixture'

UV_BASE = 'UVMap'
UV_LIGHTMAP = 'Lightmap'
LIGHTMAP_FILE = 'lightmap.png'
GLB_FILE = 'fixture.glb'
META_FILE = 'meta.json'
GHOST_PARK_Y = -100.0
RIPPLE_SIZE_PX = 512
SPHERE_SUBDIVISIONS = 2

Vec3 = list[float]


def parse_args() -> argparse.Namespace:
    script_args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    parser = argparse.ArgumentParser(prog='build_fixture.py')
    parser.add_argument('--samples', type=int, default=None, help='Bake-Samples überschreiben (nur für Probeläufe)')
    parser.add_argument('--skip-bake', action='store_true', help='Lightmap nicht neu backen (nur für Probeläufe)')
    return parser.parse_args(script_args)


def to_blender(point: Vec3) -> tuple[float, float, float]:
    return (point[0], -point[2], point[1])


def rotate_y(point: Vec3, degrees: float) -> Vec3:
    """Dreht um +Y, rechtshändig: 90° bringt lokales +Z nach Welt +X."""
    quarter_turns = round(degrees / 90) % 4
    x, y, z = point
    for _ in range(quarter_turns):
        x, z = z, -x
    return [x, y, z]


def transform_box(min_corner: Vec3, max_corner: Vec3, position: Vec3, degrees: float) -> tuple[Vec3, Vec3]:
    corner_a = rotate_y(min_corner, degrees)
    corner_b = rotate_y(max_corner, degrees)
    world_min = [min(corner_a[axis], corner_b[axis]) + position[axis] for axis in range(3)]
    world_max = [max(corner_a[axis], corner_b[axis]) + position[axis] for axis in range(3)]
    return world_min, world_max


def rounded(values: Vec3) -> Vec3:
    return [round(value, 4) + 0.0 for value in values]


class MeshBuilder:
    """Sammelt Flächen in Blender-Koordinaten samt UV0 (Würfelprojektion) und Materialindex.

    tile_m ist die Weltgröße einer Texturkachel (Breite, Höhe); an Wänden läuft die Höhe senkrecht.
    """

    def __init__(self, tile_m: list[float]) -> None:
        self.tile_width_m, self.tile_height_m = tile_m
        self.vertices: list[tuple[float, float, float]] = []
        self.faces: list[list[int]] = []
        self.uvs: list[list[tuple[float, float]]] = []
        self.material_indices: list[int] = []
        self.smooth_flags: list[bool] = []

    def cube_uv(self, point: tuple[float, float, float], normal: tuple[float, float, float]) -> tuple[float, float]:
        axis = max(range(3), key=lambda index: abs(normal[index]))
        if axis == 0:
            u, v = point[1] * math.copysign(1, normal[0]), point[2]
        elif axis == 1:
            u, v = -point[0] * math.copysign(1, normal[1]), point[2]
        else:
            u, v = point[0], point[1] * math.copysign(1, normal[2])
        return (u / self.tile_width_m, v / self.tile_height_m)

    def add_face(self, corners: list[tuple[float, float, float]], normal: tuple[float, float, float],
                 material_index: int, is_smooth: bool = False,
                 uv_origin: tuple[float, float, float] = (0.0, 0.0, 0.0)) -> None:
        start = len(self.vertices)
        self.vertices.extend(corners)
        self.faces.append(list(range(start, start + len(corners))))
        local_points = [tuple(corner[axis] - uv_origin[axis] for axis in range(3)) for corner in corners]
        self.uvs.append([self.cube_uv(point, normal) for point in local_points])
        self.material_indices.append(material_index)
        self.smooth_flags.append(is_smooth)

    def add_box(self, min_corner: Vec3, max_corner: Vec3, material_index: int,
                has_top: bool = True, has_bottom: bool = False,
                uv_origin: tuple[float, float, float] = (0.0, 0.0, 0.0)) -> None:
        x0, y0, z0 = to_blender(min_corner)
        x1, y1, z1 = to_blender(max_corner)
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        z0, z1 = min(z0, z1), max(z0, z1)
        # Gegen den Uhrzeigersinn von außen gesehen, damit die Normalen nach außen zeigen.
        sides = [
            ([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], (1, 0, 0)),
            ([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], (-1, 0, 0)),
            ([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], (0, 1, 0)),
            ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)),
        ]
        if has_top:
            sides.append(([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1)))
        if has_bottom:
            sides.append(([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], (0, 0, -1)))
        for corners, normal in sides:
            self.add_face(corners, normal, material_index, uv_origin=uv_origin)

    def add_plane(self, min_corner: Vec3, max_corner: Vec3, material_index: int) -> None:
        x0, y0, z = to_blender(min_corner)
        x1, y1, _ = to_blender(max_corner)
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        self.add_face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], (0, 0, 1), material_index)

    def add_sphere(self, center: Vec3, radius: float, material_index: int) -> None:
        temp = bmesh.new()
        bmesh.ops.create_icosphere(temp, subdivisions=SPHERE_SUBDIVISIONS, radius=radius)
        offset = to_blender(center)
        for face in temp.faces:
            corners = [tuple(vertex.co[axis] + offset[axis] for axis in range(3)) for vertex in face.verts]
            normal = tuple(face.normal)
            self.add_face(corners, normal, material_index, is_smooth=True)
        temp.free()

    def build(self, name: str, materials: list[bpy.types.Material]) -> bpy.types.Object:
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        uv_layer = mesh.uv_layers.new(name=UV_BASE)
        flat_uvs = [coordinate for face_uvs in self.uvs for uv in face_uvs for coordinate in uv]
        uv_layer.data.foreach_set('uv', flat_uvs)
        for material in materials:
            mesh.materials.append(material)
        mesh.polygons.foreach_set('material_index', self.material_indices)
        mesh.polygons.foreach_set('use_smooth', self.smooth_flags)
        mesh.update()
        mesh_object = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(mesh_object)
        return mesh_object


def tile_size(scene: dict, material_name: str) -> list[float]:
    return scene['materials'][material_name].get('tile_m', scene['tile_m_default'])


def add_part(builder: MeshBuilder, part: dict, material_index: int, position: Vec3, degrees: float) -> None:
    if part.get('type') == 'sphere':
        center = [value + offset for value, offset in zip(rotate_y(part['center'], degrees), position)]
        builder.add_sphere(center, part['radius'], material_index)
        return
    world_min, world_max = transform_box(part['min'], part['max'], position, degrees)
    builder.add_box(world_min, world_max, material_index,
                    has_top=part.get('top', True), has_bottom=part.get('bottom', False))


def ensure_node_tree(owner: bpy.types.ID) -> None:
    # Ab Blender 5 tragen Material und Welt immer Knoten und use_nodes ist veraltet; ältere Fassungen brauchen den Schalter.
    if owner.node_tree is None:
        owner.use_nodes = True


def load_texture(asset_id: str, map_name: str, is_color: bool) -> bpy.types.Image | None:
    path = TEXTURE_DIR / asset_id / f'{asset_id}_1K-JPG_{map_name}.jpg'
    if not path.exists():
        return None
    image = bpy.data.images.load(str(path), check_existing=True)
    image.colorspace_settings.name = 'sRGB' if is_color else 'Non-Color'
    return image


def ripple_normal_image() -> bpy.types.Image:
    """Kachelbare Wellen-Normalmap aus ganzzahligen Sinusfrequenzen, damit die Kante nahtlos ist."""
    coordinates = numpy.arange(RIPPLE_SIZE_PX) / RIPPLE_SIZE_PX * 2 * math.pi
    grid_u, grid_v = numpy.meshgrid(coordinates, coordinates)
    waves = [(3, 1, 0.0, 1.0), (-2, 5, 1.3, 0.7), (7, -4, 2.1, 0.35), (1, 9, 0.4, 0.25), (11, 6, 2.9, 0.15)]
    slope_u = numpy.zeros_like(grid_u)
    slope_v = numpy.zeros_like(grid_u)
    for frequency_u, frequency_v, phase, amplitude in waves:
        argument = frequency_u * grid_u + frequency_v * grid_v + phase
        slope_u += amplitude * frequency_u * numpy.cos(argument)
        slope_v += amplitude * frequency_v * numpy.cos(argument)
    scale = 0.06
    normal = numpy.stack([-slope_u * scale, -slope_v * scale, numpy.ones_like(grid_u)], axis=-1)
    normal /= numpy.linalg.norm(normal, axis=-1, keepdims=True)
    rgba = numpy.concatenate([normal * 0.5 + 0.5, numpy.ones(normal.shape[:2] + (1,))], axis=-1)
    image = bpy.data.images.new('water_ripples', RIPPLE_SIZE_PX, RIPPLE_SIZE_PX, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(rgba.astype(numpy.float32).ravel())
    image.pack()
    return image


def make_material(name: str, spec: dict) -> bpy.types.Material:
    material = bpy.data.materials.new(name)
    ensure_node_tree(material)
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes.get('Principled BSDF')
    uv_node = nodes.new('ShaderNodeUVMap')
    uv_node.uv_map = UV_BASE

    def image_node(image: bpy.types.Image) -> bpy.types.Node:
        node = nodes.new('ShaderNodeTexImage')
        node.image = image
        links.new(uv_node.outputs['UV'], node.inputs['Vector'])
        return node

    asset_id = spec.get('textures')
    if asset_id:
        color = load_texture(asset_id, 'Color', is_color=True)
        roughness = load_texture(asset_id, 'Roughness', is_color=False)
        normal = load_texture(asset_id, 'NormalGL', is_color=False)
        metalness = load_texture(asset_id, 'Metalness', is_color=False) if spec.get('metallic_map') else None
        if color is None or roughness is None or normal is None:
            raise FileNotFoundError(f'Texturen für {asset_id} unvollständig unter {TEXTURE_DIR / asset_id}')
        links.new(image_node(color).outputs['Color'], shader.inputs['Base Color'])
        links.new(image_node(roughness).outputs['Color'], shader.inputs['Roughness'])
        normal_map = nodes.new('ShaderNodeNormalMap')
        normal_map.uv_map = UV_BASE
        links.new(image_node(normal).outputs['Color'], normal_map.inputs['Color'])
        links.new(normal_map.outputs['Normal'], shader.inputs['Normal'])
        if metalness is not None:
            links.new(image_node(metalness).outputs['Color'], shader.inputs['Metallic'])
        else:
            shader.inputs['Metallic'].default_value = 0.0
        return material

    shader.inputs['Base Color'].default_value = (*spec.get('base_color', [0.8, 0.8, 0.8]), 1.0)
    shader.inputs['Roughness'].default_value = spec.get('roughness', 0.5)
    shader.inputs['Metallic'].default_value = spec.get('metallic', 0.0)
    if spec.get('normal') == 'ripples':
        normal_map = nodes.new('ShaderNodeNormalMap')
        normal_map.uv_map = UV_BASE
        normal_map.inputs['Strength'].default_value = spec.get('normal_strength', 1.0)
        links.new(image_node(ripple_normal_image()).outputs['Color'], normal_map.inputs['Color'])
        links.new(normal_map.outputs['Normal'], shader.inputs['Normal'])
    if 'emission' in spec:
        shader.inputs['Emission Color'].default_value = (*spec['emission'], 1.0)
        shader.inputs['Emission Strength'].default_value = spec.get('emission_strength', 1.0)
    return material


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def build_static(scene: dict, materials: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    """Eine Mesh je Material, Name = Materialname, alle statischen Teile darin zusammengeführt."""
    builders: dict[str, MeshBuilder] = {}

    def builder_for(material_name: str) -> MeshBuilder:
        if material_name not in builders:
            builders[material_name] = MeshBuilder(tile_size(scene, material_name))
        return builders[material_name]

    for block in scene['blocks']:
        builder = builder_for(block['material'])
        if block.get('type') == 'plane':
            builder.add_plane(block['min'], block['max'], 0)
        else:
            builder.add_box(block['min'], block['max'], 0,
                            has_top=block.get('top', True), has_bottom=block.get('bottom', False))
    for instance in scene['instances']:
        prefab = scene['prefabs'][instance['prefab']]
        degrees = instance.get('rot_deg', 0)
        for part in prefab['parts']:
            add_part(builder_for(part['material']), part, 0, instance['position'], degrees)

    static_objects = []
    for material_name in sorted(builders):
        static_objects.append(builders[material_name].build(material_name, [materials[material_name]]))
    return static_objects


def build_dynamic(scene: dict, materials: dict[str, bpy.types.Material]) -> list[bpy.types.Object]:
    dynamic_objects = []
    platform = scene['moving_platform']
    half = [size / 2 for size in platform['size']]
    lift_builder = MeshBuilder(tile_size(scene, platform['material']))
    # Mittelpunkt als Objektursprung, UV relativ dazu: die Textur fährt mit dem Aufzug mit.
    lift_builder.add_box([-half[0], -half[1], -half[2]], half, 0, has_bottom=True)
    lift = lift_builder.build(platform['mesh_name'], [materials[platform['material']]])
    lift.location = to_blender(platform['from'])
    dynamic_objects.append(lift)

    collectibles = scene['collectibles']
    for item in collectibles['items']:
        orb_builder = MeshBuilder(tile_size(scene, collectibles['material']))
        orb_builder.add_sphere([0, 0, 0], collectibles['visual_radius_m'], 0)
        orb = orb_builder.build(item['id'], [materials[collectibles['material']]])
        orb.location = to_blender(item['position'])
        dynamic_objects.append(orb)

    ghost = scene['ghost_prefab']
    prefab = scene['prefabs'][ghost['prefab']]
    used_materials = sorted({part['material'] for part in prefab['parts']})
    ghost_builder = MeshBuilder(tile_size(scene, used_materials[0]))
    for part in prefab['parts']:
        ghost_builder.tile_width_m, ghost_builder.tile_height_m = tile_size(scene, part['material'])
        add_part(ghost_builder, part, used_materials.index(part['material']), [0, 0, 0], 0)
    ghost_object = ghost_builder.build(ghost['object_name'], [materials[name] for name in used_materials])
    ghost_object.location = to_blender([0, GHOST_PARK_Y, 0])
    dynamic_objects.append(ghost_object)
    return dynamic_objects


def pack_lightmap_uvs(static_objects: list[bpy.types.Object]) -> None:
    bpy.ops.object.select_all(action='DESELECT')
    for mesh_object in static_objects:
        layer = mesh_object.data.uv_layers.new(name=UV_LIGHTMAP)
        mesh_object.data.uv_layers.active = layer
        mesh_object.select_set(True)
    bpy.context.view_layer.objects.active = static_objects[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.lightmap_pack(PREF_CONTEXT='ALL_FACES', PREF_PACK_IN_ONE=True, PREF_NEW_UVLAYER=False,
                             PREF_BOX_DIV=12, PREF_MARGIN_DIV=0.3)
    bpy.ops.object.mode_set(mode='OBJECT')


def setup_lighting(scene: dict) -> None:
    world = bpy.data.worlds.new('World')
    ensure_node_tree(world)
    bpy.context.scene.world = world
    nodes = world.node_tree.nodes
    links = world.node_tree.links
    background = nodes.get('Background') or nodes.new('ShaderNodeBackground')
    output = nodes.get('World Output') or nodes.new('ShaderNodeOutputWorld')
    environment = nodes.new('ShaderNodeTexEnvironment')
    environment.image = bpy.data.images.load(str(PACKAGE_DIR / scene['environment']['hdri']))
    background.inputs['Strength'].default_value = scene['environment']['strength']
    links.new(environment.outputs['Color'], background.inputs['Color'])
    links.new(background.outputs['Background'], output.inputs['Surface'])

    sun_data = bpy.data.lights.new('sun', type='SUN')
    sun_data.energy = scene['sun']['intensity']
    sun_object = bpy.data.objects.new('sun', sun_data)
    bpy.context.scene.collection.objects.link(sun_object)
    direction = to_blender(scene['sun']['direction'])
    length = math.sqrt(sum(component * component for component in direction))
    # Eine Sonne strahlt entlang ihrer lokalen −Z-Achse; die Achse auf die Lichtrichtung drehen.
    sun_object.rotation_euler = (-Vector(direction) / length).to_track_quat('Z', 'Y').to_euler()


def enable_gpu() -> str:
    preferences = bpy.context.preferences.addons['cycles'].preferences
    for device_type in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try:
            preferences.compute_device_type = device_type
        except TypeError:
            continue
        preferences.get_devices()
        gpu_devices = [device for device in preferences.devices if device.type == device_type]
        if gpu_devices:
            for device in preferences.devices:
                device.use = device.type == device_type
            bpy.context.scene.cycles.device = 'GPU'
            return f'{device_type}: {", ".join(device.name for device in gpu_devices)}'
    bpy.context.scene.cycles.device = 'CPU'
    return 'CPU'


def write_png_rgb8(path: Path, pixels: numpy.ndarray) -> None:
    """Schreibt ein 8-Bit-RGB-PNG ohne Farbraumumrechnung (Blender würde beim Speichern konvertieren)."""
    height, width, _ = pixels.shape
    rows = numpy.flipud(pixels).astype(numpy.int16)
    filtered = rows.copy()
    filtered[:, 1:, :] = (rows[:, 1:, :] - rows[:, :-1, :]) % 256
    raw = numpy.concatenate([numpy.ones((height, 1), dtype=numpy.uint8),  # Filter 1 = Sub
                             filtered.astype(numpy.uint8).reshape(height, width * 3)], axis=1)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xFFFFFFFF)

    header = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    payload = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header) + chunk(b'IDAT', zlib.compress(raw.tobytes(), 9)) + chunk(b'IEND', b'')
    path.write_bytes(payload)


def bake_lightmap(scene: dict, static_objects: list[bpy.types.Object], dynamic_objects: list[bpy.types.Object],
                  samples: int) -> None:
    bake = scene['bake']
    size = bake['size_px']
    render = bpy.context.scene.render
    render.engine = 'CYCLES'
    print(f'[bake] Gerät {enable_gpu()}, {samples} Samples, {size} px', flush=True)
    bpy.context.scene.cycles.samples = samples
    bpy.context.scene.cycles.seed = 0
    render.bake.use_pass_direct = False
    render.bake.use_pass_indirect = True
    render.bake.use_pass_color = False
    render.bake.margin = bake['margin_px']

    image = bpy.data.images.new('lightmap_bake', size, size, alpha=False, float_buffer=True)
    image.colorspace_settings.name = 'Non-Color'
    for dynamic_object in dynamic_objects:
        dynamic_object.hide_render = True
    bake_nodes = []
    for mesh_object in static_objects:
        node_tree = mesh_object.data.materials[0].node_tree
        node = node_tree.nodes.new('ShaderNodeTexImage')
        node.image = image
        node_tree.nodes.active = node
        bake_nodes.append((node_tree, node))

    bpy.ops.object.select_all(action='DESELECT')
    for mesh_object in static_objects:
        mesh_object.select_set(True)
    bpy.context.view_layer.objects.active = static_objects[0]
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'INDIRECT'}, margin=bake['margin_px'],
                        margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES')

    pixels = numpy.empty(size * size * 4, dtype=numpy.float32)
    image.pixels.foreach_get(pixels)
    rgb = pixels.reshape(size, size, 4)[:, :, :3] / bake['intensity']
    clipped_share = float(numpy.mean(rgb > 1.0))
    print(f'[bake] Maximum {float(rgb.max()) * bake["intensity"]:.3f}, '
          f'99,9-Perzentil {float(numpy.percentile(rgb, 99.9)) * bake["intensity"]:.3f}, '
          f'abgeschnitten {clipped_share:.4%} bei intensity {bake["intensity"]}', flush=True)
    write_png_rgb8(OUTPUT_DIR / LIGHTMAP_FILE, numpy.clip(numpy.round(rgb * 255), 0, 255).astype(numpy.uint8))

    for node_tree, node in bake_nodes:
        node_tree.nodes.remove(node)
    for dynamic_object in dynamic_objects:
        dynamic_object.hide_render = False


def export_glb(static_objects: list[bpy.types.Object]) -> None:
    for mesh_object in static_objects:
        mesh_object.data.uv_layers.active = mesh_object.data.uv_layers[UV_BASE]
    wanted = {
        'filepath': str(OUTPUT_DIR / GLB_FILE),
        'export_format': 'GLB',
        'use_selection': False,
        'use_visible': False,
        'export_yup': True,
        'export_apply': False,
        'export_texcoords': True,
        'export_normals': True,
        'export_tangents': True,
        'export_materials': 'EXPORT',
        'export_image_format': 'JPEG',
        'export_jpeg_quality': 88,
        'export_lights': False,
        'export_cameras': False,
        'export_animations': False,
        'export_extras': False,
        'export_all_vertex_colors': False,
    }
    known = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())
    ignored = sorted(set(wanted) - known)
    if ignored:
        print(f'[export] Diese Exportoptionen kennt die Blender-Fassung nicht: {", ".join(ignored)}', flush=True)
    bpy.ops.export_scene.gltf(**{key: value for key, value in wanted.items() if key in known})


def iso_blocked_cells(scene: dict) -> list[list[int]]:
    iso = scene['iso']
    footprints = []
    for block in scene['blocks']:
        if block.get('iso_block'):
            footprints.append((block['min'], block['max']))
    for instance in scene['instances']:
        prefab = scene['prefabs'][instance['prefab']]
        if not prefab.get('iso_block'):
            continue
        for collider in prefab['colliders']:
            footprints.append(transform_box(collider['min'], collider['max'], instance['position'],
                                            instance.get('rot_deg', 0)))
    epsilon = 1e-6
    blocked = []
    for row in range(iso['rows']):
        for column in range(iso['cols']):
            cell_x0 = iso['origin'][0] + column * iso['cell_m']
            cell_z0 = iso['origin'][2] + row * iso['cell_m']
            cell_x1 = cell_x0 + iso['cell_m']
            cell_z1 = cell_z0 + iso['cell_m']
            for footprint_min, footprint_max in footprints:
                overlaps_x = footprint_min[0] < cell_x1 - epsilon and footprint_max[0] > cell_x0 + epsilon
                overlaps_z = footprint_min[2] < cell_z1 - epsilon and footprint_max[2] > cell_z0 + epsilon
                if overlaps_x and overlaps_z:
                    blocked.append([column, row])
                    break
    return blocked


def build_meta(scene: dict, static_names: list[str]) -> dict:
    colliders = []
    for block in scene['blocks']:
        if block.get('collider'):
            colliders.append({'id': block['id'], 'min': rounded(block['min']), 'max': rounded(block['max'])})
    for instance in scene['instances']:
        prefab = scene['prefabs'][instance['prefab']]
        for index, collider in enumerate(prefab['colliders']):
            world_min, world_max = transform_box(collider['min'], collider['max'], instance['position'],
                                                 instance.get('rot_deg', 0))
            collider_id = instance['id'] if len(prefab['colliders']) == 1 else f'{instance["id"]}_{index + 1}'
            colliders.append({'id': collider_id, 'min': rounded(world_min), 'max': rounded(world_max)})

    platform = scene['moving_platform']
    collectibles = scene['collectibles']
    ghost = scene['ghost_prefab']
    return {
        'version': 1,
        'scene_id': scene['id'],
        'spawn': scene['spawn'],
        'colliders': colliders,
        'static_mesh_names': static_names,
        'collectibles': [{'id': item['id'], 'position': rounded(item['position']), 'radius_m': collectibles['radius_m']}
                         for item in collectibles['items']],
        'required_collectibles': scene['required_collectibles'],
        'finish': scene['finish'],
        'kill_y': scene['kill_y'],
        'checkpoints': scene['checkpoints'],
        'route': scene['route'],
        'moving_platform': {key: platform[key] for key in ('id', 'mesh_name', 'size', 'from', 'to', 'period_s')},
        'character': scene['character'],
        'sun': scene['sun'],
        'lightmap': {'file': f'fixture/{LIGHTMAP_FILE}', 'uv_set': 1, 'color_space': 'linear',
                     'intensity': scene['bake']['intensity']},
        'prefabs': {ghost['prefab']: ghost['object_name']},
        'iso': {
            'cell_m': scene['iso']['cell_m'],
            'cols': scene['iso']['cols'],
            'rows': scene['iso']['rows'],
            'origin': scene['iso']['origin'],
            'blocked_cells': iso_blocked_cells(scene),
            'ghost': {'prefab': ghost['prefab'], 'footprint_cells': ghost['footprint_cells']},
        },
    }


def main() -> None:
    args = parse_args()
    scene = json.loads(SCENE_PATH.read_text(encoding='utf-8'))
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    reset_scene()
    materials = {name: make_material(name, spec) for name, spec in scene['materials'].items()}
    static_objects = build_static(scene, materials)
    dynamic_objects = build_dynamic(scene, materials)
    print(f'[geometrie] {len(static_objects)} statische Meshes, {len(dynamic_objects)} eigene Objekte', flush=True)

    pack_lightmap_uvs(static_objects)
    setup_lighting(scene)
    if args.skip_bake and (OUTPUT_DIR / LIGHTMAP_FILE).exists():
        print('[bake] übersprungen, vorhandene Lightmap bleibt', flush=True)
    else:
        bake_lightmap(scene, static_objects, dynamic_objects, args.samples or scene['bake']['samples'])
    export_glb(static_objects)

    static_names = [mesh_object.name for mesh_object in static_objects]
    meta = build_meta(scene, static_names)
    (OUTPUT_DIR / META_FILE).write_text(json.dumps(meta, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'[fertig] {OUTPUT_DIR}', flush=True)


main()
