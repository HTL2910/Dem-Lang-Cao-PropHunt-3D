import json
import os
import bpy
from mathutils import Vector

SOLO_ROOT = "/Users/thanhlong/Documents/Muse Game/solo"
GLB_DIR = os.path.join(SOLO_ROOT, "public", "assets", "models")
UNITY_ASSETS = os.path.join(SOLO_ROOT, "VillagePropHuntUnity", "Assets")
FBX_DIR = os.path.join(UNITY_ASSETS, "Models")
TEX_DIR = os.path.join(UNITY_ASSETS, "Textures")
BLEND_OUT = os.path.join(SOLO_ROOT, "assets", "village_night.blend")

MODEL_FILES = [
    "hunter_knight.glb",
    "house.glb",
    "well.glb",
    "windmill.glb",
    "pine.glb",
    "bush.glb",
    "prop_barrel.glb",
    "prop_chest.glb",
    "prop_table.glb",
    "prop_chair.glb",
    "prop_anvil.glb",
    "prop_fox.glb",
    "prop_cat.glb",
    "prop_mushroom.glb",
]

DISGUISE_HEIGHTS = {
    "barrel": ("prop_barrel.glb", 1.05),
    "chest": ("prop_chest.glb", 0.92),
    "table": ("prop_table.glb", 0.98),
    "chair": ("prop_chair.glb", 1.05),
    "anvil": ("prop_anvil.glb", 0.85),
    "fox": ("prop_fox.glb", 0.78),
    "cat": ("prop_cat.glb", 0.62),
    "mushroom": ("prop_mushroom.glb", 0.82),
}

LANDMARKS = [
    ("well.glb", 0.0, 0.0, 0.0, 2.8),
    ("windmill.glb", 0.0, -15.6, 0.0, 8.6),
    ("house.glb", -11.8, -9.8, 0.42, 6.2),
    ("house.glb", 11.8, -9.8, -0.45, 6.2),
    ("house.glb", -11.5, 10.6, 2.65, 6.0),
    ("house.glb", 12.2, 10.2, -2.55, 6.0),
]

DECO_PROPS = [
    ("barrel", -8.1, -8.8, 0.2), ("barrel", -7.4, -9.5, 1.1), ("barrel", 8.3, -8.6, 0.7),
    ("barrel", 2.4, -12.6, 2.1), ("chest", -9.4, -6.5, 0.4), ("chest", 9.2, -6.6, -0.4),
    ("table", -4.2, -2.5, 0.2), ("table", 4.4, -2.2, -0.3), ("chair", -5.2, -2.5, 1.5),
    ("anvil", -14.8, -6.2, 0.5), ("fox", -15.6, -14.0, 0.6), ("cat", -2.2, 1.9, 0.9),
    ("mushroom", -16.8, -15.2, 0.1), ("mushroom", 16.9, -15.0, 2.1),
]


def save_first_albedo_texture(stem):
    tex_out = os.path.join(TEX_DIR, f"{stem}_albedo.png")
    chosen = None
    for mat in bpy.data.materials:
        if not mat or not mat.use_nodes or not mat.node_tree:
            continue
        for node in mat.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image and node.image.size[0] > 0:
                chosen = node.image
                break
        if chosen:
            break
    if not chosen:
        for img in bpy.data.images:
            if img and img.type not in {"RENDER_RESULT", "COMPOSITING"} and img.size[0] > 0:
                chosen = img
                break
    if chosen:
        chosen.filepath_raw = tex_out
        chosen.file_format = "PNG"
        chosen.save()
        return tex_out
    return None


def export_model_fbx(glb_name):
    stem = os.path.splitext(glb_name)[0]
    in_glb = os.path.join(GLB_DIR, glb_name)
    fbx_out = os.path.join(FBX_DIR, f"{stem}.fbx")

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=in_glb)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for o in mesh_objs:
        o.select_set(True)
    if mesh_objs:
        bpy.context.view_layer.objects.active = mesh_objs[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    tex_path = save_first_albedo_texture(stem)

    bpy.ops.export_scene.fbx(
        filepath=fbx_out,
        use_selection=False,
        apply_unit_scale=True,
        apply_scale_options="FBX_SCALE_ALL",
        bake_space_transform=True,
        object_types={"MESH"},
        use_mesh_modifiers=True,
        path_mode="COPY",
        embed_textures=True,
        axis_forward="-Z",
        axis_up="Y",
    )
    print(f"[UnityFBX] {stem}.fbx ({os.path.getsize(fbx_out)/1024:.1f} KB) | tex={bool(tex_path)}")


def import_scaled_for_blend(glb_name, target_h, x, z, rot_y):
    in_glb = os.path.join(GLB_DIR, glb_name)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=in_glb)
    added = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    if not added:
        return
    min_z = float("inf")
    max_z = float("-inf")
    for o in added:
        for c in o.bound_box:
            wz = (o.matrix_world @ Vector(c)).z
            min_z = min(min_z, wz)
            max_z = max(max_z, wz)
    raw_h = max(0.01, max_z - min_z)
    sc = target_h / raw_h
    for o in added:
        o.scale = (o.scale.x * sc, o.scale.y * sc, o.scale.z * sc)
        o.location = (x, -z, 0.0)
        o.rotation_euler = (o.rotation_euler.x, o.rotation_euler.y, rot_y)


def build_master_blend():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # Ground plane
    bpy.ops.mesh.primitive_plane_add(size=46.0, location=(0, 0, 0))
    ground = bpy.context.active_object
    ground.name = "VillageGround"
    mat = bpy.data.materials.new(name="NightGrassMat")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.04, 0.09, 0.06, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.92
    ground.data.materials.append(mat)

    for glb_name, x, z, rot_y, h in LANDMARKS:
        import_scaled_for_blend(glb_name, h, x, z, rot_y)

    for kind, x, z, rot_y in DECO_PROPS:
        glb_name, h = DISGUISE_HEIGHTS[kind]
        import_scaled_for_blend(glb_name, h, x, z, rot_y)

    # Moonlight + Plaza lantern
    bpy.ops.object.light_add(type="SUN", location=(12, -12, 22))
    sun = bpy.context.active_object
    sun.name = "MoonLight"
    sun.data.energy = 2.2
    sun.data.color = (0.65, 0.80, 1.0)
    sun.rotation_euler = (0.7, 0.2, 0.5)

    bpy.ops.object.light_add(type="POINT", location=(0, 0, 3.2))
    lamp = bpy.context.active_object
    lamp.name = "PlazaLantern"
    lamp.data.energy = 320.0
    lamp.data.color = (1.0, 0.72, 0.38)

    # Camera overlooking the village plaza
    bpy.ops.object.camera_add(location=(0, -16, 9), rotation=(1.05, 0, 0))
    cam = bpy.context.active_object
    bpy.context.scene.camera = cam

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"[BlendScene] Saved {BLEND_OUT} ({os.path.getsize(BLEND_OUT)/(1024*1024):.1f} MB)")


def main():
    os.makedirs(FBX_DIR, exist_ok=True)
    os.makedirs(TEX_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(BLEND_OUT), exist_ok=True)

    for fn in MODEL_FILES:
        export_model_fbx(fn)
    build_master_blend()


if __name__ == "__main__":
    main()
