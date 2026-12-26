using System;
using System.Collections.Generic;
using HideAndSeek.ScriptableObjects.Configs;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Map
{
    /// <summary>
    /// Создаёт ландшафт по Perlin noise и размещает объекты в заранее расставленных якорях.
    /// Для сетевой игры вызывайте GenerateMapOnServer только на сервере.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class MapGenerator : MonoBehaviour
    {
        [SerializeField] private MapConfig mapConfig;
        [SerializeField] private Transform generatedObjectsRoot;
        [SerializeField] private bool generateOnStart;
        [SerializeField] private bool createTerrain = true;

        private Terrain generatedTerrain;
        private readonly List<GameObject> spawnedObjects = new List<GameObject>();

        public Terrain GeneratedTerrain => generatedTerrain;

        public void SetMapConfig(MapConfig config)
        {
            if (config == null) return;
            mapConfig = config;
        }
        public int CurrentSeed { get; private set; }

        private void Start()
        {
            if (generateOnStart)
            {
                GenerateMap();
            }
        }

        /// <summary>
        /// Генерирует карту локально. Подходит для редакторного и одиночного режима.
        /// </summary>
        public void GenerateMap()
        {
            if (mapConfig == null)
            {
                Debug.LogError("MapConfig не назначен в MapGenerator.", this);
                return;
            }

            ClearGeneratedContent();
            CurrentSeed = mapConfig.Seed;

            if (createTerrain)
            {
                GenerateTerrain();
                AlignAnchorsToTerrain();
            }

            SpawnAnchorObjects();
        }

        /// <summary>
        /// Сетевая точка входа: генерация разрешена только активному серверу Mirror.
        /// Клиентам необходимо получать готовую сцену/результат через сетевую загрузку карты.
        /// </summary>
        public void GenerateMapOnServer()
        {
            if (!NetworkServer.active)
            {
                Debug.LogWarning("Генерация сетевой карты разрешена только на сервере Mirror.", this);
                return;
            }

            GenerateMap();
        }

        /// <summary>
        /// Перегенерирует карту с новым seed. Передавайте один и тот же seed всем участникам
        /// только после того, как будет добавлена отдельная синхронизация выбора карты.
        /// </summary>
        public void GenerateWithSeed(int seed)
        {
            if (mapConfig == null)
            {
                Debug.LogError("MapConfig не назначен в MapGenerator.", this);
                return;
            }

            ClearGeneratedContent();
            CurrentSeed = seed;

            if (createTerrain)
            {
                GenerateTerrain(seed);
                AlignAnchorsToTerrain();
            }

            SpawnAnchorObjects(seed);
        }

        private void AlignAnchorsToTerrain()
        {
            if (generatedTerrain == null) return;
            MapAnchor[] anchors = FindObjectsOfType<MapAnchor>(true);
            foreach (MapAnchor anchor in anchors)
            {
                if (anchor == null) continue;
                Vector3 position = anchor.transform.position;
                position.y = generatedTerrain.SampleHeight(position) +
                             generatedTerrain.transform.position.y + 0.15f;
                anchor.transform.position = position;
            }
        }

        private void GenerateTerrain()
        {
            GenerateTerrain(mapConfig.Seed);
        }

        private void GenerateTerrain(int seed)
        {
            int resolution = mapConfig.HeightmapResolution;
            TerrainData terrainData = new TerrainData
            {
                heightmapResolution = resolution,
                size = mapConfig.TerrainSize
            };

            terrainData.SetHeights(0, 0, BuildHeightMap(resolution, seed));
            GameObject terrainObject = Terrain.CreateTerrainGameObject(terrainData);
            terrainObject.name = $"Terrain_{mapConfig.MapDisplayName}_{seed}";
            generatedTerrain = terrainObject.GetComponent<Terrain>();
            generatedTerrain.heightmapPixelError = 8f;
            generatedTerrain.drawInstanced = true;

            if (generatedObjectsRoot != null)
            {
                terrainObject.transform.SetParent(generatedObjectsRoot, true);
            }
        }

        private float[,] BuildHeightMap(int resolution, int seed)
        {
            float[,] heights = new float[resolution, resolution];
            System.Random random = new System.Random(seed);
            float offsetX = random.Next(-100000, 100000);
            float offsetZ = random.Next(-100000, 100000);

            for (int z = 0; z < resolution; z++)
            {
                for (int x = 0; x < resolution; x++)
                {
                    float normalizedX = (float)x / (resolution - 1);
                    float normalizedZ = (float)z / (resolution - 1);
                    float amplitude = 1f;
                    float frequency = 1f;
                    float noiseHeight = 0f;
                    float amplitudeSum = 0f;

                    for (int octave = 0; octave < mapConfig.OctaveCount; octave++)
                    {
                        float sampleX = (normalizedX * mapConfig.TerrainSize.x + offsetX) / mapConfig.NoiseScale * frequency;
                        float sampleZ = (normalizedZ * mapConfig.TerrainSize.z + offsetZ) / mapConfig.NoiseScale * frequency;
                        float perlinValue = Mathf.PerlinNoise(sampleX, sampleZ);

                        noiseHeight += perlinValue * amplitude;
                        amplitudeSum += amplitude;
                        amplitude *= mapConfig.Persistence;
                        frequency *= mapConfig.Lacunarity;
                    }

                    float normalizedHeight = amplitudeSum > 0f ? noiseHeight / amplitudeSum : 0f;
                    heights[z, x] = Mathf.Clamp01(mapConfig.BaseHeight + normalizedHeight * (1f - mapConfig.BaseHeight));
                }
            }

            return heights;
        }

        private void SpawnAnchorObjects()
        {
            SpawnAnchorObjects(mapConfig.Seed);
        }

        private void SpawnAnchorObjects(int seed)
        {
            System.Random random = new System.Random(seed);
            MapAnchor[] anchors = FindObjectsOfType<MapAnchor>(true);
            Array.Sort(anchors, CompareAnchors);

            MapAnchorSpawnRule[] rules = mapConfig.SpawnRules;
            foreach (MapAnchor anchor in anchors)
            {
                if (anchor == null) continue;

                MapAnchorSpawnRule rule = FindRule(rules, anchor.AnchorType);
                if (rule == null || rule.Prefabs == null || rule.Prefabs.Length == 0) continue;
                if (random.NextDouble() > rule.SpawnChance) continue;

                GameObject prefab = SelectPrefab(rule.Prefabs, random);
                if (prefab == null) continue;

                float yaw = anchor.RandomizeYaw ? (float)random.NextDouble() * 360f : anchor.transform.eulerAngles.y;
                Quaternion rotation = Quaternion.Euler(0f, yaw, 0f);
                GameObject instance = Instantiate(prefab, anchor.transform.position, rotation, generatedObjectsRoot);
                instance.name = $"{prefab.name}_{anchor.name}";
                spawnedObjects.Add(instance);
            }
        }

        private static int CompareAnchors(MapAnchor left, MapAnchor right)
        {
            return string.CompareOrdinal(left.name, right.name);
        }

        private static MapAnchorSpawnRule FindRule(MapAnchorSpawnRule[] rules, MapAnchorType type)
        {
            if (rules == null) return null;

            foreach (MapAnchorSpawnRule rule in rules)
            {
                if (rule != null && rule.AnchorType == type) return rule;
            }

            return null;
        }

        private static GameObject SelectPrefab(GameObject[] prefabs, System.Random random)
        {
            List<GameObject> validPrefabs = new List<GameObject>();
            foreach (GameObject prefab in prefabs)
            {
                if (prefab != null) validPrefabs.Add(prefab);
            }

            if (validPrefabs.Count == 0) return null;
            return validPrefabs[random.Next(validPrefabs.Count)];
        }

        private void ClearGeneratedContent()
        {
            if (generatedTerrain != null)
            {
                TerrainData terrainData = generatedTerrain.terrainData;
                Destroy(generatedTerrain.gameObject);
                if (terrainData != null) Destroy(terrainData);
                generatedTerrain = null;
            }

            foreach (GameObject spawnedObject in spawnedObjects)
            {
                if (spawnedObject != null) Destroy(spawnedObject);
            }
            spawnedObjects.Clear();
        }
    }
}
