using UnityEngine;

namespace HideAndSeek.Player
{
    /// <summary>
    /// Приёмник значений от экранного джойстика и сенсорных кнопок.
    /// UI сможет передавать сюда значения через Unity Events или собственные адаптеры.
    /// </summary>
    public sealed class TouchInputReader : MonoBehaviour
    {
        public Vector2 Move { get; private set; }
        public Vector2 Look { get; private set; }
        public bool RunHeld { get; private set; }
        public bool CrouchHeld { get; private set; }
        public bool InteractPressed { get; private set; }
        public bool FlashlightPressed { get; private set; }

        private void OnApplicationFocus(bool hasFocus)
        {
            if (!hasFocus)
                ResetInput();
        }

        private void OnApplicationPause(bool isPaused)
        {
            if (isPaused)
                ResetInput();
        }

        private void OnDisable()
        {
            ResetInput();
        }

        public void SetMoveInput(Vector2 value)
        {
            Move = Vector2.ClampMagnitude(value, 1f);
        }

        public void SetLookInput(Vector2 value)
        {
            Look = Vector2.ClampMagnitude(value, 1f);
        }

        public void SetRunHeld(bool value)
        {
            RunHeld = value;
        }

        public void SetCrouchHeld(bool value)
        {
            CrouchHeld = value;
        }

        public void PressInteract()
        {
            InteractPressed = true;
        }

        public void PressFlashlight()
        {
            FlashlightPressed = true;
        }

        public bool ConsumeInteract()
        {
            bool pressed = InteractPressed;
            InteractPressed = false;
            return pressed;
        }

        public bool ConsumeFlashlight()
        {
            bool pressed = FlashlightPressed;
            FlashlightPressed = false;
            return pressed;
        }

        public void ResetInput()
        {
            Move = Vector2.zero;
            Look = Vector2.zero;
            RunHeld = false;
            CrouchHeld = false;
            InteractPressed = false;
            FlashlightPressed = false;
        }
    }
}
