import json
import os
import tempfile
import zipfile
import bmesh
import bpy
from mathutils import Vector

LIB_ROOT = "/Users/thanhlong/Documents/Muse Game/Thu vien tai nguyen game - 2026-11-21"
SOLO_ROOT = "/Users/thanhlong/Documents/Muse Game/solo"
ASSETS_OUT = os.path.join(SOLO_ROOT, "public", "assets")
MODELS_OUT = os.path.join(ASSETS_OUT, "models")

MESHY_ZIP = os.path.join(LIB_ROOT, "3D-Models", "meshy-library-2026-11-21.zip")
VFX_ZIP = os.path.join(LIB_ROOT, "VFX", "vfx-library-2026-11-21.zip")
AUDIO_ZIP = os.path.join(LIB_ROOT, "Audio", "audio-library-2026-11-21.zip")
UIFONT_ZIP = os.path.join(LIB_ROOT, "UI-Fonts", "ui-font-library-2026-11-21.zip")

MODEL_SPECS = [
    ("hunter_knight.glb", "meshy-library/characters/tiny-knight.glb", 0.32),
    ("house.glb", "meshy-library/architecture/medieval-house-castlevania.glb", 0.38),
    ("well.glb", "meshy-library/architecture/wishing-well.glb", 0.45),
    ("windmill.glb", "meshy-library/architecture/windmill.glb", 0.26),
    ("pine.glb", "meshy-library/nature/pine-tree.glb", 0.30),
    ("bush.glb", "meshy-library/nature/bush.glb", 0.35),
    ("prop_barrel.glb", "meshy-library/dungeon/wooden-barrel.glb", 0.35),
    ("prop_chest.glb", "meshy-library/dungeon/treasure-chest.glb", 0.32),
    ("prop_table.glb", "meshy-library/props/tavern-table.glb", 0.42),
    ("prop_chair.glb", "meshy-library/props/medieval-chair.glb", 0.38),
    ("prop_anvil.glb", "meshy-library/props/anvil.glb", 0.40),
    ("prop_fox.glb", "meshy-library/animals/poly-fox.glb", 0.30),
    ("prop_cat.glb", "meshy-library/animals/cat.glb", 0.28),
    ("prop_mushroom.glb", "meshy-library/nature/mushroom.glb", 0.26),
]

STATIC_EXTRACTS = [
    (VFX_ZIP, "vfx-library/particles-textures/kenney-particle-pack/PNG (Transparent)/smoke_04.png", "vfx/smoke_04.png"),
    (VFX_ZIP, "vfx-library/particles-textures/kenney-particle-pack/PNG (Transparent)/magic_05.png", "vfx/magic_05.png"),
    (VFX_ZIP, "vfx-library/particles-textures/kenney-particle-pack/PNG (Transparent)/spark_04.png", "vfx/spark_04.png"),
    (VFX_ZIP, "vfx-library/particles-textures/kenney-particle-pack/PNG (Transparent)/star_07.png", "vfx/star_07.png"),
    (VFX_ZIP, "vfx-library/particles-textures/kenney-particle-pack/PNG (Transparent)/circle_05.png", "vfx/circle_05.png"),
    (AUDIO_ZIP, "audio-library/sfx/oga-rpg-sound-pack/RPG Sound Pack/battle/magic1.wav", "audio/magic1.wav"),
    (AUDIO_ZIP, "audio-library/sfx/oga-rpg-sound-pack/RPG Sound Pack/battle/spell.wav", "audio/spell.wav"),
    (AUDIO_ZIP, "audio-library/sfx/kenney-impact-sounds/Audio/impactWood_heavy_000.ogg", "audio/impactWood_heavy_000.ogg"),
    (AUDIO_ZIP, "audio-library/sfx/kenney-impact-sounds/Audio/footstep_grass_000.ogg", "audio/footstep_grass_000.ogg"),
    (AUDIO_ZIP, "audio-library/sfx/oga-80-cc0-rpg-sfx/creature_monster_01.ogg", "audio/creature_monster_01.ogg"),
    (AUDIO_ZIP, "audio-library/music/kenney-music-jingles/Audio/Pizzicato jingles/jingles_PIZZI00.ogg", "audio/jingles_PIZZI00.ogg"),
    (AUDIO_ZIP, "audio-library/ambience/oga-wind-whoosh-loop/wind woosh loop.ogg", "audio/wind_whoosh_loop.ogg"),
    (UIFONT_ZIP, "ui-font-library/fonts/BeVietnamPro-Bold.ttf", "fonts/BeVietnamPro-Bold.ttf"),
]


def extract_static_assets():
    for zpath, inner, rel_out in STATIC_EXTRACTS:
        dst = os.path.join(ASSETS_OUT, rel_out)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with zipfile.ZipFile(zpath, "r") as z:
            with open(dst, "wb") as f:
                f.write(z.read(inner))
        print(f"[Extract] {rel_out} ({os.path.getsize(dst) / 1024.0:.1f} KB)")


def count_tris(mesh_objs):
    total = 0
    for obj in mesh_objs:
        if obj.type == "MESH" and obj.data:
            for poly in obj.data.polygons:
                total += max(1, len(poly.vertices) - 2)
    return total


def select_only(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objs:
        if obj and obj.name in bpy.data.objects:
            obj.select_set(True)
    if objs:
        bpy.context.view_layer.objects.active = objs[0]


def downscale_images(max_tex=512):
    for img in bpy.data.images:
        if not img or img.type in {"RENDER_RESULT", "COMPOSITING"}:
            continue
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0 or (w <= max_tex and h <= max_tex):
            continue
        scale = float(max_tex) / float(max(w, h))
        nw = max(4, int(round(w * scale)))
        nh = max(4, int(round(h * scale)))
        try:
            img.scale(nw, nh)
            img.pack()
        except Exception as exc:
            print(f"[OptVillage] Skip image scale {img.name}: {exc}")


def normalize_bottom_center(mesh_objs):
    if not mesh_objs:
        return [0.0, 0.0, 0.0]
    min_v = Vector((float("inf"), float("inf"), float("inf")))
    max_v = Vector((float("-inf"), float("-inf"), float("-inf")))
    for obj in mesh_objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_v.x = min(min_v.x, wc.x)
            min_v.y = min(min_v.y, wc.y)
            min_v.z = min(min_v.z, wc.z)
            max_v.x = max(max_v.x, wc.x)
            max_v.y = max(max_v.y, wc.y)
            max_v.z = max(max_v.z, wc.z)
    center = (min_v + max_v) * 0.5
    offset = Vector((-center.x, -center.y, -min_v.z))
    for obj in mesh_objs:
        obj.location += offset
    bpy.context.view_layer.update()
    select_only(mesh_objs)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    sz = max_v - min_v
    return [round(sz.x, 3), round(sz.z, 3), round(sz.y, 3)]


def optimize_glb(zhandle, out_name, inner_path, ratio):
    out_path = os.path.join(MODELS_OUT, out_name)
    raw = zhandle.read(inner_path)
    orig_kb = round(len(raw) / 1024.0, 1)

    with tempfile.NamedTemporaryFile(suffix=".glb", delete=False) as tf:
        tf.write(raw)
        tmp_in = tf.name

    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=tmp_in)

        mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        orig_tris = count_tris(mesh_objs)
        orig_meshes = len(mesh_objs)

        for obj in mesh_objs:
            try:
                select_only([obj])
                bpy.ops.object.convert(target="MESH")
            except Exception:
                pass

        if mesh_objs:
            select_only(mesh_objs)
            try:
                bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
                bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
            except Exception:
                pass

        for obj in list(bpy.context.scene.objects):
            if obj.type != "MESH":
                bpy.data.objects.remove(obj, do_unlink=True)

        mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        for obj in mesh_objs:
            select_only([obj])
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0015)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(obj.data)
            bm.free()

            if count_tris([obj]) > 350 and ratio < 0.99:
                mod = obj.modifiers.new(name="VillageDecimate", type="DECIMATE")
                mod.decimate_type = "COLLAPSE"
                mod.ratio = ratio
                mod.use_collapse_triangulate = True
                bpy.ops.object.modifier_apply(modifier=mod.name)

            for poly in obj.data.polygons:
                poly.use_smooth = True
            obj.data.update()

        size_yup = normalize_bottom_center(mesh_objs)
        downscale_images(512)

        opt_tris = count_tris(mesh_objs)
        opt_meshes = len(mesh_objs)

        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_materials="EXPORT",
            export_normals=True,
            export_image_format="JPEG",
            export_jpeg_quality=78,
            export_animations=False,
            export_lights=False,
            export_cameras=False,
            export_draco_mesh_compression_enable=False,
        )
    finally:
        if os.path.exists(tmp_in):
            os.remove(tmp_in)

    opt_kb = round(os.path.getsize(out_path) / 1024.0, 1)
    tri_saved = round(100.0 * (1.0 - opt_tris / max(1, orig_tris)), 1)
    size_saved = round(100.0 * (1.0 - opt_kb / max(0.1, orig_kb)), 1)
    print(
        f"[VillageGLB] {out_name}: {orig_kb}KB->{opt_kb}KB (-{size_saved}%), "
        f"{orig_tris}->{opt_tris} tris (-{tri_saved}%)"
    )
    return {
        "file": out_name,
        "source": inner_path.split("/")[-1],
        "origKB": orig_kb,
        "optKB": opt_kb,
        "sizeSavedPct": size_saved,
        "origTris": orig_tris,
        "optTris": opt_tris,
        "triSavedPct": tri_saved,
        "meshes": opt_meshes,
        "size": size_yup,
    }


def main():
    os.makedirs(MODELS_OUT, exist_ok=True)
    extract_static_assets()

    results = []
    with zipfile.ZipFile(MESHY_ZIP, "r") as z:
        for out_name, inner, ratio in MODEL_SPECS:
            results.append(optimize_glb(z, out_name, inner, ratio))

    summary = {
        "totalOrigKB": round(sum(r["origKB"] for r in results), 1),
        "totalOptKB": round(sum(r["optKB"] for r in results), 1),
        "totalOrigTris": sum(r["origTris"] for r in results),
        "totalOptTris": sum(r["optTris"] for r in results),
    }
    summary["sizeSavedPct"] = round(
        100.0 * (1.0 - summary["totalOptKB"] / max(0.1, summary["totalOrigKB"])), 1
    )
    summary["triSavedPct"] = round(
        100.0 * (1.0 - summary["totalOptTris"] / max(1, summary["totalOrigTris"])), 1
    )

    manifest_path = os.path.join(ASSETS_OUT, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump({"summary": summary, "models": results}, f, indent=2)
    print("[VillageGLB] DONE:", json.dumps(summary))


if __name__ == "__main__":
    main()
