"""Oggetti 3D della landing, renderizzati in PNG trasparenti.

blender -b --factory-startup -P design/landing-3d.py -- <cartella-output> [scena ...]
Scene: braces steps drawer extension (tutte, se non indicate). Poi: node design/export.mjs <cartella-output>
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.abspath(args[0])
SCENES = args[1:] or ["braces", "steps", "drawer", "extension"]


def linear(hex_color):
    rgb = [int(hex_color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb] + [1]


def material(name, color, rough=0.42):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = linear(color)
    b.inputs["Roughness"].default_value = rough
    return m


def setup():
    """Scena vuota con la stessa luce per tutti: principale da sinistra in alto."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 48  # basta: il denoiser toglie il resto
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.9, 0.95, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    return {
        "green": material("green", "#10b981"),
        "brand": material("brand", "#07a673", 0.28),
        "red": material("red", "#ef4444"),
        "slab": material("slab", "#334155", 0.5),
        "groove": material("groove", "#1e293b", 0.7),
        "line": material("line", "#94a3b8"),
        "body": material("body", "#dbe2ea", 0.5),
        "paper": material("paper", "#ffffff", 0.6),
        "ink": material("ink", "#b6c1cf", 0.6),
        "amber": material("amber", "#fbbf24"),
    }


def add_camera(direction):
    """Camera ortografica che guarda l'origine da `direction`, più le luci relative a lei."""
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.collection.objects.link(cam)
    d = Vector(direction).normalized()
    # guarda lungo -Z con l'alto della scena verso l'alto dell'immagine
    x = (Vector((0, 0, 1)).cross(d) if abs(d.z) < 0.999 else Vector((1, 0, 0))).normalized()
    cam.rotation_euler = Matrix((x, d.cross(x), d)).transposed().to_euler()
    cam.location = d * 30
    cam.data.type = "ORTHO"
    cam.data.sensor_fit = "HORIZONTAL"
    bpy.context.scene.camera = cam
    rot = cam.rotation_euler.to_matrix()
    for offset, energy, angle in (((-1.1, 1.5, 1.6), 2.6, 18), ((1.6, 0.2, 1.2), 0.6, 60)):
        sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
        bpy.context.collection.objects.link(sun)
        sun.data.energy = energy
        sun.data.angle = math.radians(angle)
        sun.rotation_euler = (rot @ Vector(offset)).to_track_quat("Z", "Y").to_euler()
    return cam


def frame(cam, width_px, margin=0.02):
    """Inquadra esattamente gli oggetti: niente bordi vuoti da scaricare."""
    dg = bpy.context.evaluated_depsgraph_get()
    rot = cam.rotation_euler.to_matrix()
    inv = rot.inverted()
    pts = []
    for ob in bpy.context.scene.objects:
        if ob.type in {"MESH", "CURVE"} and not ob.hide_render:
            ev = ob.evaluated_get(dg)
            me = ev.to_mesh()
            pts += [inv @ (ev.matrix_world @ v.co) for v in me.vertices]
            ev.to_mesh_clear()
    x0, x1 = min(p.x for p in pts), max(p.x for p in pts)
    y0, y1 = min(p.y for p in pts), max(p.y for p in pts)
    w, h = (x1 - x0) * (1 + 2 * margin), (y1 - y0) * (1 + 2 * margin)
    cam.location = rot @ Vector(((x0 + x1) / 2, (y0 + y1) / 2, 30))
    cam.data.ortho_scale = w
    r = bpy.context.scene.render
    r.resolution_x, r.resolution_y = width_px, round(width_px * h / w)


def render(name):
    bpy.context.scene.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)


def box(size, loc, mat, bevel=0.05, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.object
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    mod = ob.modifiers.new("b", "BEVEL")
    mod.width = min(bevel, min(size) * 0.49)
    mod.segments = 8
    mod.limit_method = "NONE"
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(mat)
    return ob


def fillet(points):
    """Spezzata (x, y, raggio) -> linea centrale con gli angoli arrotondati."""
    out = [Vector(points[0][:2])]
    for a, b, c in zip(points, points[1:], points[2:]):
        p, r = Vector(b[:2]), b[2]
        u, v = (Vector(a[:2]) - p).normalized(), (Vector(c[:2]) - p).normalized()
        half = u.angle(v) / 2
        center = p + (u + v).normalized() * (r / math.sin(half))
        start, end = p + u * (r / math.tan(half)), p + v * (r / math.tan(half))
        a0 = math.atan2(*(start - center).yx)
        sweep = (math.atan2(*(end - center).yx) - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [center + r * Vector((math.cos(a0 + sweep * i / 24), math.sin(a0 + sweep * i / 24))) for i in range(25)]
    return out + [Vector(points[-1][:2])]


def stroke(points, radius, depth, bevel, mat):
    """Tratto spesso con estremità tonde, estruso e smussato: la forma del logo."""
    line = fillet(points)
    r = radius - bevel
    normals = []
    for i in range(len(line)):
        t = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        normals.append(Vector((-t.y, t.x)))

    def cap(center, n):
        a = math.atan2(n.y, n.x)
        return [center + r * Vector((math.cos(a - math.pi * i / 24), math.sin(a - math.pi * i / 24))) for i in range(1, 24)]

    outline = [p + n * r for p, n in zip(line, normals)] + cap(line[-1], normals[-1])
    outline += [p - n * r for p, n in reversed(list(zip(line, normals)))] + cap(line[0], -normals[0])
    cu = bpy.data.curves.new("stroke", "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = depth / 2 - bevel
    cu.bevel_depth = bevel
    cu.bevel_resolution = 8
    sp = cu.splines.new("POLY")
    sp.points.add(len(outline) - 1)
    for q, p in zip(sp.points, outline):
        q.co = (p.x, p.y, 0, 1)
    sp.use_cyclic_u = True
    cu.materials.append(mat)
    ob = bpy.data.objects.new("stroke", cu)
    bpy.context.collection.objects.link(ob)
    return ob


BRACE = [(0.80, 0.865, 0), (0.355, 0.865, 0.26), (0.355, 0.33, 0.24), (0.10, 0, 0.15),
         (0.355, -0.33, 0.24), (0.355, -0.865, 0.26), (0.80, -0.865, 0)]


def braces():
    for name, side in (("brace-left", 1), ("brace-right", -1)):
        mats = setup()
        ob = stroke([(side * x, y, r) for x, y, r in BRACE], 0.135, 0.26, 0.06, mats["brand"])
        # girate verso il titolo: si vede lo spessore interno di entrambe
        ob.rotation_euler = (0, math.radians(-24 * side), 0)
        cam = add_camera((0, 0, 1))
        frame(cam, 440)
        render(name)


def code_slab(mats, bad=None):
    """Lastra con cinque righe di codice; `bad` è il materiale e l'altezza della terza."""
    box((4.2, 3.2, 0.34), (0, 0, 0), mats["slab"], 0.13)
    rows = [(0, 2.5), (0.35, 1.9), (0.35, 2.7), (0.7, 1.6), (0, 1.1)]
    for i, (indent, length) in enumerate(rows):
        y = 1.1 - i * 0.55
        x = -1.65 + indent + length / 2
        if i == 2:
            box((length + 0.14, 0.40, 0.02), (x, y, 0.172), mats["groove"], 0.01)
            mat, z, size = bad or (mats["line"], 0.23, 0.3)
            box((length, size, 0.24 if bad else 0.14), (x, y, z), mat, 0.07)
        else:
            box((length, 0.3, 0.14), (x, y, 0.23), mats["green"] if i == 0 else mats["line"], 0.07)


def steps():
    direction = (-0.75, -1.25, 1.25)
    shot = None
    for name, kind in (("step-2", ("red", 0.95)), ("step-1", None), ("step-3", ("green", 0.30))):
        mats = setup()
        code_slab(mats, (mats[kind[0]], kind[1], 0.34) if kind else None)
        cam = add_camera(direction)
        if shot is None:  # la seconda è la più alta: tutte usano la sua inquadratura
            frame(cam, 720)
            r = bpy.context.scene.render
            shot = (cam.location.copy(), cam.data.ortho_scale, r.resolution_x, r.resolution_y)
        r = bpy.context.scene.render
        cam.location, cam.data.ortho_scale, r.resolution_x, r.resolution_y = shot
        render(name)


def drawer():
    mats = setup()
    # mobile con il vano aperto
    body = box((4.0, 2.6, 2.1), (0, 0, 0), mats["body"], 0.09)
    hole = box((3.6, 2.6, 1.7), (0, -0.25, 0), mats["groove"], 0.02)
    hole.hide_render = True
    cut = body.modifiers.new("vano", "BOOLEAN")
    cut.operation = "DIFFERENCE"
    cut.object = hole
    # cassetto tirato fuori
    y = -2.0
    box((3.5, 2.4, 0.1), (0, y, -0.72), mats["slab"], 0.03)
    for x in (-1.72, 1.72):
        box((0.1, 2.4, 0.95), (x, y, -0.3), mats["slab"], 0.04)
    box((4.0, 0.2, 1.75), (0, y - 1.25, -0.08 - 0.05), mats["green"], 0.08)
    box((1.1, 0.16, 0.18), (0, y - 1.43, 0.12), mats["paper"], 0.08)
    # note in piedi, leggermente inclinate
    for x, dy, h, mat, tilt in ((-0.25, 0.75, 2.5, "paper", 7), (0.3, 0.2, 2.15, "amber", 9), (-0.35, -0.35, 1.8, "paper", 11)):
        rot = (math.radians(-tilt), 0, 0)
        cy, cz = y + dy, -0.66 + h / 2
        box((2.7, 0.08, h), (x, cy, cz), mats[mat], 0.035, rot)
        up = Vector((0, math.sin(math.radians(tilt)), math.cos(math.radians(tilt))))
        front = Vector((0, -math.cos(math.radians(tilt)), math.sin(math.radians(tilt))))
        for k, (length, color) in enumerate(((1.1, "green"), (2.1, "ink"))):
            p = Vector((x - 1.1 + length / 2, cy, cz)) + up * (h / 2 - 0.24 - k * 0.24) + front * 0.05
            box((length, 0.05, 0.11), p, mats["slab"] if mat == "amber" else mats[color], 0.024, rot)
    cam = add_camera((-0.8, -1.35, 0.95))
    frame(cam, 1040)
    render("drawer")


def extension():
    mats = setup()
    # finestra del browser, in piedi: X larghezza, Z altezza, fronte verso -Y
    f = -0.17
    box((5.0, 0.3, 3.5), (0, 0, 0), mats["body"], 0.12)
    box((4.7, 0.06, 2.65), (0, f, -0.24), mats["paper"], 0.03)
    for i, mat in enumerate(("red", "amber", "green")):
        box((0.17, 0.1, 0.17), (-2.2 + i * 0.27, f, 1.42), mats[mat], 0.049)
    box((2.6, 0.06, 0.24), (0.1, f, 1.42), mats["paper"], 0.03)
    for z, length in ((0.78, 2.0), (0.5, 1.4), (-1.3, 1.8)):
        box((length, 0.06, 0.13), (-2.1 + length / 2, f - 0.04, z), mats["ink"], 0.03)
    box((2.6, 0.14, 1.3), (-0.8, f - 0.05, -0.4), mats["slab"], 0.06)
    for z, length, mat in ((-0.05, 1.5, "line"), (-0.75, 1.2, "line")):
        box((length, 0.08, 0.14), (-1.9 + length / 2, f - 0.14, z), mats[mat], 0.04)
    box((2.2, 0.12, 0.24), (-0.8, f - 0.15, -0.4), mats["green"], 0.05)
    # pannello laterale che esce verso chi guarda
    x, y = 2.45, -1.05
    p = y - 0.12
    box((1.95, 0.22, 3.2), (x, y, -0.05), mats["green"], 0.1)
    box((1.7, 0.06, 2.45), (x, p, -0.28), mats["paper"], 0.03)
    box((0.85, 0.06, 0.13), (x - 0.4, p, 1.24), mats["paper"], 0.03)
    box((1.4, 0.08, 0.5), (x, p - 0.04, 0.55), mats["slab"], 0.04)
    box((1.1, 0.06, 0.12), (x - 0.05, p - 0.09, 0.55), mats["green"], 0.03)
    for z, length in ((0.02, 1.4), (-0.24, 1.15), (-0.5, 1.3)):
        box((length, 0.06, 0.11), (x - 0.7 + length / 2, p - 0.04, z), mats["ink"], 0.03)
    box((0.8, 0.1, 0.3), (x - 0.3, p - 0.05, -1.08), mats["green"], 0.05)
    cam = add_camera((-0.62, -1.35, 0.5))
    frame(cam, 1120)
    render("extension")


for scene in SCENES:
    {"braces": braces, "steps": steps, "drawer": drawer, "extension": extension}[scene]()
