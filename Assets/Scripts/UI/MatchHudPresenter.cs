using HideAndSeek.Core;
using HideAndSeek.Networking;
using Mirror;
using TMPro;
using UnityEngine;

namespace HideAndSeek.UI
{
    public sealed class MatchHudPresenter : MonoBehaviour
    {
        [SerializeField] private TMP_Text roleText;
        [SerializeField] private TMP_Text timerText;
        [SerializeField] private TMP_Text statusText;
        [SerializeField] private TMP_Text batteryText;
        [SerializeField] private TMP_Text noiseText;

        private MatchRoundCoordinator coordinator;
        private NetworkIdentity cachedLocalIdentity;
        private PlayerMatchState localPlayer;
        private FlashlightController localFlashlight;
        private float nextCoordinatorSearchTime;
        private float noiseVisibleUntil;

        private void OnEnable()
        {
            NoisePingBroadcaster.NoiseHeard += HandleNoiseHeard;
        }

        private void OnDisable()
        {
            NoisePingBroadcaster.NoiseHeard -= HandleNoiseHeard;
        }

        private void HandleNoiseHeard(Vector3 position, float intensity)
        {
            if (noiseText == null) return;
            noiseText.text = "ШУМ ПОБЛИЗОСТИ";
            noiseVisibleUntil = Time.time + 1.8f;
        }

        private void Update()
        {
            if (coordinator == null && Time.unscaledTime >= nextCoordinatorSearchTime)
            {
                coordinator = FindObjectOfType<MatchRoundCoordinator>();
                nextCoordinatorSearchTime = Time.unscaledTime + 1f;
            }

            NetworkIdentity currentIdentity = NetworkClient.active ? NetworkClient.localPlayer : null;
            if (currentIdentity != cachedLocalIdentity)
            {
                cachedLocalIdentity = currentIdentity;
                localPlayer = cachedLocalIdentity != null
                    ? cachedLocalIdentity.GetComponent<PlayerMatchState>()
                    : null;
                localFlashlight = localPlayer != null
                    ? localPlayer.GetComponent<FlashlightController>()
                    : null;
            }

            if (noiseText != null && Time.time > noiseVisibleUntil)
                noiseText.text = string.Empty;

            if (coordinator != null)
            {
                if (timerText != null)
                    timerText.text = FormatTime(coordinator.TimeRemaining);
                if (statusText != null)
                    statusText.text = GetStateLabel(coordinator.State, coordinator.Result);
            }
            else
            {
                if (timerText != null) timerText.text = "--:--";
                if (statusText != null) statusText.text = "Ожидание комнаты";
            }

            if (localPlayer == null)
            {
                if (roleText != null) roleText.text = "РОЛЬ: —";
                if (batteryText != null) batteryText.text = "ФОНАРЬ: —";
                return;
            }

            if (batteryText != null)
            {
                batteryText.text = localFlashlight != null
                    ? $"БАТАРЕЯ: {Mathf.RoundToInt(localFlashlight.BatteryNormalized * 100f)}%"
                    : "ФОНАРЬ: —";
            }

            string role = localPlayer.Role == PlayerMatchRole.Seeker
                ? "ИСКАТЕЛЬ"
                : localPlayer.Role == PlayerMatchRole.Hider ? "ПРЯЧУЩИЙСЯ" : "ОЖИДАНИЕ";
            if (localPlayer.IsCaught) role += " · ПОЙМАН";
            else if (localPlayer.IsHidden) role += " · В УКРЫТИИ";
            if (roleText != null) roleText.text = "РОЛЬ: " + role;
        }

        private static string FormatTime(float seconds)
        {
            int totalSeconds = Mathf.CeilToInt(Mathf.Max(0f, seconds));
            return $"{totalSeconds / 60:00}:{totalSeconds % 60:00}";
        }

        private static string GetStateLabel(NetworkRoundState state, RoundResult result)
        {
            switch (state)
            {
                case NetworkRoundState.Countdown: return "Раунд скоро начнётся";
                case NetworkRoundState.Playing: return "РАУНД ИДЁТ";
                case NetworkRoundState.Finished:
                    return result == Core.RoundResult.SeekersWon
                        ? "Искатели победили"
                        : result == Core.RoundResult.HidersWon ? "Прячущиеся победили" : "Раунд завершён";
                default: return "Ожидание игроков";
            }
        }
    }
}