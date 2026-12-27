using HideAndSeek.Networking;
using UnityEngine;

namespace HideAndSeek.UI
{
    public sealed class LobbyPanelVisibility : MonoBehaviour
    {
        [SerializeField] private GameObject lobbyPanel;
        private MatchRoundCoordinator coordinator;
        private NetworkRoundState lastState = (NetworkRoundState)(-1);
        private float nextCoordinatorSearchTime;

        private void Update()
        {
            if (coordinator == null && Time.unscaledTime >= nextCoordinatorSearchTime)
            {
                coordinator = FindObjectOfType<MatchRoundCoordinator>();
                nextCoordinatorSearchTime = Time.unscaledTime + 1f;
            }

            if (coordinator == null) return;
            if (lastState == coordinator.State) return;

            lastState = coordinator.State;
            if (lobbyPanel != null)
                lobbyPanel.SetActive(lastState != NetworkRoundState.Playing);
        }
    }
}