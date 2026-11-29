using UnityEngine;
using UnityEngine.Rendering;

namespace VillagePropHunt
{
    public class VillageVFXController : MonoBehaviour
    {
        public Texture2D smokeTex;
        public Texture2D magicTex;
        public Texture2D sparkTex;
        public Texture2D starTex;
        public Texture2D circleTex;

        private Material _fireflyMat;
        private Material _burstMat;
        private Material _ringMat;
        private ParticleSystem _burstSys;
        private ParticleSystem _ringSys;

        private void Start()
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Particles/Unlit");
            if (shader == null) shader = Shader.Find("Particles/Standard Unlit");

            _fireflyMat = MakeAdditiveMat(shader, sparkTex);
            _burstMat = MakeAdditiveMat(shader, starTex);
            _ringMat = MakeAdditiveMat(shader, circleTex);

            BuildFireflies();
            _burstSys = CreateOneShotBurst("VfxBurst", _burstMat, 0.55f);
            _ringSys = CreateOneShotRing("VfxRing", _ringMat);
        }

        private static Material MakeAdditiveMat(Shader shader, Texture2D tex)
        {
            var mat = new Material(shader);
            if (tex != null)
            {
                mat.mainTexture = tex;
                mat.SetTexture("_BaseMap", tex);
            }
            mat.SetFloat("_Surface", 1f);
            mat.SetFloat("_Blend", 2f);
            mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            mat.SetInt("_DstBlend", (int)BlendMode.One);
            mat.SetInt("_ZWrite", 0);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = 3000;
            return mat;
        }

        private void BuildFireflies()
        {
            var go = new GameObject("MidnightFireflies");
            go.transform.SetParent(transform, false);
            var ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.maxParticles = 220;
            main.startLifetime = 6.5f;
            main.startSpeed = 0.35f;
            main.startSize = new ParticleSystem.MinMaxCurve(0.18f, 0.38f);
            main.startColor = new Color(0.42f, 1.0f, 0.78f, 0.72f);
            main.simulationSpace = ParticleSystemSimulationSpace.World;

            var emission = ps.emission;
            emission.rateOverTime = 35f;

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(38f, 3.2f, 38f);
            go.transform.position = new Vector3(0f, 1.9f, 0f);

            var colOverTime = ps.colorOverLifetime;
            colOverTime.enabled = true;
            var grad = new Gradient();
            grad.SetKeys(
                new[] { new GradientColorKey(new Color(0.45f, 1f, 0.8f), 0f), new GradientColorKey(new Color(0.75f, 0.9f, 1f), 1f) },
                new[] { new GradientAlphaKey(0f, 0f), new GradientAlphaKey(0.85f, 0.5f), new GradientAlphaKey(0f, 1f) }
            );
            colOverTime.color = grad;

            var rend = ps.GetComponent<ParticleSystemRenderer>();
            rend.material = _fireflyMat;
        }

        private ParticleSystem CreateOneShotBurst(string name, Material mat, float lifetime)
        {
            var go = new GameObject(name);
            go.transform.SetParent(transform, false);
            var ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.playOnAwake = false;
            main.loop = false;
            main.startLifetime = lifetime;
            main.startSpeed = new ParticleSystem.MinMaxCurve(1.8f, 4.2f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.25f, 0.55f);
            main.gravityModifier = 0.65f;
            main.simulationSpace = ParticleSystemSimulationSpace.World;

            var emission = ps.emission;
            emission.enabled = false;
            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Sphere;
            shape.radius = 0.25f;

            var rend = ps.GetComponent<ParticleSystemRenderer>();
            rend.material = mat;
            return ps;
        }

        private ParticleSystem CreateOneShotRing(string name, Material mat)
        {
            var go = new GameObject(name);
            go.transform.SetParent(transform, false);
            var ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.playOnAwake = false;
            main.loop = false;
            main.startLifetime = 1.15f;
            main.startSpeed = 0f;
            main.startSize = 8f;
            main.simulationSpace = ParticleSystemSimulationSpace.World;

            var emission = ps.emission;
            emission.enabled = false;

            var sol = ps.sizeOverLifetime;
            sol.enabled = true;
            sol.size = new ParticleSystem.MinMaxCurve(1f, AnimationCurve.Linear(0f, 0.1f, 1f, 1f));

            var col = ps.colorOverLifetime;
            col.enabled = true;
            var g = new Gradient();
            g.SetKeys(
                new[] { new GradientColorKey(Color.white, 0f), new GradientColorKey(Color.white, 1f) },
                new[] { new GradientAlphaKey(0.9f, 0f), new GradientAlphaKey(0f, 1f) }
            );
            col.color = g;

            var rend = ps.GetComponent<ParticleSystemRenderer>();
            rend.renderMode = ParticleSystemRenderMode.HorizontalBillboard;
            rend.material = mat;
            return ps;
        }

        public void PlayMorph(Vector3 pos)
        {
            EmitBurst(pos + Vector3.up * 0.35f, new Color(0.65f, 0.48f, 1f), 28);
            EmitRing(pos + Vector3.up * 0.08f, new Color(0.65f, 0.48f, 1f), 3.4f);
        }

        public void PlayTaunt(Vector3 pos)
        {
            EmitBurst(pos + Vector3.up * 0.55f, new Color(1f, 0.83f, 0.42f), 26);
            EmitRing(pos + Vector3.up * 0.08f, new Color(1f, 0.83f, 0.42f), 8.5f);
        }

        public void PlayRadar(Vector3 pos)
        {
            EmitRing(pos + Vector3.up * 0.08f, new Color(0.32f, 0.97f, 0.87f), 22.0f);
        }

        public void PlayHit(Vector3 pos, bool caught)
        {
            Color col = caught ? new Color(1f, 0.35f, 0.52f) : new Color(1f, 0.8f, 0.45f);
            EmitBurst(pos + Vector3.up * 0.45f, col, caught ? 48 : 22);
            if (caught) EmitRing(pos + Vector3.up * 0.08f, col, 6.0f);
        }

        private void EmitBurst(Vector3 pos, Color color, int count)
        {
            if (_burstSys == null) return;
            _burstSys.transform.position = pos;
            var main = _burstSys.main;
            main.startColor = color;
            _burstSys.Emit(count);
        }

        private void EmitRing(Vector3 pos, Color color, float size)
        {
            if (_ringSys == null) return;
            _ringSys.transform.position = pos;
            var main = _ringSys.main;
            main.startColor = color;
            main.startSize = size;
            _ringSys.Emit(1);
        }
    }
}
