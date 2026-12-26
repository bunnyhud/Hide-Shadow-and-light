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
        [SerializeField, Range(0, 180)] private int decorationCount = 90;

        private Terrain generatedTerrain;
        private readonly List<GameObject> spawnedObjects = new List<GameObject>();
        private readonly List<UnityEngine.Object> runtimeAssets = new List<UnityEngine.Object>();
        private GameObject decorationRoot;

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
                ApplyBiomeSurface();
                AlignAnchorsToTerrain();
            }

            SpawnAnchorObjects();
            GenerateBiomeDecorations(CurrentSeed);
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
                ApplyBiomeSurface();
                AlignAnchorsToTerrain();
            }

            SpawnAnchorObjects(seed);
            GenerateBiomeDecorations(seed);
        }

        private void ApplyBiomeSurface()
        {
            if (generatedTerrain == null || mapConfig == null) return;

            Color baseColor = GetBiomeColor(mapConfig.MapId);
            Texture2D texture = new Texture2D(32, 32, TextureFormat.RGBA32, false)
            {
                name = $"BiomeTexture_{mapConfig.MapId}",
                wrapMode = TextureWrapMode.Repeat
            };

            Color[] pixels = new Color[32 * 32];
            System.Random random = new System.Random(mapConfig.MapId * 7919 + CurrentSeed);
            for (int index = 0; index < pixels.Length; index++)
            {
                float variation = 0.88f + (float)random.NextDouble() * 0.24f;
                pixels[index] = baseColor * variation;
            }
            texture.SetPixels(pixels);
            texture.Apply();
            runtimeAssets.Add(texture);

            TerrainLayer layer = new TerrainLayer
            {
                diffuseTexture = texture,
                tileSize = new Vector2(24f, 24f)
            };
            runtimeAssets.Add(layer);
            generatedTerrain.terrainData.terrainLayers = new[] { layer };
        }

        private static Color GetBiomeColor(int mapId)
        {
            switch (mapId)
            {
                case 2: return new Color(0.34f, 0.36f, 0.35f);
                case 3: return new Color(0.43f, 0.39f, 0.27f);
                case 4: return new Color(0.28f, 0.31f, 0.20f);
                case 5: return new Color(0.22f, 0.29f, 0.20f);
                default: return new Color(0.19f, 0.29f, 0.17f);
            }
        }

        private void GenerateBiomeDecorations(int seed)
        {
            if (generatedTerrain == null || decorationCount <= 0) return;

            if (decorationRoot != null) Destroy(decorationRoot);
            decorationRoot = new GameObject($"BiomeDecorations_{mapConfig.MapId}");
            if (generatedObjectsRoot != null)
                decorationRoot.transform.SetParent(generatedObjectsRoot, true);

            Material trunkMaterial = CreateRuntimeMaterial(new Color(0.22f, 0.15f, 0.10f));
            Material foliageMaterial = CreateRuntimeMaterial(GetFoliageColor(mapConfig.MapId));
            Material structureMaterial = CreateRuntimeMaterial(GetStructureColor(mapConfig.MapId));

            System.Random random = new System.Random(seed ^ 0x5f3759df);
            MapAnchor[] anchors = FindObjectsOfType<MapAnchor>(true);
            int placed = 0;
            int attempts = 0;
            Vector3 terrainSize = mapConfig.TerrainSize;

            while (placed < decorationCount && attempts < decorationCount * 5)
            {
                attempts++;
                float x = (float)random.NextDouble() * terrainSize.x;
                float z = (float)random.NextDouble() * terrainSize.z;
                Vector3 position = new Vector3(
                    generatedTerrain.transform.position.x + x,
                    0f,
                    generatedTerrain.transform.position.z + z);
                bool tooCloseToAnchor = false;

                foreach (MapAnchor anchor in anchors)
                {
                    if (anchor != null && Vector2.Distance(
                        new Vector2(position.x, position.z),
                        new Vector2(anchor.transform.position.x, anchor.transform.position.z)) < 13f)
                    {
                        tooCloseToAnchor = true;
                        break;
                    }
                }
                if (tooCloseToAnchor) continue;

                position.y = generatedTerrain.SampleHeight(position) +
                             generatedTerrain.transform.position.y;
                CreateBiomeProp(position, random, trunkMaterial, foliageMaterial, structureMaterial);
                placed++;
            }
        }

        private Material CreateRuntimeMaterial(Color color)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Standard");
            if (shader == null) return null;

            Material material = new Material(shader)
            {
                color = color
            };
            runtimeAssets.Add(material);
            return material;
        }

        private static Color GetFoliageColor(int mapId)
        {
            switch (mapId)
            {
                case 4: return new Color(0.20f, 0.24f, 0.14f);
                case 5: return new Color(0.12f, 0.23f, 0.16f);
                default: return new Color(0.12f, 0.28f, 0.13f);
            }
        }

        private static Color GetStructureColor(int mapId)
        {
            switch (mapId)
            {
                case 2: return new Color(0.31f, 0.33f, 0.34f);
                case 3: return new Color(0.57f, 0.43f, 0.28f);
                case 5: return new Color(0.48f, 0.35f, 0.22f);
                default: return new Color(0.28f, 0.26f, 0.20f);
            }
        }

        private void CreateBiomeProp(
            Vector3 position,
            System.Random random,
            Material trunkMaterial,
            Material foliageMaterial,
            Material structureMaterial)
        {
            int mapId = mapConfig.MapId;
            if (mapId == 2)
            {
                GameObject ruin = CreatePrimitive(PrimitiveType.Cube, "RuinedStructure", position,
                    new Vector3(3f + (float)random.NextDouble() * 5f,
                        2f + (float)random.NextDouble() * 5f,
                        3f + (float)random.NextDouble() * 5f),
                    structureMaterial);
                ruin.transform.rotation = Quaternion.Euler(0f, (float)random.NextDouble() * 360f, 0f);
                return;
            }

            if (mapId == 3 || mapId == 5)
            {
                GameObject shelter = CreatePrimitive(PrimitiveType.Cube, "AbandonedShelter",
                    position + Vector3.up * 1.1f,
                    new Vector3(3.2f, 2.2f, 3.6f), structureMaterial);
                shelter.transform.rotation = Quaternion.Euler(0f, (float)random.NextDouble() * 360f, 0f);
                GameObject roof = CreatePrimitive(PrimitiveType.Cube, "ShelterRoof",
                    shelter.transform.position + Vector3.up * 1.25f,
                    new Vector3(3.8f, 0.35f, 4.1f), trunkMaterial);
                roof.transform.rotation = shelter.transform.rotation * Quaternion.Euler(0f, 0f, 8f);
                return;
            }

            float height = 4f + (float)random.NextDouble() * 5f;
            CreatePrimitive(PrimitiveType.Cylinder, "TreeTrunk",
                position + Vector3.up * (height * 0.5f),
                new Vector3(0.45f, height * 0.5f, 0.45f), trunkMaterial);

            if (mapId != 4)
            {
                CreatePrimitive(PrimitiveType.Sphere, "TreeCanopy",
                    position + Vector3.up * (height + 0.4f),
                    new Vector3(3.2f, 3.8f, 3.2f), foliageMaterial);
            }
            else
            {
                CreatePrimitive(PrimitiveType.Sphere, "SwampRock",
                    position + Vector3.up * 0.45f,
                    new Vector3(1.5f, 0.8f, 1.2f), structureMaterial);
            }
        }

        private GameObject CreatePrimitive(
            PrimitiveType type,
            string objectName,
            Vector3 position,
            Vector3 scale,
            Material material)
        {
            GameObject instance = GameObject.CreatePrimitive(type);
            instance.name = objectName;
            instance.transform.SetParent(decorationRoot.transform, true);
            instance.transform.position = position;
            instance.transform.localScale = scale;
            if (material != null)
                instance.GetComponent<Renderer>().sharedMaterial = material;

            if (type == PrimitiveType.Sphere)
            {
                Collider canopyCollider = instance.GetComponent<Collider>();
                if (canopyCollider != null) Destroy(canopyCollider);
            }
            return instance;
        }

        private void AlignAnchorsToTerrain()
        {
            if (generatedTerrain == null) return;
            MapAnchor[] anchors = FindObjectsOfType<MapAnchor>(true);
            foreach (MapAnchor anchor in anchors)
            {
                if (anchor == null) continue;
                Vector3 position = anchor.transform.position;
                float anchorHeightOffset = anchor.AnchorType == MapAnchorType.HidingSpot
                    ? 1.2f
                    : 0.15f;
                position.y = generatedTerrain.SampleHeight(position) +
                             generatedTerrain.transform.position.y + anchorHeightOffset;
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
            terrainObject.transform.position = new Vector3(
                -terrainData.size.x * 0.5f,
                0f,
                -terrainData.size.z * 0.5f);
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
            if (decorationRoot != null)
            {
                Destroy(decorationRoot);
                decorationRoot = null;
            }

            foreach (UnityEngine.Object runtimeAsset in runtimeAssets)
            {
                if (runtimeAsset != null) Destroy(runtimeAsset);
            }
            runtimeAssets.Clear();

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
