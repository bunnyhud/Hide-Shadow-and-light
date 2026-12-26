using UnityEngine;

namespace HideAndSeek.Input
{
    /// <summary>
    /// Настройки управления, доступные из инспектора и меню настроек.
    /// Выбранный режим сохраняется локально на устройстве.
    /// </summary>
    [CreateAssetMenu(
        fileName = "InputSettings",
        menuName = "HideAndSeek/Settings/Input"
    )]
    public sealed class InputSettings : ScriptableObject
    {
        private const string ControlModeKey = "hide_and_seek.input_mode";
        private const string MouseSensitivityKey = "hide_and_seek.mouse_sensitivity";
        private const string InvertMouseYKey = "hide_and_seek.invert_mouse_y";
        private const string CaptureCursorKey = "hide_and_seek.capture_cursor";

        [SerializeField] private InputControlMode controlMode = InputControlMode.Touch;
        [SerializeField, Min(0.01f)] private float mouseSensitivity = 1.0f;
        [SerializeField] private bool invertMouseY;
        [SerializeField] private bool captureCursor = true;

        public InputControlMode ControlMode => controlMode;
        public float MouseSensitivity => mouseSensitivity;
        public bool InvertMouseY => invertMouseY;
        public bool CaptureCursor => captureCursor;

        private void OnEnable()
        {
            LoadPreferences();
        }

        public void SetControlMode(InputControlMode mode)
        {
            controlMode = IsValidControlMode(mode) ? mode : InputControlMode.Touch;
            PlayerPrefs.SetInt(ControlModeKey, (int)controlMode);
            PlayerPrefs.Save();
        }

        public void SetMouseSensitivity(float value)
        {
            mouseSensitivity = Mathf.Clamp(value, 0.01f, 10.0f);
            PlayerPrefs.SetFloat(MouseSensitivityKey, mouseSensitivity);
            PlayerPrefs.Save();
        }

        public void SetInvertMouseY(bool value)
        {
            invertMouseY = value;
            PlayerPrefs.SetInt(InvertMouseYKey, value ? 1 : 0);
            PlayerPrefs.Save();
        }

        public void SetCaptureCursor(bool value)
        {
            captureCursor = value;
            PlayerPrefs.SetInt(CaptureCursorKey, value ? 1 : 0);
            PlayerPrefs.Save();
        }

        private void LoadPreferences()
        {
            InputControlMode savedMode = (InputControlMode)PlayerPrefs.GetInt(
                ControlModeKey,
                (int)controlMode
            );
            controlMode = IsValidControlMode(savedMode)
                ? savedMode
                : InputControlMode.Touch;

            mouseSensitivity = Mathf.Clamp(
                PlayerPrefs.GetFloat(MouseSensitivityKey, mouseSensitivity),
                0.1f,
                3f
            );

            invertMouseY = PlayerPrefs.GetInt(
                InvertMouseYKey,
                invertMouseY ? 1 : 0
            ) == 1;

            captureCursor = PlayerPrefs.GetInt(
                CaptureCursorKey,
                captureCursor ? 1 : 0
            ) == 1;
        }

        private static bool IsValidControlMode(InputControlMode mode)
        {
            return mode == InputControlMode.Touch ||
                   mode == InputControlMode.KeyboardAndMouse;
        }
    }
}
