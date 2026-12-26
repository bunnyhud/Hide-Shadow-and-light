using UnityEngine;

namespace HideAndSeek.Input
{
    /// <summary>
    /// Скрывает сенсорные игровые элементы, когда выбран режим клавиатуры и мыши.
    /// Разместите компонент на корне сенсорного HUD.
    /// </summary>
    public sealed class TouchControlsVisibility : MonoBehaviour
    {
        [SerializeField] private InputSettings settings;

        private void Update()
        {
            if (settings == null)
            {
                return;
            }

            bool shouldShow = settings.ControlMode == InputControlMode.Touch;

            if (gameObject.activeSelf != shouldShow)
            {
                gameObject.SetActive(shouldShow);
            }
        }
    }
}
