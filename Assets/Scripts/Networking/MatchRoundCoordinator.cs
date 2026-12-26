using System;
using System.Collections.Generic;
using HideAndSeek.Core;
using HideAndSeek.Map;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    public enum NetworkRoundState
    {
        Waiting = 0,
        Countdown = 1,
        Playing = 2,
        Finished = 3
    }

    [DisallowMultipleComponent]
    public sealed class MatchRoundCoordinator : NetworkBehaviour
    {
        [SerializeField, Min(2)] private int minimumPlayers = 2;
        [SerializeField, Min(30f)] private float roundDuration = 300f;
        [SerializeField, Min(0f)] private float countdownDuration = 8f;
        [SerializeField, Min(1f)] private float seekerReleaseDelay = 12f;
        [SerializeField, Min(1f)] private float exitInteractionRadius = 3.5f;

        [SyncVar(hook = nameof(OnStateChanged))] private NetworkRoundState state;
        [SyncVar(hook = nameof(OnTimerChanged))] private float timeRemaining;
        [SyncVar] private RoundResult result;

        private RoundExit[] cachedRoundExits = Array.Empty<RoundExit>();

        public NetworkRoundState State => state;
        public float TimeRemaining => timeRemaining;
        public RoundResult Result => result;
        public event Action<NetworkRoundState> StateChanged;
        public event Action<float> TimerChanged;
        public event Action<RoundResult> RoundFinished;

        [Server]
        public bool ServerBeginCountdown()
        {
            if (state != NetworkRoundState.Waiting) return false;
            List<NetworkIdentity> players = GetPlayers();
            if (players.Count < minimumPlayers) return false;

            foreach (NetworkIdentity identity in players)
            {
                LobbyPlayerInfo lobby = identity.GetComponent<LobbyPlayerInfo>();
                if (lobby == null || !lobby.IsReady) return false;
            }

            state = NetworkRoundState.Countdown;
            timeRemaining = countdownDuration;
            return true;
        }

        [ServerCallback]
        private void Update()
        {
            if (state == NetworkRoundState.Countdown)
            {
                List<NetworkIdentity> players = GetPlayers();
                if (players.Count < minimumPlayers || !AreAllPlayersReady(players))
                {
                    state = NetworkRoundState.Waiting;
                    timeRemaining = 0f;
                    return;
                }

                timeRemaining = Mathf.Max(0f, timeRemaining - Time.deltaTime);
                if (timeRemaining <= 0f) ServerStartRound();
                return;
            }

            if (state != NetworkRoundState.Playing) return;
            CheckHiderEscapes();
            if (state != NetworkRoundState.Playing) return;
            timeRemaining = Mathf.Max(0f, timeRemaining - Time.deltaTime);
            if (timeRemaining <= 0f) ServerFinishRound(RoundResult.HidersWon);
        }

        [Server]
        private void ServerStartRound()
        {
            List<NetworkIdentity> players = GetPlayers();
            if (players.Count < minimumPlayers)
            {
                state = NetworkRoundState.Waiting;
                timeRemaining = 0f;
                return;
            }

            foreach (NetworkIdentity identity in players)
            {
                if (identity == null || identity.GetComponent<PlayerMatchState>() == null)
                {
                    Debug.LogError(
                        "Раунд не запущен: у одного из игроков отсутствует PlayerMatchState.",
                        this);
                    state = NetworkRoundState.Waiting;
                    timeRemaining = 0f;
                    return;
                }
            }

            NetworkMapController mapController = FindObjectOfType<NetworkMapController>();
            if (mapController != null) mapController.ServerChooseRandomMap();

            cachedRoundExits = FindObjectsOfType<RoundExit>();
            Shuffle(players);
            int seekerCount = players.Count >= 7 ? 2 : 1;
            int seekerSpawnIndex = 0;
            int hiderSpawnIndex = 0;

            for (int index = 0; index < players.Count; index++)
            {
                bool isSeeker = index < seekerCount;
                PlayerMatchState matchState = players[index].GetComponent<PlayerMatchState>();
                if (matchState == null) continue;

                matchState.SetRole(isSeeker ? PlayerMatchRole.Seeker : PlayerMatchRole.Hider,
                    !isSeeker);
                int spawnIndex = isSeeker ? seekerSpawnIndex++ : hiderSpawnIndex++;
                MoveToRoleSpawn(players[index].transform, isSeeker, spawnIndex);
            }

            state = NetworkRoundState.Playing;
            timeRemaining = roundDuration;
            Invoke(nameof(ServerReleaseSeekers), seekerReleaseDelay);
        }

        [Server]
        private void ServerReleaseSeekers()
        {
            if (state != NetworkRoundState.Playing) return;
            foreach (NetworkIdentity identity in NetworkServer.spawned.Values)
            {
                PlayerMatchState player = identity.GetComponent<PlayerMatchState>();
                if (player != null) player.ReleaseSeeker();
            }
            RpcSeekersReleased();
        }

        [ClientRpc]
        private void RpcSeekersReleased()
        {
            Debug.Log("Искатели вышли на поиски.");
        }

        [Server]
        private void CheckHiderEscapes()
        {
            if (cachedRoundExits == null || cachedRoundExits.Length == 0) return;

            foreach (NetworkIdentity identity in NetworkServer.spawned.Values)
            {
                PlayerMatchState player = identity.GetComponent<PlayerMatchState>();
                if (player == null || player.Role != PlayerMatchRole.Hider ||
                    player.IsCaught || player.IsEscaped) continue;

                foreach (RoundExit exit in cachedRoundExits)
                {
                    if (exit == null) continue;
                    if (Vector3.Distance(player.transform.position, exit.transform.position) >
                        exitInteractionRadius) continue;

                    ServerHiderEscaped(identity);
                    if (state != NetworkRoundState.Playing) return;
                    break;
                }
            }
        }

        [Server]
        public void ServerCheckWinConditions()
        {
            if (state != NetworkRoundState.Playing) return;
            int hidersRemaining = 0;
            int escapedHiders = 0;
            foreach (NetworkIdentity identity in NetworkServer.spawned.Values)
            {
                PlayerMatchState player = identity.GetComponent<PlayerMatchState>();
                if (player == null || player.Role != PlayerMatchRole.Hider) continue;
                if (player.IsEscaped) escapedHiders++;
                else if (!player.IsCaught) hidersRemaining++;
            }

            if (hidersRemaining == 0)
                ServerFinishRound(escapedHiders > 0 ? RoundResult.HidersWon : RoundResult.SeekersWon);
        }

        [Server]
        public void ServerHiderEscaped(NetworkIdentity hider)
        {
            if (state != NetworkRoundState.Playing || hider == null) return;
            PlayerMatchState player = hider.GetComponent<PlayerMatchState>();
            if (player == null || player.Role != PlayerMatchRole.Hider || player.IsCaught) return;
            player.SetEscaped();
            ServerCheckWinConditions();
        }

        [Server]
        private void ServerFinishRound(RoundResult roundResult)
        {
            if (state != NetworkRoundState.Playing) return;
            result = roundResult;
            cachedRoundExits = Array.Empty<RoundExit>();
            state = NetworkRoundState.Finished;
            CancelInvoke(nameof(ServerReleaseSeekers));
            RpcRoundFinished(roundResult);
        }

        [ClientRpc]
        private void RpcRoundFinished(RoundResult roundResult)
        {
            RoundFinished?.Invoke(roundResult);
        }

        [Server]
        public void ServerResetRound()
        {
            CancelInvoke(nameof(ServerReleaseSeekers));
            foreach (NetworkIdentity identity in NetworkServer.spawned.Values)
            {
                PlayerMatchState player = identity.GetComponent<PlayerMatchState>();
                if (player != null) player.SetRole(PlayerMatchRole.None);
                LobbyPlayerInfo lobby = identity.GetComponent<LobbyPlayerInfo>();
                if (lobby != null) lobby.ServerSetReady(false);
            }
            result = RoundResult.None;
            cachedRoundExits = Array.Empty<RoundExit>();
            timeRemaining = 0f;
            state = NetworkRoundState.Waiting;
        }

        [Server]
        public void ServerAbortRound()
        {
            CancelInvoke(nameof(ServerReleaseSeekers));
            foreach (NetworkIdentity identity in NetworkServer.spawned.Values)
            {
                PlayerMatchState player = identity.GetComponent<PlayerMatchState>();
                if (player != null) player.SetRole(PlayerMatchRole.None);
                LobbyPlayerInfo lobby = identity.GetComponent<LobbyPlayerInfo>();
                if (lobby != null) lobby.ServerSetReady(false);
            }
            result = RoundResult.None;
            cachedRoundExits = Array.Empty<RoundExit>();
            timeRemaining = 0f;
            state = NetworkRoundState.Waiting;
        }

        private static bool AreAllPlayersReady(List<NetworkIdentity> players)
        {
            foreach (NetworkIdentity identity in players)
            {
                LobbyPlayerInfo lobby = identity.GetComponent<LobbyPlayerInfo>();
                if (lobby == null || !lobby.IsReady) return false;
            }
            return true;
        }

        private List<NetworkIdentity> GetPlayers()
        {
            List<NetworkIdentity> players = new List<NetworkIdentity>();
            foreach (NetworkConnectionToClient connection in NetworkServer.connections.Values)
            {
                if (connection != null && connection.identity != null)
                    players.Add(connection.identity);
            }
            return players;
        }

        private void MoveToRoleSpawn(Transform player, bool seeker, int spawnIndex)
        {
            MapAnchorType desired = seeker ? MapAnchorType.SeekerStart : MapAnchorType.PlayerStart;
            MapAnchor[] anchors = FindObjectsOfType<MapAnchor>();
            Array.Sort(anchors, (left, right) => string.CompareOrdinal(left.name, right.name));

            List<MapAnchor> spawnAnchors = new List<MapAnchor>();
            foreach (MapAnchor anchor in anchors)
            {
                if (anchor != null && anchor.AnchorType == desired)
                    spawnAnchors.Add(anchor);
            }

            if (spawnAnchors.Count == 0) return;

            MapAnchor selectedAnchor = spawnAnchors[spawnIndex % spawnAnchors.Count];
            CharacterController controller = player.GetComponent<CharacterController>();
            Vector3 spawnPosition = selectedAnchor.transform.position;
            MapGenerator mapGenerator = FindObjectOfType<MapGenerator>();
            Terrain terrain = mapGenerator != null ? mapGenerator.GeneratedTerrain : Terrain.activeTerrain;
            if (terrain != null)
                spawnPosition.y = terrain.SampleHeight(spawnPosition) + terrain.transform.position.y + 0.05f;

            if (controller != null) controller.enabled = false;
            player.SetPositionAndRotation(spawnPosition, selectedAnchor.transform.rotation);
            if (controller != null) controller.enabled = true;
        }

        private static void Shuffle(List<NetworkIdentity> players)
        {
            System.Random random = new System.Random();
            for (int index = players.Count - 1; index > 0; index--)
            {
                int swapIndex = random.Next(index + 1);
                (players[index], players[swapIndex]) = (players[swapIndex], players[index]);
            }
        }

        private void OnStateChanged(NetworkRoundState oldValue, NetworkRoundState newValue)
        {
            StateChanged?.Invoke(newValue);
        }

        private void OnTimerChanged(float oldValue, float newValue)
        {
            TimerChanged?.Invoke(newValue);
        }
    }
}