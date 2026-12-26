using HideAndSeek.Networking;
using UnityEngine;

namespace HideAndSeek.UI
{
    public sealed class LobbyPanelVisibility : MonoBehaviour
    {
        [SerializeField] private GameObject lobbyPanel;
        private MatchRoundCoordinator coordinator;
        private NetworkRoundState lastState = (NetworkRoundState)(-1);

        private void Update()
        {
            if (coordinator == null)
                coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator == null) return;
            if (lastState == coordinator.State) return;

            lastState = coordinator.State;
            if (lobbyPanel != null)
                lobbyPanel.SetActive(lastState != NetworkRoundState.Playing);
        }
    }
}