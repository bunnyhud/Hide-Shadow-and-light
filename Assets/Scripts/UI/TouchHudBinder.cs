using HideAndSeek.Player;
using Mirror;
using UnityEngine;

namespace HideAndSeek.UI
{
    /// <summary>
    /// Перепривязывает сенсорный HUD к локальному сетевому экземпляру игрока.
    /// </summary>
    public sealed class TouchHudBinder : MonoBehaviour
    {
        [SerializeField] private Transform controlsRoot;
        [SerializeField] private TouchStickUI[] sticks;
        [SerializeField] private TouchActionButton[] actionButtons;

        private TouchInputReader boundReader;

        private void Awake()
        {
            if (controlsRoot != null)
            {
                sticks = controlsRoot.GetComponentsInChildren<TouchStickUI>(true);
                actionButtons = controlsRoot.GetComponentsInChildren<TouchActionButton>(true);
            }
        }

        private void Update()
        {
            TouchInputReader currentReader = null;
            if (NetworkClient.active && NetworkClient.localPlayer != null)
            {
                currentReader = NetworkClient.localPlayer.GetComponent<TouchInputReader>();
            }

            if (currentReader == boundReader) return;
            boundReader = currentReader;

            foreach (TouchStickUI stick in sticks)
            {
                if (stick != null) stick.Bind(boundReader);
            }

            foreach (TouchActionButton button in actionButtons)
            {
                if (button != null) button.Bind(boundReader);
            }
        }
    }
}