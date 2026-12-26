using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(Collider))]
    public sealed class RoundExit : NetworkBehaviour
    {
        private void Reset()
        {
            GetComponent<Collider>().isTrigger = true;
        }

        [ServerCallback]
        private void OnTriggerEnter(Collider other)
        {
            PlayerMatchState player = other.GetComponentInParent<PlayerMatchState>();
            if (player == null || player.Role != PlayerMatchRole.Hider || player.IsCaught)
                return;

            MatchRoundCoordinator coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator != null)
                coordinator.ServerHiderEscaped(player.netIdentity);
        }
    }
}