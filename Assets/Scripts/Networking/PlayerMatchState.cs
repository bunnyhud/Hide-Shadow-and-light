using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    public sealed class PlayerMatchState : NetworkBehaviour
    {
        [SyncVar] private PlayerMatchRole role;
        [SyncVar] private bool isCaught;
        [SyncVar(hook = nameof(OnHiddenChanged))] private bool isHidden;
        [SyncVar] private bool isEscaped;
        [SyncVar] private bool isSeekerReleased = true;
        private uint occupiedSpotNetId;

        public PlayerMatchRole Role => role;
        public bool IsCaught => isCaught;
        public bool IsHidden => isHidden;
        public bool IsEscaped => isEscaped;
        public bool IsSeekerReleased => isSeekerReleased;

        [Server]
        public void SetRole(PlayerMatchRole value, bool seekerReleased = true)
        {
            ReleaseOccupiedSpot();
            role = value;
            isCaught = false;
            isHidden = false;
            isEscaped = false;
            isSeekerReleased = seekerReleased;
        }

        [Server]
        public void ReleaseSeeker()
        {
            if (role == PlayerMatchRole.Seeker) isSeekerReleased = true;
        }

        [Server]
        public void SetEscaped()
        {
            if (role != PlayerMatchRole.Hider || isCaught) return;
            ReleaseOccupiedSpot();
            isEscaped = true;
            isHidden = false;
        }

        [Server]
        public void SetCaught(bool value)
        {
            if (role != PlayerMatchRole.Hider || isEscaped) return;
            isCaught = value;
            if (value && isHidden)
            {
                ReleaseOccupiedSpot();
                isHidden = false;
            }
        }

        [Server]
        public void SetHidden(bool value)
        {
            if (role != PlayerMatchRole.Hider || isCaught || isEscaped) return;
            isHidden = value;
        }

        [Server]
        public void ServerOnHideableSpotDestroyed(uint spotNetId)
        {
            if (spotNetId == 0 || occupiedSpotNetId != spotNetId) return;
            occupiedSpotNetId = 0;
            isHidden = false;
        }

        [Command]
        public void CmdTryCapture(uint targetNetId)
        {
            MatchRoundCoordinator coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator == null || coordinator.State != NetworkRoundState.Playing ||
                role != PlayerMatchRole.Seeker || isCaught || !isSeekerReleased) return;
            if (!NetworkServer.spawned.TryGetValue(targetNetId, out NetworkIdentity target)) return;
            PlayerMatchState targetState = target.GetComponent<PlayerMatchState>();
            if (targetState == null || targetState.role != PlayerMatchRole.Hider ||
                targetState.isCaught || targetState.isEscaped ||
                Vector3.Distance(transform.position, target.transform.position) > 2.6f)
                return;

            targetState.SetCaught(true);
            coordinator.ServerCheckWinConditions();
        }

        [Command]
        public void CmdTryHide(uint spotNetId)
        {
            MatchRoundCoordinator coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator == null || coordinator.State != NetworkRoundState.Playing ||
                role != PlayerMatchRole.Hider || isCaught || isEscaped || isHidden) return;
            if (!NetworkServer.spawned.TryGetValue(spotNetId, out NetworkIdentity spotIdentity)) return;
            HideableSpot spot = spotIdentity.GetComponent<HideableSpot>();
            if (spot == null || Vector3.Distance(transform.position, spot.transform.position) > 2.4f)
                return;

            if (spot.ServerTryOccupy(netIdentity))
            {
                isHidden = true;
                occupiedSpotNetId = spotNetId;
            }
        }

        [Command]
        public void CmdLeaveHideSpot(uint spotNetId)
        {
            if (!isHidden || spotNetId == 0 || spotNetId != occupiedSpotNetId ||
                !NetworkServer.spawned.TryGetValue(spotNetId, out NetworkIdentity spotIdentity))
                return;

            HideableSpot spot = spotIdentity.GetComponent<HideableSpot>();
            if (spot != null) spot.ServerRelease(netIdentity);
            occupiedSpotNetId = 0;
            isHidden = false;
        }

        public override void OnStopServer()
        {
            ReleaseOccupiedSpot();
            base.OnStopServer();
        }

        [Server]
        private void ReleaseOccupiedSpot()
        {
            if (occupiedSpotNetId == 0) return;
            if (NetworkServer.spawned.TryGetValue(occupiedSpotNetId, out NetworkIdentity spotIdentity))
            {
                HideableSpot spot = spotIdentity.GetComponent<HideableSpot>();
                if (spot != null) spot.ServerRelease(netIdentity);
            }
            occupiedSpotNetId = 0;
        }

        private void OnHiddenChanged(bool oldValue, bool newValue)
        {
            if (isLocalPlayer) return;

            foreach (Renderer renderer in GetComponentsInChildren<Renderer>())
            {
                if (renderer != null)
                    renderer.enabled = !newValue;
            }
        }
    }
}