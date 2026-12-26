using System.Collections;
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
        private PlayerMatchState localPlayer;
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
            noiseText.text = "ШУМ ПОБЛИЗОСТИ";
            noiseVisibleUntil = Time.time + 1.8f;
        }

        private void Update()
        {
            if (coordinator == null)
                coordinator = FindObjectOfType<MatchRoundCoordinator>();

            if (NetworkClient.active && NetworkClient.localPlayer != null)
                localPlayer = NetworkClient.localPlayer.GetComponent<PlayerMatchState>();
            else
                localPlayer = null;

            if (Time.time > noiseVisibleUntil) noiseText.text = string.Empty;

            if (coordinator != null)
            {
                timerText.text = FormatTime(coordinator.TimeRemaining);
                statusText.text = GetStateLabel(coordinator.State, coordinator.Result);
            }
            else
            {
                timerText.text = "--:--";
                statusText.text = "Ожидание комнаты";
            }

            if (localPlayer == null)
            {
                roleText.text = "РОЛЬ: —";
                batteryText.text = "ФОНАРЬ: —";
                return;
            }

            FlashlightController flashlight = localPlayer.GetComponent<FlashlightController>();
            batteryText.text = flashlight != null
                ? $"БАТАРЕЯ: {Mathf.RoundToInt(flashlight.BatteryNormalized * 100f)}%"
                : "ФОНАРЬ: —";

            string role = localPlayer.Role == PlayerMatchRole.Seeker
                ? "ИСКАТЕЛЬ"
                : localPlayer.Role == PlayerMatchRole.Hider ? "ПРЯЧУЩИЙСЯ" : "ОЖИДАНИЕ";
            if (localPlayer.IsCaught) role += " · ПОЙМАН";
            else if (localPlayer.IsHidden) role += " · В УКРЫТИИ";
            roleText.text = "РОЛЬ: " + role;
        }

        private static string FormatTime(float seconds)
        {
            int totalSeconds = Mathf.CeilToInt(Mathf.Max(0f, seconds));
            return $"{totalSeconds / 60:00}:{totalSeconds % 60:00}";
        }

        private static string GetStateLabel(NetworkRoundState state, Core.RoundResult result)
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