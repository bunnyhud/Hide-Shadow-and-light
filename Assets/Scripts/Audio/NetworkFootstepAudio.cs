using System;
using HideAndSeek.Player;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Audio
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(PlayerController))]
    public sealed class NetworkFootstepAudio : NetworkBehaviour
    {
        [SerializeField, Min(0.1f)] private float audibleDistance = 22f;
        [SerializeField, Range(0f, 1f)] private float volume = 0.32f;
        [SerializeField, Min(0.05f)] private float serverRateLimit = 0.16f;

        private PlayerController playerController;
        private AudioSource audioSource;
        private AudioClip footstepClip;
        private float nextAllowedStepTime;

        private void Awake()
        {
            playerController = GetComponent<PlayerController>();
            audioSource = gameObject.AddComponent<AudioSource>();
            audioSource.playOnAwake = false;
            audioSource.loop = false;
            audioSource.spatialBlend = 1f;
            audioSource.rolloffMode = AudioRolloffMode.Logarithmic;
            audioSource.minDistance = 1.5f;
            audioSource.maxDistance = audibleDistance;
            audioSource.dopplerLevel = 0f;
            footstepClip = CreateFootstepClip();
        }

        public override void OnStartLocalPlayer()
        {
            base.OnStartLocalPlayer();
            if (playerController != null)
                playerController.NoiseProduced += HandleLocalMovementNoise;
        }

        public override void OnStopLocalPlayer()
        {
            if (playerController != null)
                playerController.NoiseProduced -= HandleLocalMovementNoise;
            base.OnStopLocalPlayer();
        }

        private void OnDestroy()
        {
            if (footstepClip != null) Destroy(footstepClip);
        }

        private void HandleLocalMovementNoise(float intensity, Vector3 position)
        {
            if (isLocalPlayer)
                CmdReportFootstep(Mathf.Clamp01(intensity), position);
        }

        [Command]
        private void CmdReportFootstep(float intensity, Vector3 reportedPosition)
        {
            if (Time.time < nextAllowedStepTime) return;
            if (Vector3.Distance(transform.position, reportedPosition) > 2.5f) return;

            nextAllowedStepTime = Time.time + serverRateLimit;
            RpcPlayFootstep(reportedPosition, intensity);
        }

        [ClientRpc]
        private void RpcPlayFootstep(Vector3 position, float intensity)
        {
            if (!NetworkClient.active || NetworkClient.localPlayer == null) return;
            if (Vector3.Distance(NetworkClient.localPlayer.transform.position, position) > audibleDistance)
                return;
            if (footstepClip == null || audioSource == null) return;

            transform.position = position;
            audioSource.volume = volume * Mathf.Lerp(0.55f, 1f, intensity);
            audioSource.pitch = UnityEngine.Random.Range(0.92f, 1.08f);
            audioSource.PlayOneShot(footstepClip);
        }

        private static AudioClip CreateFootstepClip()
        {
            const int sampleRate = 22050;
            const float duration = 0.19f;
            int sampleCount = Mathf.CeilToInt(sampleRate * duration);
            float[] samples = new float[sampleCount];
            System.Random random = new System.Random(271828);
            float filteredNoise = 0f;

            for (int index = 0; index < sampleCount; index++)
            {
                float time = (float)index / sampleRate;
                float progress = time / duration;
                float envelope = Mathf.Pow(1f - progress, 3f);
                float noise = (float)(random.NextDouble() * 2.0 - 1.0);
                filteredNoise = Mathf.Lerp(filteredNoise, noise, 0.18f);
                float thump = Mathf.Sin(time * 105f * Mathf.PI * 2f) *
                              Mathf.Exp(-time * 28f) * 0.42f;
                float grit = (noise - filteredNoise * 0.45f) *
                             Mathf.Exp(-time * 19f) * 0.16f;
                samples[index] = Mathf.Clamp((thump + grit) * envelope, -0.8f, 0.8f);
            }

            AudioClip clip = AudioClip.Create(
                "ProceduralFootstep",
                sampleCount,
                1,
                sampleRate,
                false);
            clip.SetData(samples, 0);
            return clip;
        }
    }
}