using HideAndSeek.Audio;
using HideAndSeek.Map;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    [DisallowMultipleComponent]
    [RequireComponent(typeof(NetworkIdentity))]
    public sealed class NetworkMapController : NetworkBehaviour
    {
        [SerializeField] private MapCatalog catalog;
        [SerializeField] private MapGenerator mapGenerator;

        [SyncVar(hook = nameof(OnMapIndexChanged))] private int selectedMapIndex;
        [SyncVar(hook = nameof(OnSeedChanged))] private int selectedSeed;
        private bool mapSyncPending;

        public int SelectedMapIndex => selectedMapIndex;
        public int SelectedSeed => selectedSeed;

        [Server]
        public void ServerChooseMap(int index, int seed)
        {
            if (catalog == null || catalog.GetMap(index) == null) return;
            selectedMapIndex = index;
            selectedSeed = seed;
            ApplyMap();
        }

        [Server]
        public void ServerChooseRandomMap()
        {
            if (catalog == null || catalog.Maps == null || catalog.Maps.Length == 0) return;
            int index = Random.Range(0, catalog.Maps.Length);
            int seed = Random.Range(1, int.MaxValue);
            ServerChooseMap(index, seed);
        }

        private void OnMapIndexChanged(int oldValue, int newValue)
        {
            if (!isServer) mapSyncPending = true;
        }

        private void OnSeedChanged(int oldValue, int newValue)
        {
            if (!isServer) mapSyncPending = true;
        }

        private void LateUpdate()
        {
            if (!mapSyncPending) return;
            mapSyncPending = false;
            ApplyMap();
        }

        private void ApplyMap()
        {
            if (catalog == null || mapGenerator == null) return;
            var map = catalog.GetMap(selectedMapIndex);
            if (map == null) return;
            mapGenerator.SetMapConfig(map);
            mapGenerator.GenerateWithSeed(selectedSeed);
            ProceduralAmbience ambience = FindObjectOfType<ProceduralAmbience>();
            if (ambience != null) ambience.SetBiome(map.MapId);
        }
    }
}