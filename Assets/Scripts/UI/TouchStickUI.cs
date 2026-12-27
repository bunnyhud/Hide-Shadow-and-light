using HideAndSeek.Player;
using UnityEngine;
using UnityEngine.EventSystems;

namespace HideAndSeek.UI
{
    /// <summary>
    /// Виртуальный стик для сенсорного перемещения или обзора.
    /// </summary>
    public sealed class TouchStickUI : MonoBehaviour, IPointerDownHandler, IPointerUpHandler, IDragHandler
    {
        [SerializeField] private TouchInputReader inputReader;
        [SerializeField] private RectTransform background;
        [SerializeField] private RectTransform handle;
        [SerializeField] private bool controlsLook;
        [SerializeField, Range(0.1f, 1f)] private float handleRange = 0.65f;

        private int activePointerId = int.MinValue;

        public void Bind(TouchInputReader reader)
        {
            if (inputReader != null && reader != inputReader)
            {
                if (controlsLook) inputReader.SetLookInput(Vector2.zero);
                else inputReader.SetMoveInput(Vector2.zero);
            }

            inputReader = reader;
            if (inputReader == null) ResetStick();
        }

        public void OnPointerDown(PointerEventData eventData)
        {
            if (activePointerId != int.MinValue) return;
            activePointerId = eventData.pointerId;
            OnDrag(eventData);
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (activePointerId != eventData.pointerId || background == null || handle == null)
                return;

            if (!RectTransformUtility.ScreenPointToLocalPointInRectangle(
                background, eventData.position, eventData.pressEventCamera, out Vector2 localPoint))
                return;

            Vector2 halfSize = background.rect.size * 0.5f;
            Vector2 normalized = new Vector2(
                halfSize.x > 0f ? localPoint.x / halfSize.x : 0f,
                halfSize.y > 0f ? localPoint.y / halfSize.y : 0f
            );
            normalized = Vector2.ClampMagnitude(normalized, 1f);
            handle.anchoredPosition = normalized * halfSize * handleRange;

            if (inputReader == null) return;
            if (controlsLook) inputReader.SetLookInput(normalized);
            else inputReader.SetMoveInput(normalized);
        }

        public void OnPointerUp(PointerEventData eventData)
        {
            if (activePointerId != eventData.pointerId) return;
            activePointerId = int.MinValue;
            if (handle != null) handle.anchoredPosition = Vector2.zero;
            if (inputReader == null) return;
            if (controlsLook) inputReader.SetLookInput(Vector2.zero);
            else inputReader.SetMoveInput(Vector2.zero);
        }

        private void ResetStick()
        {
            activePointerId = int.MinValue;
            if (handle != null) handle.anchoredPosition = Vector2.zero;
            if (inputReader == null) return;
            if (controlsLook) inputReader.SetLookInput(Vector2.zero);
            else inputReader.SetMoveInput(Vector2.zero);
        }

        private void OnApplicationFocus(bool hasFocus)
        {
            if (!hasFocus)
                ResetStick();
        }

        private void OnApplicationPause(bool isPaused)
        {
            if (isPaused)
                ResetStick();
        }

        private void OnDisable()
        {
            ResetStick();
        }
    }
}