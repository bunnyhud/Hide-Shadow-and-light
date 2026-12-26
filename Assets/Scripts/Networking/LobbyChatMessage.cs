using System;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    /// <summary>
    /// Серверная проверка и рассылка коротких сообщений чата комнаты.
    /// Компонент должен находиться на Player Prefab.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class LobbyChatMessage : NetworkBehaviour
    {
        public static event Action<string, string> MessageReceived;

        private const int MaxMessageLength = 180;

        [Command]
        public void CmdSendMessage(string rawMessage)
        {
            if (string.IsNullOrWhiteSpace(rawMessage))
            {
                return;
            }

            string message = rawMessage.Trim();
            if (message.Length > MaxMessageLength)
            {
                message = message.Substring(0, MaxMessageLength);
            }

            LobbyPlayerInfo playerInfo = GetComponent<LobbyPlayerInfo>();
            string senderName = playerInfo != null ? playerInfo.DisplayName : "Игрок";
            RpcReceiveMessage(senderName, message);
        }

        [ClientRpc]
        private void RpcReceiveMessage(string senderName, string message)
        {
            MessageReceived?.Invoke(senderName, message);
        }
    }
}
