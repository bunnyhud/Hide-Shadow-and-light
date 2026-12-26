using UnityEngine;
using UnityEngine.UI;

namespace HideAndSeek.Input
{
    /// <summary>
    /// Переключатель режима управления в меню настроек.
    /// Привяжите Toggle в Inspector: включено — клавиатура и мышь.
    /// </summary>
    [RequireComponent(typeof(Toggle))]
    public sealed class InputModeToggle : MonoBehaviour
    {
        [SerializeField] private InputSettings settings;
        [SerializeField] private Toggle modeToggle;

        private void Reset()
        {
            modeToggle = GetComponent<Toggle>();
        }

        private void Awake()
        {
            if (modeToggle == null)
            {
                modeToggle = GetComponent<Toggle>();
            }

            if (settings == null || modeToggle == null)
            {
                Debug.LogError(
                    "InputModeToggle: назначьте InputSettings и Toggle.",
                    this
                );
                enabled = false;
                return;
            }

            modeToggle.SetIsOnWithoutNotify(
                settings.ControlMode == InputControlMode.KeyboardAndMouse
            );

            modeToggle.onValueChanged.AddListener(OnModeChanged);
        }

        private void OnDestroy()
        {
            if (modeToggle != null)
            {
                modeToggle.onValueChanged.RemoveListener(OnModeChanged);
            }
        }

        private void OnModeChanged(bool useKeyboardAndMouse)
        {
            settings.SetControlMode(
                useKeyboardAndMouse
                    ? InputControlMode.KeyboardAndMouse
                    : InputControlMode.Touch
            );
        }
    }
}
