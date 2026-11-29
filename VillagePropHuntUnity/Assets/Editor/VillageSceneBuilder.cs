using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace VillagePropHunt.Editor
{
    public static class VillageSceneBuilder
    {
        private const string ScenePath = "Assets/Scenes/VillagePropHunt.unity";

        private static readonly (string key, float height)[] ModelHeights = new[]
        {
            ("hunter_knight", 1.65f),
            ("house", 6.2f),
            ("well", 2.8f),
            ("windmill", 8.6f),
            ("pine", 5.2f),
            ("bush", 1.15f),
            ("prop_barrel", 1.05f),
            ("prop_chest", 0.92f),
            ("prop_table", 0.98f),
            ("prop_chair", 1.05f),
            ("prop_anvil", 0.85f),
            ("prop_fox", 0.78f),
            ("prop_cat", 0.62f),
            ("prop_mushroom", 0.82f),
        };

        public static void BuildAndVerify()
        {
            BuildScene();
            Debug.Log("[DemLangCao] Scene Built Successfully: " + ScenePath);
        }

        [MenuItem("DemLangCao/Build Village Scene")]
        public static void BuildScene()
        {
            EnsureDirs();
            ConfigureVfxTextures();
            var prefabs = CreateNormalizedPrefabs();

            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = new Color(0.03f, 0.05f, 0.11f);
            RenderSettings.fogDensity = 0.020f;
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.28f, 0.36f, 0.56f);
            RenderSettings.ambientEquatorColor = new Color(0.14f, 0.18f, 0.28f);
            RenderSettings.ambientGroundColor = new Color(0.06f, 0.08f, 0.12f);

            // Camera
            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.027f, 0.047f, 0.10f);
            cam.fieldOfView = 58f;
            cam.nearClipPlane = 0.15f;
            cam.farClipPlane = 120f;
            var urpCam = camGo.AddComponent<UniversalAdditionalCameraData>();
            urpCam.renderPostProcessing = true;
            camGo.transform.position = new Vector3(0f, 6.2f, 14.5f);
            camGo.transform.LookAt(new Vector3(0f, 1.4f, -2.5f));

            // Global Post Volume
            var postProfile = AssetDatabase.LoadAssetAtPath<VolumeProfile>("Assets/Settings/SleepPostProfile.asset");
            if (postProfile != null)
            {
                var volGo = new GameObject("NightPostVolume");
                var vol = volGo.AddComponent<Volume>();
                vol.isGlobal = true;
                vol.sharedProfile = postProfile;
            }

            // Moon Directional Light
            var moonGo = new GameObject("MoonLight");
            var moon = moonGo.AddComponent<Light>();
            moon.type = LightType.Directional;
            moon.color = new Color(0.66f, 0.79f, 1.0f);
            moon.intensity = 1.6f;
            moon.shadows = LightShadows.Soft;
            moonGo.transform.rotation = Quaternion.Euler(46f, 32f, 0f);

            // Warm Plaza Lantern Lights
            Vector3[] lanterns = new[]
            {
                new Vector3(0f, 3.2f, 0f),
                new Vector3(-10f, 2.8f, -8f),
                new Vector3(10f, 2.8f, -8f),
                new Vector3(-10f, 2.8f, 9f),
                new Vector3(10f, 2.8f, 9f),
            };
            for (int i = 0; i < lanterns.Length; i++)
            {
                var lGo = new GameObject($"VillageLantern_{i}");
                lGo.transform.position = lanterns[i];
                var pt = lGo.AddComponent<Light>();
                pt.type = LightType.Point;
                pt.color = new Color(1.0f, 0.71f, 0.39f);
                pt.range = 16f;
                pt.intensity = 3.2f;
            }

            // Ground, Plaza & Perimeter Posts
            BuildEnvironmentMeshes();

            // Place Landmarks, Foliage & 40 Static Decoy Props
            var envRoot = new GameObject("VillageProps");
            foreach (var lm in VillageData.Landmarks)
            {
                PlacePrefab(prefabs[lm.modelKey], envRoot.transform, lm.x, 0f, lm.z, lm.rotY, 1f);
            }
            foreach (var f in VillageData.Foliage)
            {
                float baseH = f.modelKey == "pine" ? 5.2f : 1.15f;
                PlacePrefab(prefabs[f.modelKey], envRoot.transform, f.x, 0f, f.z, f.rotY, f.height / baseH);
            }
            foreach (var dp in VillageData.DecoProps)
            {
                string key = VillageData.GetDisguise(dp.type).modelKey;
                PlacePrefab(prefabs[key], envRoot.transform, dp.x, 0f, dp.z, dp.rotY, 1f);
            }

            // GameRoot + Controllers
            var rootGo = new GameObject("GameRoot");
            var net = rootGo.AddComponent<VillageNetClient>();
            var vfx = rootGo.AddComponent<VillageVFXController>();
            var aud = rootGo.AddComponent<VillageAudioController>();
            var hud = rootGo.AddComponent<VillageHUDController>();
            var ctrl = rootGo.AddComponent<VillageGameController>();

            vfx.smokeTex = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/VFX/smoke_04.png");
            vfx.magicTex = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/VFX/magic_05.png");
            vfx.sparkTex = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/VFX/spark_04.png");
            vfx.starTex = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/VFX/star_07.png");
            vfx.circleTex = AssetDatabase.LoadAssetAtPath<Texture2D>("Assets/VFX/circle_05.png");

            aud.morphClip = AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/magic1.wav");
            aud.radarClip = AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/spell.wav");
            aud.hitClip = AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/impactWood_heavy_000.ogg");
            aud.stepClip = AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/footstep_grass_000.ogg");
            aud.tauntClip = AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/creature_monster_01.ogg");
            aud.winClip = AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/jingles_PIZZI00.ogg");
            aud.windLoopClip = AssetDatabase.LoadAssetAtPath<AudioClip>("Assets/Audio/wind_whoosh_loop.ogg");

            hud.uiFont = AssetDatabase.LoadAssetAtPath<Font>("Assets/Fonts/BeVietnamPro-Bold.ttf");
            hud.net = net;
            hud.audioCtrl = aud;
            hud.gameCtrl = ctrl;

            var entries = new List<VillageGameController.ModelEntry>();
            foreach (var kv in prefabs)
            {
                entries.Add(new VillageGameController.ModelEntry { key = kv.Key, prefab = kv.Value });
            }
            ctrl.modelEntries = entries.ToArray();
            ctrl.net = net;
            ctrl.vfx = vfx;
            ctrl.audioCtrl = aud;
            ctrl.hud = hud;
            ctrl.mainCam = cam;
            ctrl.moonLight = moon;

            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
        }

        private static void EnsureDirs()
        {
            foreach (var d in new[] { "Assets/Materials", "Assets/Prefabs", "Assets/Scenes" })
            {
                if (!Directory.Exists(d)) Directory.CreateDirectory(d);
            }
        }

        private static void ConfigureVfxTextures()
        {
            foreach (var guid in AssetDatabase.FindAssets("t:Texture2D", new[] { "Assets/VFX" }))
            {
                string path = AssetDatabase.GUIDToAssetPath(guid);
                var imp = AssetImporter.GetAtPath(path) as TextureImporter;
                if (imp != null && (!imp.alphaIsTransparency || imp.textureType != TextureImporterType.Default))
                {
                    imp.textureType = TextureImporterType.Default;
                    imp.alphaIsTransparency = true;
                    imp.SaveAndReimport();
                }
            }
        }

        private static Dictionary<string, GameObject> CreateNormalizedPrefabs()
        {
            Shader urpLit = Shader.Find("Universal Render Pipeline/Lit");
            var map = new Dictionary<string, GameObject>();

            foreach (var (key, targetHeight) in ModelHeights)
            {
                string fbxPath = $"Assets/Models/{key}.fbx";
                string texPath = $"Assets/Textures/{key}_albedo.png";
                string matPath = $"Assets/Materials/{key}_Mat.mat";
                string prefabPath = $"Assets/Prefabs/{key}.prefab";

                Texture2D albedo = AssetDatabase.LoadAssetAtPath<Texture2D>(texPath);
                Material mat = AssetDatabase.LoadAssetAtPath<Material>(matPath);
                if (mat == null)
                {
                    mat = new Material(urpLit);
                    AssetDatabase.CreateAsset(mat, matPath);
                }
                else if (mat.shader != urpLit)
                {
                    mat.shader = urpLit;
                }
                if (albedo != null)
                {
                    mat.mainTexture = albedo;
                    mat.SetTexture("_BaseMap", albedo);
                }
                mat.SetFloat("_Smoothness", 0.28f);
                EditorUtility.SetDirty(mat);

                GameObject fbxAsset = AssetDatabase.LoadAssetAtPath<GameObject>(fbxPath);
                var root = new GameObject(key);
                if (fbxAsset != null)
                {
                    var child = (GameObject)PrefabUtility.InstantiatePrefab(fbxAsset);
                    child.transform.SetParent(root.transform, false);
                    foreach (var r in child.GetComponentsInChildren<Renderer>(true))
                    {
                        var mats = new Material[r.sharedMaterials.Length];
                        for (int i = 0; i < mats.Length; i++) mats[i] = mat;
                        r.sharedMaterials = mats;
                    }

                    // Normalize bottom-center at (0,0,0) and exact targetHeight
                    Bounds b = ComputeBounds(child);
                    float scale = targetHeight / Mathf.Max(0.01f, b.size.y);
                    child.transform.localScale = Vector3.one * scale;
                    Bounds b2 = ComputeBounds(child);
                    child.transform.localPosition = new Vector3(-b2.center.x, -b2.min.y, -b2.center.z);
                }

                GameObject saved = PrefabUtility.SaveAsPrefabAsset(root, prefabPath);
                Object.DestroyImmediate(root);
                map[key] = saved;
            }
            return map;
        }

        private static Bounds ComputeBounds(GameObject go)
        {
            var rends = go.GetComponentsInChildren<Renderer>(true);
            if (rends.Length == 0) return new Bounds(Vector3.zero, Vector3.one);
            Bounds b = rends[0].bounds;
            for (int i = 1; i < rends.Length; i++) b.Encapsulate(rends[i].bounds);
            return b;
        }

        private static void PlacePrefab(GameObject prefab, Transform parent, float x, float y, float z, float rotRadY, float scaleMul)
        {
            if (prefab == null) return;
            var inst = (GameObject)PrefabUtility.InstantiatePrefab(prefab, parent);
            inst.transform.position = new Vector3(x, y, z);
            float deg = Mathf.Atan2(-Mathf.Sin(rotRadY), -Mathf.Cos(rotRadY)) * Mathf.Rad2Deg;
            inst.transform.rotation = Quaternion.Euler(0f, deg, 0f);
            inst.transform.localScale = Vector3.one * scaleMul;
        }

        private static void BuildEnvironmentMeshes()
        {
            Shader urpLit = Shader.Find("Universal Render Pipeline/Lit");

            Material MakeColorMat(string name, Color c, float smooth)
            {
                string p = $"Assets/Materials/{name}.mat";
                Material m = AssetDatabase.LoadAssetAtPath<Material>(p);
                if (m == null) { m = new Material(urpLit); AssetDatabase.CreateAsset(m, p); }
                m.color = c;
                m.SetColor("_BaseColor", c);
                m.SetFloat("_Smoothness", smooth);
                EditorUtility.SetDirty(m);
                return m;
            }

            var groundMat = MakeColorMat("VillageGrassMat", new Color(0.085f, 0.14f, 0.105f), 0.1f);
            var plazaMat = MakeColorMat("VillagePlazaMat", new Color(0.15f, 0.165f, 0.22f), 0.15f);
            var fenceMat = MakeColorMat("VillageFenceMat", new Color(0.24f, 0.17f, 0.13f), 0.12f);

            var ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ground.name = "VillageGround";
            ground.transform.localScale = new Vector3(5.2f, 1f, 5.2f);
            ground.GetComponent<Renderer>().sharedMaterial = groundMat;

            var plaza = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            plaza.name = "VillagePlaza";
            Object.DestroyImmediate(plaza.GetComponent<Collider>());
            plaza.transform.position = new Vector3(0f, 0.005f, 0f);
            plaza.transform.localScale = new Vector3(13.6f, 0.01f, 13.6f);
            plaza.GetComponent<Renderer>().sharedMaterial = plazaMat;

            var fenceRoot = new GameObject("VillageFence");
            float half = VillageData.ArenaHalf + 0.35f;
            for (int side = 0; side < 4; side++)
            {
                for (int i = 0; i < 20; i++)
                {
                    float t = Mathf.Lerp(-half, half, i / 19f);
                    var post = GameObject.CreatePrimitive(PrimitiveType.Cube);
                    post.transform.SetParent(fenceRoot.transform, false);
                    post.transform.localScale = new Vector3(1.1f, 1.3f, 0.35f);
                    post.transform.position = side == 0 ? new Vector3(t, 0.65f, -half)
                        : side == 1 ? new Vector3(t, 0.65f, half)
                        : side == 2 ? new Vector3(-half, 0.65f, t)
                        : new Vector3(half, 0.65f, t);
                    if (side >= 2) post.transform.rotation = Quaternion.Euler(0f, 90f, 0f);
                    post.GetComponent<Renderer>().sharedMaterial = fenceMat;
                }
            }
        }
    }
}
