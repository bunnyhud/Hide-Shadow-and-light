using System;
using System.IO;
using System.Linq;
using HideAndSeek.Audio;
using HideAndSeek.Core;
using HideAndSeek.Input;
using HideAndSeek.Map;
using HideAndSeek.Networking;
using HideAndSeek.Player;
using HideAndSeek.ScriptableObjects.Configs;
using Mirror;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace HideAndSeek.Editor
{
    /// <summary>
    /// Создаёт минимальный набор конфигураций, Player Prefab и стартовую сцену.
    /// Запускается вручную из меню Tools/Hide And Seek/Generate Starter Project.
    /// </summary>
    public static class StarterProjectGenerator
    {
        private const string ConfigPath = "Assets/ScriptableObjects/Generated";
        private const string PrefabPath = "Assets/Prefabs";
        private const string ScenePath = "Assets/Scenes";
        private const string SceneFile = ScenePath + "/Main.unity";
        private const string PlayerPrefabFile = PrefabPath + "/Player.prefab";

        [MenuItem("Tools/Hide And Seek/Generate Starter Project")]
        public static void GenerateStarterProject()
        {
            ConfigurePlayerSettings();
            EnsureFolder("Assets/ScriptableObjects", "Generated");
            EnsureFolder("Assets", "Prefabs");
            EnsureFolder("Assets", "Scenes");

            GameConfig gameConfig = CreateAsset<GameConfig>("GameConfig.asset");
            PlayerMovementConfig movementConfig =
                CreateAsset<PlayerMovementConfig>("PlayerMovementConfig.asset");
            FlashlightConfig flashlightConfig =
                CreateAsset<FlashlightConfig>("FlashlightConfig.asset");
            InputSettings inputSettings = CreateAsset<InputSettings>("InputSettings.asset");
            MapConfig mapConfig = CreateAsset<MapConfig>("MapConfig.asset");
            MapCatalog mapCatalog = CreateMapCatalog(mapConfig);

            GameObject playerPrefab = CreatePlayerPrefab(
                movementConfig,
                flashlightConfig,
                inputSettings
            );

            CreateMainScene(gameConfig, mapConfig, mapCatalog, playerPrefab);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            EditorUtility.DisplayDialog(
                "Прятки 3D",
                "Стартовые assets и сцена созданы. Откройте Assets/Scenes/Main.unity. " +
                "Сетевой транспорт и параметры Android требуют дополнительной настройки.",
                "Понятно"
            );
        }

        private static void ConfigurePlayerSettings()
        {
            PlayerSettings.companyName = "Bunnyhud";
            PlayerSettings.productName = "Прятки 3D";
            PlayerSettings.bundleVersion = "0.1.0";
            PlayerSettings.defaultInterfaceOrientation = UIOrientation.LandscapeLeft;
            PlayerSettings.SetApplicationIdentifier(
                BuildTargetGroup.Android,
                "com.bunnyhud.hideandseek3d");

            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel24;
            PlayerSettings.Android.targetSdkVersion = AndroidSdkVersions.AndroidApiLevel34;
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.forceInternetPermission = true;
            PlayerSettings.Android.bundleVersionCode = 1;

            PlayerSettings playerSettings = Resources
                .FindObjectsOfTypeAll<PlayerSettings>()
                .FirstOrDefault();

            if (playerSettings == null) return;

            SerializedObject serializedSettings = new SerializedObject(playerSettings);
            SerializedProperty inputHandler =
                serializedSettings.FindProperty("activeInputHandler");

            if (inputHandler == null || inputHandler.intValue == 2) return;

            inputHandler.intValue = 2;
            serializedSettings.ApplyModifiedProperties();

            Debug.Log(
                "Для Android настроен Active Input Handling = Both. " +
                "Unity может запросить перезапуск редактора для применения настройки.");
        }

        private static T CreateAsset<T>(string fileName) where T : ScriptableObject
        {
            string path = ConfigPath + "/" + fileName;
            T asset = AssetDatabase.LoadAssetAtPath<T>(path);
            if (asset != null)
            {
                return asset;
            }

            asset = ScriptableObject.CreateInstance<T>();
            AssetDatabase.CreateAsset(asset, path);
            return asset;
        }

        private static GameObject CreatePlayerPrefab(
            PlayerMovementConfig movementConfig,
            FlashlightConfig flashlightConfig,
            InputSettings inputSettings)
        {
            GameObject root = new GameObject("Player");
            root.AddComponent<NetworkIdentity>();
            NetworkTransform networkTransform = root.AddComponent<NetworkTransform>();
            SerializedObject networkTransformSerialized = new SerializedObject(networkTransform);
            SerializedProperty syncDirection = networkTransformSerialized.FindProperty("syncDirection");
            if (syncDirection != null)
            {
                syncDirection.enumValueIndex = 1;
                networkTransformSerialized.ApplyModifiedPropertiesWithoutUndo();
            }
            root.AddComponent<PlayerMatchState>();
            root.AddComponent<MatchInteractionController>();
            root.AddComponent<NoisePingBroadcaster>();
            root.AddComponent<NetworkFootstepAudio>();

            Material bodyMaterial = CreateMaterialAsset(
                "PlayerBody.mat",
                new Color(0.22f, 0.27f, 0.31f, 1f));
            Material accentMaterial = CreateMaterialAsset(
                "PlayerAccent.mat",
                new Color(0.62f, 0.76f, 0.38f, 1f));
            CreatePlayerBodyPart(root.transform, "Body", PrimitiveType.Capsule,
                new Vector3(0f, 0.92f, 0f), new Vector3(0.62f, 0.78f, 0.38f),
                bodyMaterial, Vector3.zero);
            CreatePlayerBodyPart(root.transform, "Head", PrimitiveType.Sphere,
                new Vector3(0f, 1.76f, 0f), new Vector3(0.34f, 0.36f, 0.34f),
                accentMaterial, Vector3.zero);
            CreatePlayerBodyPart(root.transform, "LeftArm", PrimitiveType.Capsule,
                new Vector3(-0.42f, 1.02f, 0f), new Vector3(0.18f, 0.55f, 0.18f),
                bodyMaterial, new Vector3(0f, 0f, -12f));
            CreatePlayerBodyPart(root.transform, "RightArm", PrimitiveType.Capsule,
                new Vector3(0.42f, 1.02f, 0f), new Vector3(0.18f, 0.55f, 0.18f),
                bodyMaterial, new Vector3(0f, 0f, 12f));
            CreatePlayerBodyPart(root.transform, "LeftLeg", PrimitiveType.Capsule,
                new Vector3(-0.18f, 0.34f, 0f), new Vector3(0.22f, 0.48f, 0.22f),
                bodyMaterial, Vector3.zero);
            CreatePlayerBodyPart(root.transform, "RightLeg", PrimitiveType.Capsule,
                new Vector3(0.18f, 0.34f, 0f), new Vector3(0.22f, 0.48f, 0.22f),
                bodyMaterial, Vector3.zero);
            root.AddComponent<PlayerVisualController>();
            root.AddComponent<PlayerVisualMotion>();

            CharacterController characterController =
                root.AddComponent<CharacterController>();
            characterController.height = 1.8f;
            characterController.radius = 0.35f;
            characterController.center = new Vector3(0f, 0.9f, 0f);

            KeyboardMouseInputReader keyboardInput =
                root.AddComponent<KeyboardMouseInputReader>();
            SetObjectReference(keyboardInput, "settings", inputSettings);
            TouchInputReader touchInput = root.AddComponent<TouchInputReader>();

            Transform cameraPivot = new GameObject("CameraPivot").transform;
            cameraPivot.SetParent(root.transform, false);
            cameraPivot.localPosition = new Vector3(0f, 1.62f, 0f);

            GameObject cameraObject = new GameObject("PlayerCamera");
            cameraObject.transform.SetParent(cameraPivot, false);
            Camera playerCamera = cameraObject.AddComponent<Camera>();
            playerCamera.tag = "MainCamera";
            playerCamera.enabled = false;
            AudioListener audioListener = cameraObject.AddComponent<AudioListener>();
            audioListener.enabled = false;

            LocalPlayerCamera localCamera =
                root.AddComponent<LocalPlayerCamera>();
            SetObjectReference(localCamera, "playerCamera", playerCamera);
            SetObjectReference(localCamera, "audioListener", audioListener);

            PlayerController playerController = root.AddComponent<PlayerController>();
            SetObjectReference(playerController, "cameraPivot", cameraPivot);
            SetObjectReference(playerController, "inputSettings", inputSettings);
            SetObjectReference(playerController, "keyboardInput", keyboardInput);
            SetObjectReference(playerController, "touchInput", touchInput);
            SetObjectReference(playerController, "movementConfig", movementConfig);

            Light flashlightLight = cameraObject.AddComponent<Light>();
            flashlightLight.type = LightType.Spot;
            flashlightLight.enabled = false;

            FlashlightController flashlight =
                root.AddComponent<FlashlightController>();
            SetObjectReference(flashlight, "flashlightLight", flashlightLight);
            SetObjectReference(flashlight, "playerController", playerController);
            SetObjectReference(flashlight, "flashlightConfig", flashlightConfig);

            root.AddComponent<LobbyPlayerInfo>();
            root.AddComponent<LobbyChatMessage>();

            GameObject savedPrefab = PrefabUtility.SaveAsPrefabAsset(root, PlayerPrefabFile);
            UnityEngine.Object.DestroyImmediate(root);
            return savedPrefab;
        }

        private static Material CreateMaterialAsset(string fileName, Color color)
        {
            string path = ConfigPath + "/" + fileName;
            Material material = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (material != null) return material;

            Shader shader = Shader.Find("Universal Render Pipeline/Lit");
            if (shader == null) shader = Shader.Find("Standard");
            if (shader == null)
            {
                Debug.LogError("Не найден подходящий shader для Player Prefab.");
                return null;
            }

            material = new Material(shader)
            {
                name = Path.GetFileNameWithoutExtension(fileName),
                color = color
            };
            AssetDatabase.CreateAsset(material, path);
            return material;
        }

        private static void CreatePlayerBodyPart(
            Transform parent,
            string objectName,
            PrimitiveType primitiveType,
            Vector3 localPosition,
            Vector3 localScale,
            Material material,
            Vector3 localEulerAngles)
        {
            GameObject part = GameObject.CreatePrimitive(primitiveType);
            part.name = objectName;
            part.transform.SetParent(parent, false);
            part.transform.localPosition = localPosition;
            part.transform.localScale = localScale;
            part.transform.localEulerAngles = localEulerAngles;

            Collider partCollider = part.GetComponent<Collider>();
            if (partCollider != null) UnityEngine.Object.DestroyImmediate(partCollider);

            Renderer partRenderer = part.GetComponent<Renderer>();
            if (partRenderer != null && material != null)
                partRenderer.sharedMaterial = material;
        }

        private static MapCatalog CreateMapCatalog(MapConfig defaultConfig)
        {
            string[] names = { "Лес", "Заброшенный город", "Старая деревня", "Туманное болото", "Ночной лагерь" };
            int[] seeds = { 12345, 28731, 49157, 63829, 81203 };
            float[] scales = { 85f, 68f, 105f, 74f, 92f };
            MapConfig[] maps = new MapConfig[names.Length];

            for (int index = 0; index < names.Length; index++)
            {
                string fileName = $"Map_{index + 1}_{SanitizeFileName(names[index])}.asset";
                MapConfig config = CreateAsset<MapConfig>(fileName);
                SerializedObject serialized = new SerializedObject(config);
                SetSerializedString(serialized, "mapDisplayName", names[index]);
                SetSerializedInt(serialized, "mapId", index + 1);
                SetSerializedInt(serialized, "seed", seeds[index]);
                SetSerializedFloat(serialized, "noiseScale", scales[index]);
                serialized.ApplyModifiedPropertiesWithoutUndo();
                maps[index] = config;
            }

            string catalogPath = ConfigPath + "/MapCatalog.asset";
            MapCatalog catalog = AssetDatabase.LoadAssetAtPath<MapCatalog>(catalogPath);
            if (catalog == null)
            {
                catalog = ScriptableObject.CreateInstance<MapCatalog>();
                AssetDatabase.CreateAsset(catalog, catalogPath);
            }

            SerializedObject catalogSerialized = new SerializedObject(catalog);
            SerializedProperty mapsProperty = catalogSerialized.FindProperty("maps");
            if (mapsProperty != null)
            {
                mapsProperty.arraySize = maps.Length;
                for (int index = 0; index < maps.Length; index++)
                    mapsProperty.GetArrayElementAtIndex(index).objectReferenceValue = maps[index];
            }
            catalogSerialized.ApplyModifiedPropertiesWithoutUndo();
            return catalog;
        }

        private static string SanitizeFileName(string value)
        {
            return value.Replace(" ", "_").Replace("/", "_");
        }

        private static void SetSerializedString(SerializedObject serialized, string propertyName, string value)
        {
            SerializedProperty property = serialized.FindProperty(propertyName);
            if (property != null) property.stringValue = value;
        }

        private static void SetSerializedInt(SerializedObject serialized, string propertyName, int value)
        {
            SerializedProperty property = serialized.FindProperty(propertyName);
            if (property != null) property.intValue = value;
        }

        private static void SetSerializedFloat(SerializedObject serialized, string propertyName, float value)
        {
            SerializedProperty property = serialized.FindProperty(propertyName);
            if (property != null) property.floatValue = value;
        }

        private static void CreateMainScene(
            GameConfig gameConfig,
            MapConfig mapConfig,
            MapCatalog mapCatalog,
            GameObject playerPrefab)
        {
            Scene scene = EditorSceneManager.NewScene(
                NewSceneSetup.EmptyScene,
                NewSceneMode.Single
            );

            GameObject managers = new GameObject("GameSystems");
            managers.AddComponent<NetworkIdentity>();
            managers.AddComponent<MobileRuntimeTuning>();
            managers.AddComponent<ProceduralAmbience>();
            GameManager gameManager = managers.AddComponent<GameManager>();
            SetObjectReference(gameManager, "gameConfig", gameConfig);
            managers.AddComponent<MapGenerator>();
            SetObjectReference(managers.GetComponent<MapGenerator>(), "mapConfig", mapConfig);
            managers.AddComponent<MatchRoundCoordinator>();
            managers.AddComponent<LanRoomDiscovery>();

            GameObject mapNetworkObject = new GameObject("NetworkMapController");
            mapNetworkObject.AddComponent<NetworkIdentity>();
            NetworkMapController networkMapController = mapNetworkObject.AddComponent<NetworkMapController>();
            SetObjectReference(networkMapController, "catalog", mapCatalog);
            SetObjectReference(networkMapController, "mapGenerator", managers.GetComponent<MapGenerator>());

            GameObject networkObject = new GameObject("NetworkManager");
            HideAndSeekNetworkManager networkManager =
                networkObject.AddComponent<HideAndSeekNetworkManager>();
            networkManager.playerPrefab = playerPrefab;
            networkManager.autoCreatePlayer = true;

            AddDefaultTransport(networkObject, networkManager);

            CreateSpawnAnchors();

            GameObject floor = GameObject.CreatePrimitive(PrimitiveType.Plane);
            floor.name = "TemporaryFloor";
            floor.transform.position = Vector3.zero;
            floor.transform.localScale = new Vector3(50f, 1f, 50f);

            GameObject lightObject = new GameObject("Directional Light");
            Light directionalLight = lightObject.AddComponent<Light>();
            directionalLight.type = LightType.Directional;
            directionalLight.intensity = 1.1f;
            lightObject.transform.rotation = Quaternion.Euler(50f, -30f, 0f);

            GameObject previewCameraObject = new GameObject("EditorPreviewCamera");
            Camera previewCamera = previewCameraObject.AddComponent<Camera>();
            previewCamera.tag = "Untagged";
            previewCamera.enabled = false;
            previewCameraObject.transform.position = new Vector3(0f, 8f, -12f);
            previewCameraObject.transform.rotation = Quaternion.Euler(25f, 0f, 0f);

            EditorSceneManager.SaveScene(scene, SceneFile);
            EditorBuildSettings.scenes = new[]
            {
                new EditorBuildSettingsScene(SceneFile, true)
            };
        }

        private static void CreateSpawnAnchors()
        {
            for (int index = 0; index < 8; index++)
            {
                float angle = index * Mathf.PI * 0.25f;
                Vector3 position = new Vector3(Mathf.Cos(angle) * 32f, 1f, Mathf.Sin(angle) * 32f);
                CreateAnchor($"HiderSpawn_{index + 1}", MapAnchorType.PlayerStart, position);
            }

            CreateAnchor("SeekerSpawn_1", MapAnchorType.SeekerStart, new Vector3(-5f, 1f, -42f));
            CreateAnchor("SeekerSpawn_2", MapAnchorType.SeekerStart, new Vector3(5f, 1f, -42f));

            Vector3[] hidingPositions =
            {
                new Vector3(-18f, 1f, -12f),
                new Vector3(21f, 1f, -8f),
                new Vector3(-14f, 1f, 24f),
                new Vector3(17f, 1f, 22f)
            };

            for (int index = 0; index < hidingPositions.Length; index++)
                CreateHidingSpot($"HidingSpot_{index + 1}", hidingPositions[index]);

            CreateExit(new Vector3(0f, 1f, 46f));
        }

        private static void CreateAnchor(string objectName, MapAnchorType type, Vector3 position)
        {
            GameObject anchorObject = new GameObject(objectName);
            anchorObject.transform.position = position;
            SetAnchorType(anchorObject.AddComponent<MapAnchor>(), type);
        }

        private static void CreateHidingSpot(string objectName, Vector3 position)
        {
            GameObject spot = GameObject.CreatePrimitive(PrimitiveType.Cube);
            spot.name = objectName;
            spot.transform.position = position;
            spot.transform.localScale = new Vector3(2.2f, 2.4f, 1.8f);
            spot.AddComponent<NetworkIdentity>();
            spot.AddComponent<HideableSpot>();
            SetAnchorType(spot.AddComponent<MapAnchor>(), MapAnchorType.HidingSpot);
        }

        private static void CreateExit(Vector3 position)
        {
            GameObject exit = new GameObject("RoundExit");
            exit.transform.position = position;
            exit.AddComponent<NetworkIdentity>();
            BoxCollider trigger = exit.AddComponent<BoxCollider>();
            trigger.isTrigger = true;
            trigger.size = new Vector3(5f, 3f, 5f);
            exit.AddComponent<RoundExit>();
            SetAnchorType(exit.AddComponent<MapAnchor>(), MapAnchorType.Exit);
        }

        private static void SetAnchorType(MapAnchor anchor, MapAnchorType type)
        {
            SerializedObject serialized = new SerializedObject(anchor);
            SerializedProperty typeProperty = serialized.FindProperty("anchorType");
            if (typeProperty != null)
            {
                typeProperty.enumValueIndex = (int)type;
                serialized.ApplyModifiedPropertiesWithoutUndo();
            }
        }

        private static void AddDefaultTransport(
            GameObject networkObject,
            HideAndSeekNetworkManager networkManager)
        {
            Type[] availableTransportTypes = AppDomain.CurrentDomain.GetAssemblies()
                .SelectMany(GetLoadableTypes)
                .Where(type =>
                    type != null &&
                    typeof(Transport).IsAssignableFrom(type))
                .ToArray();

            Type transportType = availableTransportTypes.FirstOrDefault(type =>
                type.Name == "KcpTransport");

            if (transportType == null)
            {
                transportType = availableTransportTypes.FirstOrDefault(type =>
                    type.Name == "TelepathyTransport");
            }

            if (transportType == null)
            {
                Debug.LogWarning(
                    "KcpTransport и TelepathyTransport не найдены. Проверьте установку Mirror " +
                    "и назначьте транспорт вручную в NetworkManager."
                );
                return;
            }

            Component transport = networkObject.AddComponent(transportType);
            SerializedObject serializedManager = new SerializedObject(networkManager);
            SerializedProperty transportProperty =
                serializedManager.FindProperty("transport");

            if (transportProperty == null)
            {
                Debug.LogWarning("Не найдено сериализованное поле transport у NetworkManager.");
                return;
            }

            transportProperty.objectReferenceValue = transport;
            serializedManager.ApplyModifiedPropertiesWithoutUndo();
        }

        private static Type[] GetLoadableTypes(System.Reflection.Assembly assembly)
        {
            try
            {
                return assembly.GetTypes();
            }
            catch (System.Reflection.ReflectionTypeLoadException exception)
            {
                return exception.Types;
            }
        }

        private static void SetObjectReference(
            UnityEngine.Object target,
            string propertyName,
            UnityEngine.Object value)
        {
            SerializedObject serializedObject = new SerializedObject(target);
            SerializedProperty property = serializedObject.FindProperty(propertyName);

            if (property == null)
            {
                Debug.LogWarning(
                    $"Не найдено поле {propertyName} у {target.GetType().Name}.",
                    target
                );
                return;
            }

            property.objectReferenceValue = value;
            serializedObject.ApplyModifiedPropertiesWithoutUndo();
        }

        private static void EnsureFolder(string parent, string folderName)
        {
            string path = parent + "/" + folderName;
            if (!AssetDatabase.IsValidFolder(path))
            {
                AssetDatabase.CreateFolder(parent, folderName);
            }
        }
    }
}
