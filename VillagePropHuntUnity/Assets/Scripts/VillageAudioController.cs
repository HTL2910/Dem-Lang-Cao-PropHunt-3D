using UnityEngine;

namespace VillagePropHunt
{
    public class VillageAudioController : MonoBehaviour
    {
        public AudioClip morphClip;
        public AudioClip radarClip;
        public AudioClip hitClip;
        public AudioClip stepClip;
        public AudioClip tauntClip;
        public AudioClip winClip;
        public AudioClip windLoopClip;

        public bool Muted { get; private set; }

        private AudioSource _sfxSource;
        private AudioSource _windSource;

        private void Awake()
        {
            _sfxSource = gameObject.AddComponent<AudioSource>();
            _sfxSource.playOnAwake = false;

            _windSource = gameObject.AddComponent<AudioSource>();
            _windSource.loop = true;
            _windSource.volume = 0.16f;
            if (windLoopClip != null)
            {
                _windSource.clip = windLoopClip;
                _windSource.Play();
            }
        }

        public void ToggleMute()
        {
            Muted = !Muted;
            _windSource.mute = Muted;
            _sfxSource.mute = Muted;
        }

        public void Play(string key, float volume = 0.55f)
        {
            if (Muted) return;
            AudioClip clip = key switch
            {
                "morph" => morphClip,
                "radar" => radarClip,
                "hit" => hitClip,
                "step" => stepClip,
                "taunt" => tauntClip,
                "win" => winClip,
                _ => null
            };
            if (clip != null) _sfxSource.PlayOneShot(clip, volume);
        }
    }
}
