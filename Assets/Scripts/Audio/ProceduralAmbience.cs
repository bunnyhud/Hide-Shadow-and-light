using System;
using UnityEngine;

namespace HideAndSeek.Audio
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(AudioSource))]
    public sealed class ProceduralAmbience : MonoBehaviour
    {
        [SerializeField, Range(0f, 0.5f)] private float ambienceVolume = 0.14f;
        [SerializeField, Range(8000, 44100)] private int sampleRate = 22050;
        [SerializeField, Range(4f, 20f)] private float loopDuration = 12f;

        private AudioSource audioSource;
        private AudioClip generatedClip;
        private int currentBiome = -1;

        private void Awake()
        {
            audioSource = GetComponent<AudioSource>();
            audioSource.playOnAwake = false;
            audioSource.loop = true;
            audioSource.spatialBlend = 0f;
            audioSource.volume = ambienceVolume;
            audioSource.dopplerLevel = 0f;
        }

        private void Start()
        {
            SetBiome(1);
        }

        private void OnDestroy()
        {
            if (generatedClip != null) Destroy(generatedClip);
        }

        public void SetBiome(int biomeId)
        {
            if (currentBiome == biomeId) return;
            currentBiome = biomeId;

            if (generatedClip != null)
            {
                audioSource.Stop();
                Destroy(generatedClip);
            }

            generatedClip = CreateAmbienceClip(biomeId);
            audioSource.clip = generatedClip;
            audioSource.volume = ambienceVolume;
            audioSource.Play();
        }

        private AudioClip CreateAmbienceClip(int biomeId)
        {
            int sampleCount = Mathf.CeilToInt(sampleRate * loopDuration);
            float[] samples = new float[sampleCount];
            System.Random random = new System.Random(104729 + biomeId * 7919);
            float filteredNoise = 0f;

            float baseFrequency = biomeId == 2 ? 38f : biomeId == 4 ? 29f : 46f;
            float noiseAmount = biomeId == 3 || biomeId == 4 ? 0.12f : 0.08f;

            for (int index = 0; index < sampleCount; index++)
            {
                float time = (float)index / sampleRate;
                float noise = (float)(random.NextDouble() * 2.0 - 1.0);
                filteredNoise = Mathf.Lerp(filteredNoise, noise, 0.035f);

                float drone = Mathf.Sin(time * baseFrequency * Mathf.PI * 2f) * 0.12f;
                float wind = Mathf.Sin(time * 0.25f * Mathf.PI * 2f) * 0.07f;
                float secondary = Mathf.Sin(time * 0.5f * Mathf.PI * 2f + biomeId) * 0.035f;
                float fadeIn = Mathf.Clamp01(time / 0.35f);
                float fadeOut = Mathf.Clamp01((loopDuration - time) / 0.35f);
                float fade = Mathf.Min(fadeIn, fadeOut);

                samples[index] = Mathf.Clamp(
                    (drone + wind + secondary + filteredNoise * noiseAmount) * fade,
                    -0.7f,
                    0.7f);
            }

            AudioClip clip = AudioClip.Create(
                $"ProceduralAmbience_Biome_{biomeId}",
                sampleCount,
                1,
                sampleRate,
                false);
            clip.SetData(samples, 0);
            return clip;
        }
    }
}