using TMPro;
using UnityEngine;

namespace HideAndSeek.UI
{
    /// <summary>
    /// Отображает одну строку списка участников лобби.
    /// </summary>
    public sealed class LobbyPlayerRow : MonoBehaviour
    {
        private const string ReadyLabel = "Готов";
        private const string NotReadyLabel = "Не готов";
        private const string DefaultPlayerName = "Игрок";

        [SerializeField] private TMP_Text playerNameText;
        [SerializeField] private TMP_Text readyStateText;

        private string displayedPlayerName;
        private string displayedReadyLabel;

        public void SetData(string playerName, bool isReady)
        {
            string safePlayerName = string.IsNullOrWhiteSpace(playerName)
                ? DefaultPlayerName
                : playerName.Trim();

            if (playerNameText != null && displayedPlayerName != safePlayerName)
            {
                displayedPlayerName = safePlayerName;
                playerNameText.text = safePlayerName;
            }

            string readyLabel = isReady ? ReadyLabel : NotReadyLabel;
            if (readyStateText != null && displayedReadyLabel != readyLabel)
            {
                displayedReadyLabel = readyLabel;
                readyStateText.text = readyLabel;
            }
        }
    }
}
