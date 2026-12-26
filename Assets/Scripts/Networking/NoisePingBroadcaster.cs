using System;
using HideAndSeek.Player;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(PlayerController))]
    public sealed class NoisePingBroadcaster : NetworkBehaviour
    {
        public static event Action<Vector3, float> NoiseHeard;

        [SerializeField, Min(0.05f)] private float serverRateLimit = 0.18f;
        [SerializeField, Min(1f)] private float maximumHearingDistance = 36f;

        private PlayerController playerController;
        private float nextServerNoiseTime;

        private void Awake()
        {
            playerController = GetComponent<PlayerController>();
        }

        public override void OnStartLocalPlayer()
        {
            base.OnStartLocalPlayer();
            playerController.NoiseProduced += HandleLocalNoise;
        }

        public override void OnStopLocalPlayer()
        {
            playerController.NoiseProduced -= HandleLocalNoise;
            base.OnStopLocalPlayer();
        }

        private void HandleLocalNoise(float intensity, Vector3 position)
        {
            if (isLocalPlayer)
                CmdReportNoise(Mathf.Clamp01(intensity), position);
        }

        [Command]
        private void CmdReportNoise(float intensity, Vector3 reportedPosition)
        {
            PlayerMatchState player = GetComponent<PlayerMatchState>();
            if (player == null || player.Role != PlayerMatchRole.Hider ||
                player.IsCaught || player.IsEscaped) return;
            if (Time.time < nextServerNoiseTime) return;
            if (Vector3.Distance(transform.position, reportedPosition) > 2.5f) return;

            nextServerNoiseTime = Time.time + serverRateLimit;
            RpcReceiveNoise(netIdentity.netId, reportedPosition, intensity);
        }

        [ClientRpc]
        private void RpcReceiveNoise(uint sourceNetId, Vector3 position, float intensity)
        {
            if (!NetworkClient.active || NetworkClient.localPlayer == null ||
                NetworkClient.localPlayer.netId == sourceNetId) return;
            PlayerMatchState localState =
                NetworkClient.localPlayer.GetComponent<PlayerMatchState>();
            if (localState == null || localState.Role != PlayerMatchRole.Seeker) return;

            float hearingDistance = Mathf.Lerp(7f, maximumHearingDistance, intensity);
            if (Vector3.Distance(NetworkClient.localPlayer.transform.position, position) > hearingDistance)
                return;

            NoiseHeard?.Invoke(position, intensity);
        }
    }
}