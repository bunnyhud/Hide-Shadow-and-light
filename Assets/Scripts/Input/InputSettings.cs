using UnityEngine;

namespace HideAndSeek.Input
{
    /// <summary>
    /// Настройки управления, доступные из инспектора и меню настроек.
    /// </summary>
    [CreateAssetMenu(
        fileName = "InputSettings",
        menuName = "HideAndSeek/Settings/Input"
    )]
    public sealed class InputSettings : ScriptableObject
    {
        [SerializeField] private InputControlMode controlMode = InputControlMode.Touch;
        [SerializeField, Min(0.01f)] private float mouseSensitivity = 1.0f;
        [SerializeField] private bool invertMouseY;
        [SerializeField] private bool captureCursor = true;

        public InputControlMode ControlMode => controlMode;
        public float MouseSensitivity => mouseSensitivity;
        public bool InvertMouseY => invertMouseY;
        public bool CaptureCursor => captureCursor;

        public void SetControlMode(InputControlMode mode)
        {
            controlMode = mode;
        }

        public void SetMouseSensitivity(float value)
        {
            mouseSensitivity = Mathf.Clamp(value, 0.01f, 10.0f);
        }

        public void SetInvertMouseY(bool value)
        {
            invertMouseY = value;
        }

        public void SetCaptureCursor(bool value)
        {
            captureCursor = value;
        }
    }
}
