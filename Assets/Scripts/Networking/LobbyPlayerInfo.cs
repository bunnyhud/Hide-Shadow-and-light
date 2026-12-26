using System;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    /// <summary>
    /// Сетевые данные участника комнаты: имя и готовность.
    /// Добавляется на Player Prefab вместе с NetworkIdentity.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class LobbyPlayerInfo : NetworkBehaviour
    {
        public static event Action RosterChanged;

        [SyncVar(hook = nameof(OnDisplayNameChanged))]
        [SerializeField] private string displayName = "Игрок";

        [SyncVar(hook = nameof(OnReadyChanged))]
        [SerializeField] private bool isReady;

        public string DisplayName => displayName;
        public bool IsReady => isReady;

        public override void OnStartClient()
        {
            base.OnStartClient();
            RosterChanged?.Invoke();
        }

        public override void OnStopClient()
        {
            RosterChanged?.Invoke();
            base.OnStopClient();
        }

        public override void OnStartLocalPlayer()
        {
            base.OnStartLocalPlayer();
            string savedName = PlayerPrefs.GetString("player_display_name", "Игрок");
            CmdSetDisplayName(savedName);
        }

        [Command]
        public void CmdSetDisplayName(string requestedName)
        {
            string safeName = string.IsNullOrWhiteSpace(requestedName)
                ? "Игрок"
                : requestedName.Trim();

            if (safeName.Length > 20)
            {
                safeName = safeName.Substring(0, 20);
            }

            displayName = safeName;
        }

        [Command]
        public void CmdSetReady(bool ready)
        {
            MatchRoundCoordinator coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator != null &&
                (coordinator.State == NetworkRoundState.Playing ||
                 coordinator.State == NetworkRoundState.Finished))
                return;

            isReady = ready;
        }

        [Server]
        public void ServerSetReady(bool ready)
        {
            isReady = ready;
        }

        private void OnDisplayNameChanged(string oldValue, string newValue)
        {
            RosterChanged?.Invoke();
        }

        private void OnReadyChanged(bool oldValue, bool newValue)
        {
            RosterChanged?.Invoke();
        }
    }
}
