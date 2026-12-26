using TMPro;
using UnityEngine;

namespace HideAndSeek.UI
{
    /// <summary>
    /// Отображает одну строку списка участников лобби.
    /// </summary>
    public sealed class LobbyPlayerRow : MonoBehaviour
    {
        [SerializeField] private TMP_Text playerNameText;
        [SerializeField] private TMP_Text readyStateText;

        public void SetData(string playerName, bool isReady)
        {
            if (playerNameText != null)
            {
                playerNameText.text = playerName;
            }

            if (readyStateText != null)
            {
                readyStateText.text = isReady ? "Готов" : "Не готов";
            }
        }
    }
}
