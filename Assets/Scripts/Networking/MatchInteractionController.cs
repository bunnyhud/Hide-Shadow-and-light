using HideAndSeek.Player;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(PlayerMatchState))]
    public sealed class MatchInteractionController : NetworkBehaviour
    {
        [SerializeField] private PlayerController playerController;
        [SerializeField, Min(1f)] private float interactionRange = 2.5f;
        [SerializeField] private LayerMask interactionMask = ~0;

        private PlayerMatchState matchState;
        private uint currentHideSpotNetId;

        private void Awake()
        {
            matchState = GetComponent<PlayerMatchState>();
            if (playerController == null) playerController = GetComponent<PlayerController>();
        }

        private void OnEnable()
        {
            if (playerController != null)
                playerController.InteractRequested += HandleInteract;
        }

        private void OnDisable()
        {
            if (playerController != null)
                playerController.InteractRequested -= HandleInteract;
        }

        private void HandleInteract()
        {
            if (!isLocalPlayer || matchState == null) return;

            if (matchState.IsHidden)
            {
                if (currentHideSpotNetId != 0)
                    matchState.CmdLeaveHideSpot(currentHideSpotNetId);
                currentHideSpotNetId = 0;
                return;
            }

            Collider[] hits = Physics.OverlapSphere(
                transform.position + Vector3.up,
                interactionRange,
                interactionMask,
                QueryTriggerInteraction.Collide
            );

            float nearestDistance = float.MaxValue;
            HideableSpot nearestSpot = null;
            PlayerMatchState nearestHider = null;

            foreach (Collider hit in hits)
            {
                if (hit == null) continue;
                if (matchState.Role == PlayerMatchRole.Hider)
                {
                    HideableSpot spot = hit.GetComponentInParent<HideableSpot>();
                    if (spot != null && !spot.IsOccupied)
                    {
                        float distance = Vector3.Distance(transform.position, spot.transform.position);
                        if (distance < nearestDistance)
                        {
                            nearestDistance = distance;
                            nearestSpot = spot;
                        }
                    }
                }
                else if (matchState.Role == PlayerMatchRole.Seeker)
                {
                    PlayerMatchState candidate = hit.GetComponentInParent<PlayerMatchState>();
                    if (candidate != null && candidate != matchState &&
                        candidate.Role == PlayerMatchRole.Hider && !candidate.IsCaught)
                    {
                        float distance = Vector3.Distance(transform.position, candidate.transform.position);
                        if (distance < nearestDistance)
                        {
                            nearestDistance = distance;
                            nearestHider = candidate;
                        }
                    }
                }
            }

            if (matchState.Role == PlayerMatchRole.Seeker && nearestHider != null)
            {
                matchState.CmdTryCapture(nearestHider.netId);
            }
            else if (matchState.Role == PlayerMatchRole.Hider && nearestSpot != null)
            {
                currentHideSpotNetId = nearestSpot.netId;
                matchState.CmdTryHide(currentHideSpotNetId);
            }
        }
    }
}