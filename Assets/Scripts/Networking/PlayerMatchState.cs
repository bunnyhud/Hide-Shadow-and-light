using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    public sealed class PlayerMatchState : NetworkBehaviour
    {
        [SyncVar] private PlayerMatchRole role;
        [SyncVar] private bool isCaught;
        [SyncVar] private bool isHidden;

        public PlayerMatchRole Role => role;
        public bool IsCaught => isCaught;
        public bool IsHidden => isHidden;

        [Server]
        public void SetRole(PlayerMatchRole value)
        {
            role = value;
            isCaught = false;
            isHidden = false;
        }

        [Server]
        public void SetCaught(bool value)
        {
            isCaught = value;
            if (value && isHidden)
            {
                isHidden = false;
                RpcSetHiddenVisual(false);
            }
        }

        [Server]
        public void SetHidden(bool value)
        {
            if (role != PlayerMatchRole.Hider || isCaught) return;
            isHidden = value;
        }

        [Command]
        public void CmdTryCapture(uint targetNetId)
        {
            if (role != PlayerMatchRole.Seeker || isCaught) return;
            if (!NetworkServer.spawned.TryGetValue(targetNetId, out NetworkIdentity target)) return;
            PlayerMatchState targetState = target.GetComponent<PlayerMatchState>();
            if (targetState == null || targetState.role != PlayerMatchRole.Hider ||
                targetState.isCaught || Vector3.Distance(transform.position, target.transform.position) > 2.6f)
                return;

            targetState.SetCaught(true);
            MatchRoundCoordinator coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator != null) coordinator.ServerCheckWinConditions();
        }

        [Command]
        public void CmdTryHide(uint spotNetId)
        {
            if (role != PlayerMatchRole.Hider || isCaught || isHidden) return;
            if (!NetworkServer.spawned.TryGetValue(spotNetId, out NetworkIdentity spotIdentity)) return;
            HideableSpot spot = spotIdentity.GetComponent<HideableSpot>();
            if (spot == null || Vector3.Distance(transform.position, spot.transform.position) > 2.4f)
                return;

            if (spot.ServerTryOccupy(netIdentity))
            {
                isHidden = true;
                RpcSetHiddenVisual(true);
            }
        }

        [Command]
        public void CmdLeaveHideSpot(uint spotNetId)
        {
            if (!isHidden || !NetworkServer.spawned.TryGetValue(spotNetId, out NetworkIdentity spotIdentity))
                return;

            HideableSpot spot = spotIdentity.GetComponent<HideableSpot>();
            if (spot != null) spot.ServerRelease(netIdentity);
            isHidden = false;
            RpcSetHiddenVisual(false);
        }

        [ClientRpc]
        private void RpcSetHiddenVisual(bool hidden)
        {
            foreach (Renderer renderer in GetComponentsInChildren<Renderer>())
                renderer.enabled = !hidden || isLocalPlayer;
        }
    }
}