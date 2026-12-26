using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(NetworkIdentity))]
    public sealed class HideableSpot : NetworkBehaviour
    {
        [SyncVar] private uint occupantNetId;

        public bool IsOccupied => occupantNetId != 0;

        [Server]
        public bool ServerTryOccupy(NetworkIdentity player)
        {
            if (player == null || occupantNetId != 0) return false;
            occupantNetId = player.netId;
            return true;
        }

        [Server]
        public void ServerRelease(NetworkIdentity player)
        {
            if (player != null && occupantNetId == player.netId)
                occupantNetId = 0;
        }

        public override void OnStopServer()
        {
            if (occupantNetId != 0 &&
                NetworkServer.spawned.TryGetValue(occupantNetId, out NetworkIdentity occupant))
            {
                PlayerMatchState state = occupant.GetComponent<PlayerMatchState>();
                if (state != null) state.ServerOnHideableSpotDestroyed(netId);
            }
            occupantNetId = 0;
            base.OnStopServer();
        }
    }
}