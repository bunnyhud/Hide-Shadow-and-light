using Mirror;
using UnityEngine;

namespace HideAndSeek.Player
{
    /// <summary>
    /// Включает камеру и AudioListener только у локального игрока.
    /// </summary>
    public sealed class LocalPlayerCamera : NetworkBehaviour
    {
        [SerializeField] private Camera playerCamera;
        [SerializeField] private AudioListener audioListener;

        public override void OnStartLocalPlayer()
        {
            base.OnStartLocalPlayer();
            SetLocalView(true);
        }

        public override void OnStopLocalPlayer()
        {
            SetLocalView(false);
            base.OnStopLocalPlayer();
        }

        private void Awake()
        {
            SetLocalView(false);
        }

        private void SetLocalView(bool isEnabled)
        {
            if (playerCamera != null)
            {
                playerCamera.enabled = isEnabled;
            }

            if (audioListener != null)
            {
                audioListener.enabled = isEnabled;
            }
        }
    }
}
