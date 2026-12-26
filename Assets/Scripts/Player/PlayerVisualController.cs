using Mirror;
using UnityEngine;

namespace HideAndSeek.Player
{
    [DisallowMultipleComponent]
    public sealed class PlayerVisualController : NetworkBehaviour
    {
        [SerializeField] private Renderer[] bodyRenderers;

        private void Awake()
        {
            if (bodyRenderers == null || bodyRenderers.Length == 0)
                bodyRenderers = GetComponentsInChildren<Renderer>(true);
        }

        public override void OnStartLocalPlayer()
        {
            base.OnStartLocalPlayer();
            SetBodyVisible(false);
        }

        public override void OnStopLocalPlayer()
        {
            SetBodyVisible(true);
            base.OnStopLocalPlayer();
        }

        private void SetBodyVisible(bool visible)
        {
            if (bodyRenderers == null) return;
            foreach (Renderer bodyRenderer in bodyRenderers)
            {
                if (bodyRenderer != null)
                    bodyRenderer.enabled = visible;
            }
        }
    }
}