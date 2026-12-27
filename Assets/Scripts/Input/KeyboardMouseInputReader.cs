using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.Controls;

namespace HideAndSeek.Input
{
    /// <summary>
    /// Читает внешнюю клавиатуру и мышь через Unity Input System.
    /// Работает с USB OTG и Bluetooth HID-устройствами, если Android их распознал.
    /// </summary>
    public sealed class KeyboardMouseInputReader : MonoBehaviour
    {
        [SerializeField] private InputSettings settings;

        public Vector2 Move { get; private set; }
        public Vector2 Look { get; private set; }
        public bool RunHeld { get; private set; }
        public bool CrouchHeld { get; private set; }
        public bool InteractPressed { get; private set; }
        public bool FlashlightPressed { get; private set; }
        public bool MenuPressed { get; private set; }

        private void OnEnable()
        {
            ApplyCursorState();
        }

        private void OnDisable()
        {
            ReleaseCursor();
            ResetInput();
        }

        private void OnApplicationFocus(bool hasFocus)
        {
            if (hasFocus)
            {
                ApplyCursorState();
                return;
            }

            ReleaseCursor();
            ResetInput();
        }

        private void OnApplicationPause(bool isPaused)
        {
            if (isPaused)
            {
                ReleaseCursor();
                ResetInput();
            }
            else
            {
                ApplyCursorState();
            }
        }

        private void Update()
        {
            if (settings == null ||
                settings.ControlMode != InputControlMode.KeyboardAndMouse)
            {
                ResetInput();
                ApplyCursorState(false);
                return;
            }

            Keyboard keyboard = Keyboard.current;
            Mouse mouse = Mouse.current;

            ReadMovement(keyboard);
            ReadLook(mouse);
            ReadActions(keyboard, mouse);
            ApplyCursorState();
        }

        private void ReadMovement(Keyboard keyboard)
        {
            if (keyboard == null)
            {
                Move = Vector2.zero;
                RunHeld = false;
                CrouchHeld = false;
                return;
            }

            float horizontal = ReadAxis(
                keyboard.aKey.isPressed,
                keyboard.dKey.isPressed
            );

            float vertical = ReadAxis(
                keyboard.sKey.isPressed,
                keyboard.wKey.isPressed
            );

            Move = Vector2.ClampMagnitude(
                new Vector2(horizontal, vertical),
                1.0f
            );

            RunHeld = keyboard.leftShiftKey.isPressed ||
                      keyboard.rightShiftKey.isPressed;

            CrouchHeld = keyboard.leftCtrlKey.isPressed ||
                         keyboard.rightCtrlKey.isPressed;
        }

        private void ReadLook(Mouse mouse)
        {
            if (mouse == null || Cursor.lockState != CursorLockMode.Locked)
            {
                Look = Vector2.zero;
                return;
            }

            Vector2 delta = mouse.delta.ReadValue();
            float verticalSign = settings.InvertMouseY ? 1.0f : -1.0f;

            Look = new Vector2(
                delta.x,
                delta.y * verticalSign
            ) * settings.MouseSensitivity;
        }

        private void ReadActions(Keyboard keyboard, Mouse mouse)
        {
            InteractPressed = keyboard != null &&
                              keyboard.eKey.wasPressedThisFrame;

            FlashlightPressed = keyboard != null &&
                                keyboard.fKey.wasPressedThisFrame;

            MenuPressed = keyboard != null &&
                          keyboard.escapeKey.wasPressedThisFrame;

            if (mouse != null && mouse.rightButton.wasPressedThisFrame)
            {
                // Правую кнопку можно использовать для способности роли.
            }
        }

        private void ApplyCursorState(bool useSettings = true)
        {
            bool shouldCapture = useSettings &&
                                 settings != null &&
                                 settings.ControlMode == InputControlMode.KeyboardAndMouse &&
                                 settings.CaptureCursor &&
                                 isActiveAndEnabled;

            Cursor.lockState = shouldCapture
                ? CursorLockMode.Locked
                : CursorLockMode.None;

            Cursor.visible = !shouldCapture;
        }

        private static float ReadAxis(bool negativePressed, bool positivePressed)
        {
            return (positivePressed ? 1.0f : 0.0f) -
                   (negativePressed ? 1.0f : 0.0f);
        }

        private static void ReleaseCursor()
        {
            Cursor.lockState = CursorLockMode.None;
            Cursor.visible = true;
        }

        private void ResetInput()
        {
            Move = Vector2.zero;
            Look = Vector2.zero;
            RunHeld = false;
            CrouchHeld = false;
            InteractPressed = false;
            FlashlightPressed = false;
            MenuPressed = false;
        }
    }
}
