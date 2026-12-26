using System;
using UnityEngine;
using HideAndSeek.Map;

namespace HideAndSeek.ScriptableObjects.Configs
{
    /// <summary>
    /// Настройки одной карты: размеры ландшафта, шум и наборы объектов для якорей.
    /// </summary>
    [CreateAssetMenu(fileName = "MapConfig", menuName = "Hide And Seek/Map Config")]
    public sealed class MapConfig : UnityEngine.ScriptableObject
    {
        [Header("Описание карты")]
        [SerializeField] private string mapDisplayName = "Лес";
        [SerializeField, Min(1)] private int mapId;

        [Header("Ландшафт")]
        [SerializeField] private Vector3 terrainSize = new Vector3(500f, 45f, 500f);
        [SerializeField, Range(33, 513)] private int heightmapResolution = 257;
        [SerializeField, Min(0.001f)] private float noiseScale = 85f;
        [SerializeField, Range(1, 8)] private int octaveCount = 4;
        [SerializeField, Range(0.1f, 0.9f)] private float persistence = 0.48f;
        [SerializeField, Min(1f)] private float lacunarity = 2f;
        [SerializeField, Range(0f, 1f)] private float baseHeight = 0.12f;
        [SerializeField] private int seed = 12345;

        [Header("Объекты по якорям")]
        [SerializeField] private MapAnchorSpawnRule[] spawnRules = Array.Empty<MapAnchorSpawnRule>();

        public string MapDisplayName => mapDisplayName;
        public int MapId => mapId;
        public Vector3 TerrainSize => terrainSize;
        public int HeightmapResolution => Mathf.ClosestPowerOfTwo(heightmapResolution - 1) + 1;
        public float NoiseScale => noiseScale;
        public int OctaveCount => octaveCount;
        public float Persistence => persistence;
        public float Lacunarity => lacunarity;
        public float BaseHeight => baseHeight;
        public int Seed => seed;
        public MapAnchorSpawnRule[] SpawnRules => spawnRules;
    }

    [Serializable]
    public sealed class MapAnchorSpawnRule
    {
        [SerializeField] private MapAnchorType anchorType;
        [SerializeField] private GameObject[] prefabs = Array.Empty<GameObject>();
        [SerializeField, Range(0f, 1f)] private float spawnChance = 1f;

        public MapAnchorType AnchorType => anchorType;
        public GameObject[] Prefabs => prefabs;
        public float SpawnChance => spawnChance;
    }
}
