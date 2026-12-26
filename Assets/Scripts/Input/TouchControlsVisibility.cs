using UnityEngine;

namespace HideAndSeek.Input
{
    /// <summary>
    /// Показывает или скрывает сенсорный HUD в зависимости от режима управления.
    /// Сам компонент должен находиться вне targetRoot, чтобы не отключить себя.
    /// </summary>
    public sealed class TouchControlsVisibility : MonoBehaviour
    {
        [SerializeField] private InputSettings settings;
        [SerializeField] private GameObject targetRoot;

        private void Update()
        {
            if (settings == null || targetRoot == null)
            {
                return;
            }

            bool shouldShow = settings.ControlMode == InputControlMode.Touch;

            if (targetRoot.activeSelf != shouldShow)
            {
                targetRoot.SetActive(shouldShow);
            }
        }
    }
}
