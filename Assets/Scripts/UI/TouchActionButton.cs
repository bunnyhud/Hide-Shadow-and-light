using HideAndSeek.Player;
using UnityEngine;
using UnityEngine.EventSystems;

namespace HideAndSeek.UI
{
    /// <summary>
    /// Передаёт нажатия сенсорных кнопок в локальный TouchInputReader.
    /// </summary>
    public sealed class TouchActionButton : MonoBehaviour, IPointerDownHandler, IPointerUpHandler, IPointerClickHandler
    {
        public enum ActionType
        {
            Run,
            Crouch,
            Interact,
            Flashlight
        }

        [SerializeField] private TouchInputReader inputReader;
        [SerializeField] private ActionType actionType;

        public void Bind(TouchInputReader reader)
        {
            if (inputReader != null && reader != inputReader)
            {
                if (actionType == ActionType.Run) inputReader.SetRunHeld(false);
                if (actionType == ActionType.Crouch) inputReader.SetCrouchHeld(false);
            }

            inputReader = reader;
        }

        public void OnPointerDown(PointerEventData eventData)
        {
            if (inputReader == null) return;
            if (actionType == ActionType.Run) inputReader.SetRunHeld(true);
            if (actionType == ActionType.Crouch) inputReader.SetCrouchHeld(true);
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            if (inputReader == null) return;
            if (actionType == ActionType.Run) inputReader.SetRunHeld(false);
            if (actionType == ActionType.Crouch) inputReader.SetCrouchHeld(false);
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            if (inputReader == null) return;
            if (actionType == ActionType.Interact) inputReader.PressInteract();
            if (actionType == ActionType.Flashlight) inputReader.PressFlashlight();
        }

        private void OnDisable()
        {
            if (inputReader == null) return;
            if (actionType == ActionType.Run) inputReader.SetRunHeld(false);
            if (actionType == ActionType.Crouch) inputReader.SetCrouchHeld(false);
        }
    }
}