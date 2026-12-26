using HideAndSeek.Input;
using HideAndSeek.Player;
using HideAndSeek.UI;
using TMPro;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.UI;

namespace HideAndSeek.Editor
{
    /// <summary>
    /// Добавляет Canvas лобби, настройки управления и сенсорный HUD в открытую сцену.
    /// </summary>
    public static class LobbyUiGenerator
    {
        private const string GeneratedPath = "Assets/Prefabs/Generated";
        private const string PlayerPrefabPath = "Assets/Prefabs/Player.prefab";

        [MenuItem("Tools/Hide And Seek/Generate Lobby And Controls UI")]
        public static void Generate()
        {
            GameObject playerPrefab = AssetDatabase.LoadAssetAtPath<GameObject>(PlayerPrefabPath);
            if (playerPrefab == null)
            {
                EditorUtility.DisplayDialog("Прятки 3D",
                    "Сначала запустите Tools → Hide And Seek → Generate Starter Project.",
                    "Понятно");
                return;
            }

            InputSettings inputSettings = AssetDatabase.LoadAssetAtPath<InputSettings>(
                "Assets/ScriptableObjects/Generated/InputSettings.asset");
            if (inputSettings == null)
            {
                EditorUtility.DisplayDialog("Прятки 3D",
                    "В Player Prefab или Generated assets не найдены настройки управления.",
                    "Понятно");
                return;
            }

            EnsureFolder("Assets/Prefabs", "Generated");
            LobbyPlayerRow rowPrefab = CreatePlayerRowPrefab();
            Canvas canvas = CreateCanvas();
            GameObject lobbyPanel = CreateLobbyPanel(canvas.transform, rowPrefab);
            CreateMatchHud(canvas.transform);
            LobbyPanelVisibility lobbyVisibility = canvas.gameObject.AddComponent<LobbyPanelVisibility>();
            SetReference(lobbyVisibility, "lobbyPanel", lobbyPanel);
            GameObject touchRoot = CreateTouchHud(canvas.transform);
            CreateSettingsPanel(canvas.transform, inputSettings, lobbyPanel);
            TouchHudBinder binder = canvas.gameObject.AddComponent<TouchHudBinder>();
            SetReference(binder, "controlsRoot", touchRoot.transform);
            TouchControlsVisibility visibility = canvas.gameObject.AddComponent<TouchControlsVisibility>();
            SetReference(visibility, "settings", inputSettings);
            SetReference(visibility, "targetRoot", touchRoot);
            CreateEventSystem();

            EditorUtility.SetDirty(canvas);
            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            AssetDatabase.SaveAssets();
            EditorUtility.DisplayDialog("Прятки 3D",
                "Интерфейс добавлен в текущую сцену. TouchHudBinder автоматически ищет " +
                "локального игрока Mirror и привязывает его TouchInputReader к стикам и кнопкам. " +
                "Проверьте сцену в Unity Play Mode и настройте сетевой транспорт.",
                "Понятно");
        }

        private static LobbyPlayerRow CreatePlayerRowPrefab()
        {
            string path = GeneratedPath + "/LobbyPlayerRow.prefab";
            LobbyPlayerRow existing = AssetDatabase.LoadAssetAtPath<LobbyPlayerRow>(path);
            if (existing != null) return existing;

            GameObject row = new GameObject("LobbyPlayerRow", typeof(RectTransform), typeof(Image), typeof(LayoutElement));
            row.GetComponent<LayoutElement>().preferredHeight = 44f;
            Image background = row.GetComponent<Image>();
            background.color = new Color(0.12f, 0.14f, 0.17f, 0.95f);
            TMP_Text name = CreateText("PlayerName", row.transform, "Игрок", 18,
                new Vector2(0f, 0f), new Vector2(0.7f, 1f));
            TMP_Text ready = CreateText("ReadyState", row.transform, "Не готов", 15,
                new Vector2(0.7f, 0f), new Vector2(1f, 1f));
            LobbyPlayerRow component = row.AddComponent<LobbyPlayerRow>();
            SetReference(component, "playerNameText", name);
            SetReference(component, "readyStateText", ready);
            LobbyPlayerRow prefab = PrefabUtility.SaveAsPrefabAsset(row, path);
            Object.DestroyImmediate(row);
            return prefab;
        }

        private static Canvas CreateCanvas()
        {
            GameObject canvasObject = new GameObject("GameUI",
                typeof(RectTransform), typeof(Canvas), typeof(CanvasScaler), typeof(GraphicRaycaster));
            Canvas canvas = canvasObject.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            CanvasScaler scaler = canvasObject.GetComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.matchWidthOrHeight = 0.5f;
            return canvas;
        }

        private static GameObject CreateLobbyPanel(Transform parent, LobbyPlayerRow rowPrefab)
        {
            GameObject panel = CreatePanel("LobbyPanel", parent,
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(760f, 760f), new Color(0.035f, 0.045f, 0.06f, 0.96f));
            CreateText("Title", panel.transform, "ПРЯТКИ 3D  /  ЛОББИ", 30,
                new Vector2(0.06f, 0.88f), new Vector2(0.68f, 0.98f));
            CreateButton("OpenSettingsButton", panel.transform, "НАСТРОЙКИ",
                new Vector2(0.72f, 0.89f), new Vector2(0.94f, 0.97f));

            TMP_InputField playerName = CreateInput("PlayerNameInput", panel.transform,
                "Имя игрока", new Vector2(0.06f, 0.79f), new Vector2(0.48f, 0.87f));
            TMP_InputField address = CreateInput("AddressInput", panel.transform,
                "IP хоста (например 192.168.1.10)", new Vector2(0.52f, 0.79f),
                new Vector2(0.94f, 0.87f));

            Button create = CreateButton("CreateRoomButton", panel.transform, "СОЗДАТЬ КОМНАТУ",
                new Vector2(0.06f, 0.70f), new Vector2(0.48f, 0.77f));
            Button join = CreateButton("JoinRoomButton", panel.transform, "ПОДКЛЮЧИТЬСЯ",
                new Vector2(0.52f, 0.70f), new Vector2(0.94f, 0.77f));
            Button leave = CreateButton("LeaveRoomButton", panel.transform, "ВЫЙТИ",
                new Vector2(0.06f, 0.61f), new Vector2(0.27f, 0.68f));
            Button ready = CreateButton("ReadyButton", panel.transform, "ГОТОВ",
                new Vector2(0.27f, 0.61f), new Vector2(0.43f, 0.68f));
            Button start = CreateButton("StartMatchButton", panel.transform, "НАЧАТЬ",
                new Vector2(0.45f, 0.61f), new Vector2(0.63f, 0.68f));

            TMP_Text status = CreateText("ConnectionStatus", panel.transform, "Не подключено", 16,
                new Vector2(0.65f, 0.61f), new Vector2(0.94f, 0.68f));
            TMP_Text count = CreateText("PlayerCount", panel.transform, "Игроки: 0/8", 17,
                new Vector2(0.06f, 0.54f), new Vector2(0.94f, 0.60f));

            GameObject list = CreatePanel("PlayerList", panel.transform,
                new Vector2(0.06f, 0.29f), new Vector2(0.94f, 0.53f),
                Vector2.zero, new Color(0.07f, 0.085f, 0.11f, 0.9f));
            VerticalLayoutGroup layout = list.AddComponent<VerticalLayoutGroup>();
            layout.spacing = 6f;
            layout.padding = new RectOffset(8, 8, 8, 8);
            layout.childControlHeight = true;
            layout.childForceExpandHeight = false;
            ContentSizeFitter fitter = list.AddComponent<ContentSizeFitter>();
            fitter.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            TMP_Text chatHistory = CreateText("ChatHistory", panel.transform, "Чат комнаты", 15,
                new Vector2(0.06f, 0.11f), new Vector2(0.94f, 0.27f));
            chatHistory.alignment = TextAlignmentOptions.TopLeft;
            TMP_InputField chatInput = CreateInput("ChatInput", panel.transform, "Сообщение...",
                new Vector2(0.06f, 0.035f), new Vector2(0.76f, 0.095f));
            Button send = CreateButton("SendChatButton", panel.transform, "ОТПРАВИТЬ",
                new Vector2(0.78f, 0.035f), new Vector2(0.94f, 0.095f));

            LobbyUIController controller = panel.AddComponent<LobbyUIController>();
            SetReference(controller, "playerNameInput", playerName);
            SetReference(controller, "addressInput", address);
            SetReference(controller, "createRoomButton", create);
            SetReference(controller, "joinRoomButton", join);
            SetReference(controller, "leaveRoomButton", leave);
            SetReference(controller, "readyButton", ready);
            SetReference(controller, "startMatchButton", start);
            SetReference(controller, "playerListRoot", list.transform);
            SetReference(controller, "playerRowPrefab", rowPrefab);
            SetReference(controller, "playerCountText", count);
            SetReference(controller, "connectionStatusText", status);
            SetReference(controller, "chatInput", chatInput);
            SetReference(controller, "sendChatButton", send);
            SetReference(controller, "chatHistoryText", chatHistory);
            return panel;
        }

        private static void CreateMatchHud(Transform parent)
        {
            GameObject hud = new GameObject("MatchHUD", typeof(RectTransform));
            RectTransform rect = hud.GetComponent<RectTransform>();
            rect.SetParent(parent, false);
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;

            TMP_Text role = CreateText("Role", hud.transform, "РОЛЬ: —", 20,
                new Vector2(0.02f, 0.91f), new Vector2(0.38f, 0.99f));
            TMP_Text timer = CreateText("Timer", hud.transform, "--:--", 28,
                new Vector2(0.42f, 0.91f), new Vector2(0.58f, 0.99f));
            TMP_Text status = CreateText("RoundStatus", hud.transform, "Ожидание игроков", 17,
                new Vector2(0.62f, 0.91f), new Vector2(0.98f, 0.99f));
            TMP_Text battery = CreateText("FlashlightBattery", hud.transform, "БАТАРЕЯ: —", 16,
                new Vector2(0.02f, 0.84f), new Vector2(0.28f, 0.91f));
            TMP_Text noise = CreateText("NoiseWarning", hud.transform, "", 18,
                new Vector2(0.35f, 0.82f), new Vector2(0.65f, 0.91f));

            MatchHudPresenter presenter = hud.AddComponent<MatchHudPresenter>();
            SetReference(presenter, "roleText", role);
            SetReference(presenter, "timerText", timer);
            SetReference(presenter, "statusText", status);
            SetReference(presenter, "batteryText", battery);
            SetReference(presenter, "noiseText", noise);
        }

        private static GameObject CreateTouchHud(Transform parent)
        {
            GameObject root = new GameObject("TouchControls", typeof(RectTransform));
            RectTransform rootRect = root.GetComponent<RectTransform>();
            rootRect.SetParent(parent, false);
            rootRect.anchorMin = Vector2.zero;
            rootRect.anchorMax = Vector2.one;
            rootRect.offsetMin = Vector2.zero;
            rootRect.offsetMax = Vector2.zero;

            CreateStick("MoveStick", root.transform, new Vector2(0.13f, 0.19f), false);
            CreateStick("LookStick", root.transform, new Vector2(0.82f, 0.19f), true);
            CreateTouchButton(root.transform, "RunButton", "БЕГ", new Vector2(0.28f, 0.13f),
                TouchActionButton.ActionType.Run);
            CreateTouchButton(root.transform, "CrouchButton", "ПРИСЕСТЬ", new Vector2(0.39f, 0.13f),
                TouchActionButton.ActionType.Crouch);
            CreateTouchButton(root.transform, "InteractButton", "E", new Vector2(0.88f, 0.42f),
                TouchActionButton.ActionType.Interact);
            CreateTouchButton(root.transform, "FlashlightButton", "СВЕТ", new Vector2(0.76f, 0.42f),
                TouchActionButton.ActionType.Flashlight);

            return root;
        }

        private static GameObject CreateStick(string name, Transform parent, Vector2 anchor,
            bool controlsLook)
        {
            GameObject background = CreatePanel(name, parent, anchor, anchor,
                new Vector2(190f, 190f), new Color(0.2f, 0.24f, 0.3f, 0.45f));
            Image image = background.GetComponent<Image>();
            image.raycastTarget = true;
            GameObject handle = CreatePanel("Handle", background.transform,
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(74f, 74f), new Color(0.72f, 0.9f, 1f, 0.75f));
            TouchStickUI stick = background.AddComponent<TouchStickUI>();
            SetReference(stick, "background", background.GetComponent<RectTransform>());
            SetReference(stick, "handle", handle.GetComponent<RectTransform>());
            SetBool(stick, "controlsLook", controlsLook);
            return background;
        }

        private static void CreateTouchButton(Transform parent, string name, string label,
            Vector2 anchor, TouchActionButton.ActionType action)
        {
            GameObject buttonObject = CreatePanel(name, parent, anchor, anchor,
                new Vector2(112f, 72f), new Color(0.14f, 0.2f, 0.27f, 0.82f));
            CreateText("Label", buttonObject.transform, label, 15, Vector2.zero, Vector2.one);
            buttonObject.AddComponent<TouchActionButton>();
            TouchActionButton component = buttonObject.GetComponent<TouchActionButton>();
            SetEnum(component, "actionType", (int)action);
            buttonObject.AddComponent<Button>().transition = Selectable.Transition.None;
        }

        private static void CreateSettingsPanel(
            Transform parent,
            InputSettings settings,
            GameObject lobbyPanel)
        {
            GameObject panel = CreatePanel("ControlSettings", parent,
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(680f, 430f), new Color(0.04f, 0.055f, 0.075f, 0.97f));

            CreateText("SettingsTitle", panel.transform, "НАСТРОЙКИ ИГРЫ", 24,
                new Vector2(0.04f, 0.87f), new Vector2(0.76f, 0.98f));
            Button closeSettings = CreateButton("CloseSettingsButton", panel.transform, "ЗАКРЫТЬ",
                new Vector2(0.80f, 0.88f), new Vector2(0.96f, 0.98f));

            CreateText("ControlModeLabel", panel.transform, "Клавиатура + мышь", 16,
                new Vector2(0.04f, 0.70f), new Vector2(0.65f, 0.83f));
            GameObject toggleObject = new GameObject("KeyboardMouseToggle",
                typeof(RectTransform), typeof(Toggle), typeof(Image));
            RectTransform toggleRect = toggleObject.GetComponent<RectTransform>();
            toggleRect.SetParent(panel.transform, false);
            toggleRect.anchorMin = new Vector2(0.82f, 0.71f);
            toggleRect.anchorMax = new Vector2(0.94f, 0.83f);
            toggleRect.offsetMin = Vector2.zero;
            toggleRect.offsetMax = Vector2.zero;
            Toggle modeToggle = toggleObject.GetComponent<Toggle>();
            modeToggle.targetGraphic = toggleObject.GetComponent<Image>();
            InputModeToggle modeController = toggleObject.AddComponent<InputModeToggle>();
            SetReference(modeController, "settings", settings);
            SetReference(modeController, "modeToggle", modeToggle);

            CreateText("SensitivityLabel", panel.transform, "Чувствительность мыши", 15,
                new Vector2(0.04f, 0.53f), new Vector2(0.34f, 0.65f));
            Slider sensitivity = CreateSlider("MouseSensitivitySlider", panel.transform,
                new Vector2(0.36f, 0.55f), new Vector2(0.94f, 0.65f));

            CreateText("InvertMouseLabel", panel.transform, "Инвертировать ось Y", 15,
                new Vector2(0.04f, 0.36f), new Vector2(0.65f, 0.48f));
            Toggle invertToggle = CreateToggle("InvertMouseYToggle", panel.transform,
                new Vector2(0.82f, 0.37f), new Vector2(0.94f, 0.49f));

            TMP_Text qualityStatus = CreateText("QualityStatus", panel.transform, "Графика", 14,
                new Vector2(0.04f, 0.19f), new Vector2(0.28f, 0.31f));
            Button lowQuality = CreateButton("LowQualityButton", panel.transform, "НИЗКАЯ",
                new Vector2(0.30f, 0.19f), new Vector2(0.49f, 0.31f));
            Button mediumQuality = CreateButton("MediumQualityButton", panel.transform, "СРЕДНЯЯ",
                new Vector2(0.51f, 0.19f), new Vector2(0.72f, 0.31f));
            Button highQuality = CreateButton("HighQualityButton", panel.transform, "ВЫСОКАЯ",
                new Vector2(0.74f, 0.19f), new Vector2(0.95f, 0.31f));

            Transform openButtonTransform = lobbyPanel.transform.Find("OpenSettingsButton");
            Button openSettings = openButtonTransform != null
                ? openButtonTransform.GetComponent<Button>()
                : null;

            GameSettingsController settingsController =
                parent.gameObject.AddComponent<GameSettingsController>();
            SetReference(settingsController, "inputSettings", settings);
            SetReference(settingsController, "sensitivitySlider", sensitivity);
            SetReference(settingsController, "invertMouseYToggle", invertToggle);
            SetReference(settingsController, "lowQualityButton", lowQuality);
            SetReference(settingsController, "mediumQualityButton", mediumQuality);
            SetReference(settingsController, "highQualityButton", highQuality);
            SetReference(settingsController, "qualityStatusText", qualityStatus);
            SetReference(settingsController, "settingsPanel", panel);
            SetReference(settingsController, "openSettingsButton", openSettings);
            SetReference(settingsController, "closeSettingsButton", closeSettings);
        }

        private static Toggle CreateToggle(
            string name,
            Transform parent,
            Vector2 anchorMin,
            Vector2 anchorMax)
        {
            GameObject toggleObject = new GameObject(name,
                typeof(RectTransform), typeof(Image), typeof(Toggle));
            RectTransform rect = toggleObject.GetComponent<RectTransform>();
            rect.SetParent(parent, false);
            rect.anchorMin = anchorMin;
            rect.anchorMax = anchorMax;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;

            Toggle toggle = toggleObject.GetComponent<Toggle>();
            toggle.targetGraphic = toggleObject.GetComponent<Image>();
            return toggle;
        }

        private static Slider CreateSlider(
            string name,
            Transform parent,
            Vector2 anchorMin,
            Vector2 anchorMax)
        {
            GameObject root = new GameObject(name,
                typeof(RectTransform), typeof(Image), typeof(Slider));
            RectTransform rootRect = root.GetComponent<RectTransform>();
            rootRect.SetParent(parent, false);
            rootRect.anchorMin = anchorMin;
            rootRect.anchorMax = anchorMax;
            rootRect.offsetMin = Vector2.zero;
            rootRect.offsetMax = Vector2.zero;
            root.GetComponent<Image>().color = new Color(0.12f, 0.15f, 0.18f, 1f);

            GameObject fillArea = new GameObject("FillArea", typeof(RectTransform));
            RectTransform fillAreaRect = fillArea.GetComponent<RectTransform>();
            fillAreaRect.SetParent(root.transform, false);
            fillAreaRect.anchorMin = new Vector2(0f, 0.2f);
            fillAreaRect.anchorMax = new Vector2(1f, 0.8f);
            fillAreaRect.offsetMin = new Vector2(8f, 0f);
            fillAreaRect.offsetMax = new Vector2(-8f, 0f);

            GameObject fill = new GameObject("Fill", typeof(RectTransform), typeof(Image));
            RectTransform fillRect = fill.GetComponent<RectTransform>();
            fillRect.SetParent(fillAreaRect, false);
            fillRect.anchorMin = Vector2.zero;
            fillRect.anchorMax = Vector2.one;
            fillRect.offsetMin = Vector2.zero;
            fillRect.offsetMax = Vector2.zero;
            fill.GetComponent<Image>().color = new Color(0.55f, 0.82f, 0.28f, 1f);

            GameObject handle = new GameObject("Handle", typeof(RectTransform), typeof(Image));
            RectTransform handleRect = handle.GetComponent<RectTransform>();
            handleRect.SetParent(root.transform, false);
            handleRect.sizeDelta = new Vector2(22f, 22f);
            Image handleImage = handle.GetComponent<Image>();
            handleImage.color = Color.white;

            Slider slider = root.GetComponent<Slider>();
            slider.fillRect = fillRect;
            slider.handleRect = handleRect;
            slider.targetGraphic = handleImage;
            slider.direction = Slider.Direction.LeftToRight;
            slider.minValue = 0.1f;
            slider.maxValue = 3f;
            return slider;
        }

        private static void CreateEventSystem()
        {
            if (Object.FindObjectOfType<EventSystem>() != null) return;
            GameObject eventSystemObject = new GameObject(
                "EventSystem",
                typeof(EventSystem),
                typeof(InputSystemUIInputModule));
            InputSystemUIInputModule inputModule =
                eventSystemObject.GetComponent<InputSystemUIInputModule>();
            inputModule.AssignDefaultActions();
        }

        private static TMP_InputField CreateInput(string name, Transform parent, string placeholder,
            Vector2 anchorMin, Vector2 anchorMax)
        {
            GameObject root = CreatePanel(name, parent, anchorMin, anchorMax,
                Vector2.zero, new Color(0.13f, 0.16f, 0.2f, 1f));
            TMP_Text text = CreateText("Text", root.transform, "", 16,
                new Vector2(0.04f, 0.05f), new Vector2(0.96f, 0.95f));
            TMP_Text hint = CreateText("Placeholder", root.transform, placeholder, 15,
                new Vector2(0.04f, 0.05f), new Vector2(0.96f, 0.95f));
            hint.color = new Color(0.65f, 0.7f, 0.76f, 0.8f);
            TMP_InputField input = root.AddComponent<TMP_InputField>();
            input.textComponent = text;
            input.placeholder = hint;
            input.targetGraphic = root.GetComponent<Image>();
            input.textViewport = root.GetComponent<RectTransform>();
            return input;
        }

        private static Button CreateButton(string name, Transform parent, string label,
            Vector2 anchorMin, Vector2 anchorMax)
        {
            GameObject root = CreatePanel(name, parent, anchorMin, anchorMax,
                Vector2.zero, new Color(0.32f, 0.52f, 0.22f, 1f));
            CreateText("Label", root.transform, label, 15, Vector2.zero, Vector2.one);
            return root.AddComponent<Button>();
        }

        private static GameObject CreatePanel(string name, Transform parent, Vector2 anchorMin,
            Vector2 anchorMax, Vector2 size, Color color)
        {
            GameObject root = new GameObject(name, typeof(RectTransform), typeof(Image));
            RectTransform rect = root.GetComponent<RectTransform>();
            rect.SetParent(parent, false);
            rect.anchorMin = anchorMin;
            rect.anchorMax = anchorMax;
            rect.sizeDelta = size;
            rect.anchoredPosition = Vector2.zero;
            root.GetComponent<Image>().color = color;
            return root;
        }

        private static TMP_Text CreateText(string name, Transform parent, string value, float size,
            Vector2 anchorMin, Vector2 anchorMax)
        {
            GameObject root = new GameObject(name, typeof(RectTransform), typeof(TextMeshProUGUI));
            RectTransform rect = root.GetComponent<RectTransform>();
            rect.SetParent(parent, false);
            rect.anchorMin = anchorMin;
            rect.anchorMax = anchorMax;
            rect.offsetMin = new Vector2(8f, 4f);
            rect.offsetMax = new Vector2(-8f, -4f);
            TMP_Text text = root.GetComponent<TMP_Text>();
            text.text = value;
            text.fontSize = size;
            text.color = Color.white;
            text.alignment = TextAlignmentOptions.Midline;
            text.enableWordWrapping = true;
            return text;
        }

        private static void SetReference(Object target, string propertyName, Object value)
        {
            SerializedObject serialized = new SerializedObject(target);
            SerializedProperty property = serialized.FindProperty(propertyName);
            if (property == null)
            {
                Debug.LogWarning($"Не найдено поле {propertyName} у {target.GetType().Name}.", target);
                return;
            }
            property.objectReferenceValue = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        private static void SetBool(Object target, string propertyName, bool value)
        {
            SerializedObject serialized = new SerializedObject(target);
            SerializedProperty property = serialized.FindProperty(propertyName);
            if (property == null) return;
            property.boolValue = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        private static void SetEnum(Object target, string propertyName, int value)
        {
            SerializedObject serialized = new SerializedObject(target);
            SerializedProperty property = serialized.FindProperty(propertyName);
            if (property == null) return;
            property.enumValueIndex = value;
            serialized.ApplyModifiedPropertiesWithoutUndo();
        }

        private static void EnsureFolder(string parent, string name)
        {
            string path = parent + "/" + name;
            if (!AssetDatabase.IsValidFolder(path)) AssetDatabase.CreateFolder(parent, name);
        }
    }
}