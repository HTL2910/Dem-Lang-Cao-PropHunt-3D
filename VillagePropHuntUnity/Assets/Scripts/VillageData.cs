using System;
using UnityEngine;

namespace VillagePropHunt
{
    [Serializable]
    public struct DisguiseSpec
    {
        public string id;
        public string label;
        public string modelKey;
        public float height;
        public float radius;
        public int maxHp;

        public DisguiseSpec(string id, string label, string modelKey, float height, float radius, int maxHp)
        {
            this.id = id;
            this.label = label;
            this.modelKey = modelKey;
            this.height = height;
            this.radius = radius;
            this.maxHp = maxHp;
        }
    }

    public struct LandmarkSpec
    {
        public string modelKey;
        public float x, z, rotY, height;
        public bool isBox;
        public float hx, hz, r;
    }

    public struct FoliageSpec
    {
        public string modelKey;
        public float x, z, rotY, height, r;
    }

    public struct DecoPropSpec
    {
        public string type;
        public float x, z, rotY;
    }

    public static class VillageData
    {
        public const float ArenaHalf = 21.0f;

        public static readonly DisguiseSpec[] Disguises = new[]
        {
            new DisguiseSpec("barrel", "Thùng Gỗ", "prop_barrel", 1.05f, 0.48f, 95),
            new DisguiseSpec("chest", "Rương Kho Báu", "prop_chest", 0.92f, 0.56f, 100),
            new DisguiseSpec("table", "Bàn Quán Rượu", "prop_table", 0.98f, 0.72f, 115),
            new DisguiseSpec("chair", "Ghế Gỗ", "prop_chair", 1.05f, 0.44f, 85),
            new DisguiseSpec("anvil", "Đe Rèn Sắt", "prop_anvil", 0.85f, 0.48f, 105),
            new DisguiseSpec("fox", "Cáo Đỏ", "prop_fox", 0.78f, 0.42f, 75),
            new DisguiseSpec("cat", "Mèo Đêm", "prop_cat", 0.62f, 0.36f, 65),
            new DisguiseSpec("mushroom", "Nấm Ma", "prop_mushroom", 0.82f, 0.40f, 75),
        };

        public static DisguiseSpec GetDisguise(string id)
        {
            for (int i = 0; i < Disguises.Length; i++)
            {
                if (Disguises[i].id == id) return Disguises[i];
            }
            return Disguises[0];
        }

        public static readonly LandmarkSpec[] Landmarks = new[]
        {
            new LandmarkSpec { modelKey = "well", x = 0f, z = 0f, rotY = 0f, height = 2.8f, isBox = false, r = 1.45f },
            new LandmarkSpec { modelKey = "windmill", x = 0f, z = -15.6f, rotY = 0f, height = 8.6f, isBox = false, r = 2.35f },
            new LandmarkSpec { modelKey = "house", x = -11.8f, z = -9.8f, rotY = 0.42f, height = 6.2f, isBox = true, hx = 2.9f, hz = 2.6f },
            new LandmarkSpec { modelKey = "house", x = 11.8f, z = -9.8f, rotY = -0.45f, height = 6.2f, isBox = true, hx = 2.9f, hz = 2.6f },
            new LandmarkSpec { modelKey = "house", x = -11.5f, z = 10.6f, rotY = 2.65f, height = 6.0f, isBox = true, hx = 2.8f, hz = 2.5f },
            new LandmarkSpec { modelKey = "house", x = 12.2f, z = 10.2f, rotY = -2.55f, height = 6.0f, isBox = true, hx = 2.8f, hz = 2.5f },
        };

        public static readonly FoliageSpec[] Foliage = new[]
        {
            new FoliageSpec { modelKey = "pine", x = -17.5f, z = -16.5f, rotY = 0.4f, height = 5.4f, r = 0.65f },
            new FoliageSpec { modelKey = "pine", x = -18.2f, z = -3.2f, rotY = 1.3f, height = 4.8f, r = 0.6f },
            new FoliageSpec { modelKey = "pine", x = -17.4f, z = 16.4f, rotY = 2.2f, height = 5.6f, r = 0.65f },
            new FoliageSpec { modelKey = "pine", x = 17.6f, z = -16.2f, rotY = 0.8f, height = 5.2f, r = 0.65f },
            new FoliageSpec { modelKey = "pine", x = 18.0f, z = 1.2f, rotY = 2.7f, height = 4.9f, r = 0.6f },
            new FoliageSpec { modelKey = "pine", x = 17.4f, z = 16.5f, rotY = 1.9f, height = 5.5f, r = 0.65f },
            new FoliageSpec { modelKey = "pine", x = -6.2f, z = -18.0f, rotY = 0.2f, height = 4.5f, r = 0.55f },
            new FoliageSpec { modelKey = "pine", x = 6.5f, z = -17.8f, rotY = 1.7f, height = 4.7f, r = 0.55f },
            new FoliageSpec { modelKey = "pine", x = 0.4f, z = 18.0f, rotY = 2.9f, height = 5.0f, r = 0.6f },
            new FoliageSpec { modelKey = "bush", x = -7.5f, z = -7.2f, rotY = 0.5f, height = 1.15f, r = 0.45f },
            new FoliageSpec { modelKey = "bush", x = 7.4f, z = -6.8f, rotY = 1.4f, height = 1.2f, r = 0.45f },
            new FoliageSpec { modelKey = "bush", x = -6.8f, z = 8.6f, rotY = 2.1f, height = 1.1f, r = 0.45f },
            new FoliageSpec { modelKey = "bush", x = 7.9f, z = 7.5f, rotY = 0.9f, height = 1.25f, r = 0.45f },
            new FoliageSpec { modelKey = "bush", x = -3.8f, z = 13.8f, rotY = 1.8f, height = 1.15f, r = 0.45f },
            new FoliageSpec { modelKey = "bush", x = 4.2f, z = 14.2f, rotY = 0.3f, height = 1.1f, r = 0.45f },
        };

        public static readonly DecoPropSpec[] DecoProps = new[]
        {
            new DecoPropSpec { type = "barrel", x = -8.1f, z = -8.8f, rotY = 0.2f },
            new DecoPropSpec { type = "barrel", x = -7.4f, z = -9.5f, rotY = 1.1f },
            new DecoPropSpec { type = "barrel", x = 8.3f, z = -8.6f, rotY = 0.7f },
            new DecoPropSpec { type = "barrel", x = 2.4f, z = -12.6f, rotY = 2.1f },
            new DecoPropSpec { type = "barrel", x = -8.5f, z = 7.6f, rotY = 0.4f },
            new DecoPropSpec { type = "barrel", x = 8.8f, z = 8.8f, rotY = 1.7f },
            new DecoPropSpec { type = "chest", x = -9.4f, z = -6.5f, rotY = 0.4f },
            new DecoPropSpec { type = "chest", x = 9.2f, z = -6.6f, rotY = -0.4f },
            new DecoPropSpec { type = "chest", x = -9.1f, z = 13.4f, rotY = 2.8f },
            new DecoPropSpec { type = "chest", x = 9.5f, z = 13.2f, rotY = -2.4f },
            new DecoPropSpec { type = "chest", x = -1.6f, z = -12.8f, rotY = 0.1f },
            new DecoPropSpec { type = "table", x = -4.2f, z = -2.5f, rotY = 0.2f },
            new DecoPropSpec { type = "table", x = 4.4f, z = -2.2f, rotY = -0.3f },
            new DecoPropSpec { type = "table", x = -4.5f, z = 5.5f, rotY = 0.8f },
            new DecoPropSpec { type = "table", x = 4.8f, z = 5.8f, rotY = -0.6f },
            new DecoPropSpec { type = "chair", x = -5.2f, z = -2.5f, rotY = 1.5f },
            new DecoPropSpec { type = "chair", x = -3.2f, z = -2.6f, rotY = -1.6f },
            new DecoPropSpec { type = "chair", x = 5.4f, z = -2.3f, rotY = -1.5f },
            new DecoPropSpec { type = "chair", x = -5.5f, z = 5.3f, rotY = 1.2f },
            new DecoPropSpec { type = "chair", x = 5.8f, z = 5.9f, rotY = -1.4f },
            new DecoPropSpec { type = "anvil", x = -14.8f, z = -6.2f, rotY = 0.5f },
            new DecoPropSpec { type = "anvil", x = 14.9f, z = -6.4f, rotY = -0.8f },
            new DecoPropSpec { type = "anvil", x = -14.5f, z = 7.2f, rotY = 1.9f },
            new DecoPropSpec { type = "anvil", x = 15.1f, z = 6.8f, rotY = -2.1f },
            new DecoPropSpec { type = "fox", x = -15.6f, z = -14.0f, rotY = 0.6f },
            new DecoPropSpec { type = "fox", x = 15.2f, z = -14.4f, rotY = -0.7f },
            new DecoPropSpec { type = "fox", x = -15.0f, z = 14.8f, rotY = 2.2f },
            new DecoPropSpec { type = "fox", x = 15.4f, z = 14.6f, rotY = -2.0f },
            new DecoPropSpec { type = "cat", x = -2.2f, z = 1.9f, rotY = 0.9f },
            new DecoPropSpec { type = "cat", x = 2.3f, z = -1.8f, rotY = -1.2f },
            new DecoPropSpec { type = "cat", x = -8.9f, z = 1.6f, rotY = 0.3f },
            new DecoPropSpec { type = "cat", x = 8.9f, z = -1.4f, rotY = -0.4f },
            new DecoPropSpec { type = "mushroom", x = -16.8f, z = -15.2f, rotY = 0.1f },
            new DecoPropSpec { type = "mushroom", x = -17.1f, z = 0.5f, rotY = 1.4f },
            new DecoPropSpec { type = "mushroom", x = 16.9f, z = -15.0f, rotY = 2.1f },
            new DecoPropSpec { type = "mushroom", x = 16.7f, z = 2.5f, rotY = 0.8f },
            new DecoPropSpec { type = "mushroom", x = -5.5f, z = -16.8f, rotY = 1.9f },
            new DecoPropSpec { type = "mushroom", x = 5.6f, z = -16.7f, rotY = 0.5f },
            new DecoPropSpec { type = "mushroom", x = -1.8f, z = 16.8f, rotY = 2.7f },
            new DecoPropSpec { type = "mushroom", x = 2.4f, z = 16.6f, rotY = -1.1f },
        };

        public static readonly Vector2[] HiderSpawns = new[]
        {
            new Vector2(-7.5f, -5.5f),
            new Vector2(7.5f, -5.5f),
            new Vector2(-7.5f, 6.5f),
            new Vector2(7.5f, 6.5f),
            new Vector2(-14.5f, 0.5f),
            new Vector2(14.5f, -0.5f),
            new Vector2(0.5f, 13.5f),
            new Vector2(-5.5f, -13.5f),
        };

        public static readonly Vector2 HunterSpawn = new Vector2(0f, 3.4f);

        public static void ClampPosition(ref float x, ref float z, float radius)
        {
            float lim = ArenaHalf - radius;
            x = Mathf.Clamp(x, -lim, lim);
            z = Mathf.Clamp(z, -lim, lim);

            for (int i = 0; i < Landmarks.Length; i++)
            {
                var lm = Landmarks[i];
                if (!lm.isBox)
                {
                    float dx = x - lm.x;
                    float dz = z - lm.z;
                    float minR = lm.r + radius;
                    float d2 = dx * dx + dz * dz;
                    if (d2 < minR * minR)
                    {
                        float d = Mathf.Sqrt(d2);
                        if (d < 0.001f) d = 0.001f;
                        x = lm.x + (dx / d) * minR;
                        z = lm.z + (dz / d) * minR;
                    }
                }
                else
                {
                    float cx = Mathf.Clamp(x, lm.x - lm.hx, lm.x + lm.hx);
                    float cz = Mathf.Clamp(z, lm.z - lm.hz, lm.z + lm.hz);
                    float dx = x - cx;
                    float dz = z - cz;
                    float d2 = dx * dx + dz * dz;
                    if (d2 < radius * radius)
                    {
                        if (d2 > 1e-6f)
                        {
                            float d = Mathf.Sqrt(d2);
                            x = cx + (dx / d) * radius;
                            z = cz + (dz / d) * radius;
                        }
                        else
                        {
                            float px = (lm.hx + radius) - Mathf.Abs(x - lm.x);
                            float pz = (lm.hz + radius) - Mathf.Abs(z - lm.z);
                            if (px < pz) x += x >= lm.x ? px : -px;
                            else z += z >= lm.z ? pz : -pz;
                        }
                    }
                }
            }

            for (int i = 0; i < Foliage.Length; i++)
            {
                var f = Foliage[i];
                float dx = x - f.x;
                float dz = z - f.z;
                float minR = f.r + radius;
                float d2 = dx * dx + dz * dz;
                if (d2 < minR * minR)
                {
                    float d = Mathf.Sqrt(d2);
                    if (d < 0.001f) d = 0.001f;
                    x = f.x + (dx / d) * minR;
                    z = f.z + (dz / d) * minR;
                }
            }
        }
    }
}
