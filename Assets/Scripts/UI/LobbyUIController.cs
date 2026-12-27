using System.Collections.Generic;
using HideAndSeek.Networking;
using Mirror;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace HideAndSeek.UI
{
    /// <summary>
    /// Связывает элементы интерфейса лобби с сетевым менеджером и Player Prefab.
    /// Все ссылки назначаются в Unity Inspector.
    /// </summary>
    public sealed class LobbyUIController : MonoBehaviour
    {
        [Header("Подключение")]
        [SerializeField] private TMP_InputField playerNameInput;
        [SerializeField] private TMP_InputField addressInput;
        [SerializeField] private Button createRoomButton;
        [SerializeField] private Button joinRoomButton;
        [SerializeField] private Button leaveRoomButton;
        [SerializeField] private Button readyButton;
        [SerializeField] private Button startMatchButton;

        [Header("Участники")]
        [SerializeField] private Transform playerListRoot;
        [SerializeField] private LobbyPlayerRow playerRowPrefab;
        [SerializeField] private TMP_Text playerCountText;
        [SerializeField] private TMP_Text connectionStatusText;

        [Header("Чат")]
        [SerializeField] private TMP_InputField chatInput;
        [SerializeField] private Button sendChatButton;
        [SerializeField] private TMP_Text chatHistoryText;

        private const int MaxVisibleChatMessages = 40;

        private readonly List<LobbyPlayerRow> playerRows = new List<LobbyPlayerRow>();
        private readonly List<string> chatHistoryLines = new List<string>();
        private LobbyPlayerInfo localPlayerInfo;
        private LobbyChatMessage localChat;

        private void OnEnable()
        {
            LobbyPlayerInfo.RosterChanged += RefreshPlayerList;
            LobbyChatMessage.MessageReceived += AppendChatMessage;
            LanRoomDiscovery.RoomDiscovered += HandleRoomDiscovered;
            HideAndSeekNetworkManager manager = HideAndSeekNetworkManager.Instance;
            if (manager != null)
            {
                manager.ClientConnected += HandleConnected;
                manager.ClientDisconnected += HandleDisconnected;
            }

            RefreshPlayerList();
            RefreshLocalPlayerReferences();
        }

        private void OnDisable()
        {
            LobbyPlayerInfo.RosterChanged -= RefreshPlayerList;
            LobbyChatMessage.MessageReceived -= AppendChatMessage;
            LanRoomDiscovery.RoomDiscovered -= HandleRoomDiscovered;
            HideAndSeekNetworkManager manager = HideAndSeekNetworkManager.Instance;
            if (manager != null)
            {
                manager.ClientConnected -= HandleConnected;
                manager.ClientDisconnected -= HandleDisconnected;
            }
        }

        private void Start()
        {
            LoadPlayerName();
            if (playerNameInput != null)
                playerNameInput.onEndEdit.AddListener(HandlePlayerNameEdited);
            if (createRoomButton != null) createRoomButton.onClick.AddListener(CreateRoom);
            if (joinRoomButton != null) joinRoomButton.onClick.AddListener(JoinRoom);
            if (leaveRoomButton != null) leaveRoomButton.onClick.AddListener(LeaveRoom);
            if (readyButton != null) readyButton.onClick.AddListener(ToggleReady);
            if (startMatchButton != null) startMatchButton.onClick.AddListener(StartMatch);
            if (sendChatButton != null) sendChatButton.onClick.AddListener(SendChatMessage);
            if (NetworkServer.active)
                SetStatus("Комната запущена");
            else if (NetworkClient.active)
                SetStatus("Подключено");
            else
                SetStatus("Не подключено");
        }

        private void OnDestroy()
        {
            if (playerNameInput != null)
                playerNameInput.onEndEdit.RemoveListener(HandlePlayerNameEdited);
            if (createRoomButton != null) createRoomButton.onClick.RemoveListener(CreateRoom);
            if (joinRoomButton != null) joinRoomButton.onClick.RemoveListener(JoinRoom);
            if (leaveRoomButton != null) leaveRoomButton.onClick.RemoveListener(LeaveRoom);
            if (readyButton != null) readyButton.onClick.RemoveListener(ToggleReady);
            if (startMatchButton != null) startMatchButton.onClick.RemoveListener(StartMatch);
            if (sendChatButton != null) sendChatButton.onClick.RemoveListener(SendChatMessage);
        }

        public void CreateRoom()
        {
            if (!TryGetNetworkManager(out HideAndSeekNetworkManager manager))
            {
                return;
            }

            SavePlayerName();
            bool started = manager.CreateRoom(8);
            if (started) SetStatus("Создание комнаты...");
        }

        public void JoinRoom()
        {
            if (!TryGetNetworkManager(out HideAndSeekNetworkManager manager))
            {
                return;
            }

            string address = addressInput != null ? addressInput.text : string.Empty;
            SavePlayerName();
            if (manager.JoinRoom(address))
            {
                SetStatus("Подключение...");
            }
        }

        public void LeaveRoom()
        {
            if (TryGetNetworkManager(out HideAndSeekNetworkManager manager))
            {
                manager.StopSession();
                SetStatus("Отключено");
            }
        }

        public void StartMatch()
        {
            MatchRoundCoordinator coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator == null)
            {
                SetStatus("MatchRoundCoordinator не найден в сцене");
                return;
            }

            if (!NetworkServer.active)
            {
                SetStatus("Начать раунд может только хост");
                return;
            }

            if (coordinator.State == NetworkRoundState.Finished)
            {
                coordinator.ServerResetRound();
                SetStatus("Лобби восстановлено. Игрокам нужно снова нажать «Готов».");
                return;
            }

            SetStatus(coordinator.ServerBeginCountdown()
                ? "Проверка готовности завершена"
                : "Нужно минимум 2 игрока и готовность каждого");
        }

        public void ToggleReady()
        {
            RefreshLocalPlayerReferences();
            if (localPlayerInfo != null && localPlayerInfo.isLocalPlayer)
            {
                localPlayerInfo.CmdSetReady(!localPlayerInfo.IsReady);
            }
        }

        public void SendChatMessage()
        {
            RefreshLocalPlayerReferences();
            if (localChat == null || chatInput == null)
            {
                SetStatus("Чат станет доступен после подключения");
                return;
            }

            string message = chatInput.text;
            if (string.IsNullOrWhiteSpace(message))
            {
                return;
            }

            localChat.CmdSendMessage(message);
            chatInput.text = string.Empty;
            chatInput.ActivateInputField();
        }

        private void LoadPlayerName()
        {
            if (playerNameInput == null)
                return;

            string savedName = PlayerPrefs.GetString("player_display_name", "Игрок");
            string safeName = string.IsNullOrWhiteSpace(savedName)
                ? "Игрок"
                : savedName.Trim();

            if (safeName.Length > 20)
                safeName = safeName.Substring(0, 20);

            playerNameInput.SetTextWithoutNotify(safeName);
        }

        private void HandlePlayerNameEdited(string value)
        {
            SavePlayerName();
        }

        private void SavePlayerName()
        {
            if (playerNameInput == null)
            {
                return;
            }

            string value = string.IsNullOrWhiteSpace(playerNameInput.text)
                ? "Игрок"
                : playerNameInput.text.Trim();

            if (value.Length > 20) value = value.Substring(0, 20);
            PlayerPrefs.SetString("player_display_name", value);
            PlayerPrefs.Save();
        }

        private void RefreshPlayerList()
        {
            if (playerListRoot == null || playerRowPrefab == null)
            {
                return;
            }

            foreach (LobbyPlayerRow row in playerRows)
            {
                if (row != null) Destroy(row.gameObject);
            }
            playerRows.Clear();

            int count = 0;
            int readyCount = 0;
            foreach (NetworkIdentity identity in NetworkClient.spawned.Values)
            {
                if (identity == null) continue;
                LobbyPlayerInfo info = identity.GetComponent<LobbyPlayerInfo>();
                if (info == null) continue;

                LobbyPlayerRow row = Instantiate(playerRowPrefab, playerListRoot);
                row.SetData(info.DisplayName, info.IsReady);
                playerRows.Add(row);
                count++;
                if (info.IsReady) readyCount++;
            }

            if (playerCountText != null)
            {
                playerCountText.text = $"Игроки: {count}/8 · готовы: {readyCount}";
            }

            RefreshLocalPlayerReferences();
        }

        private void RefreshLocalPlayerReferences()
        {
            localPlayerInfo = null;
            localChat = null;

            if (!NetworkClient.active || NetworkClient.localPlayer == null)
            {
                return;
            }

            localPlayerInfo = NetworkClient.localPlayer.GetComponent<LobbyPlayerInfo>();
            localChat = NetworkClient.localPlayer.GetComponent<LobbyChatMessage>();
        }

        private void AppendChatMessage(string senderName, string message)
        {
            if (chatHistoryText == null) return;

            chatHistoryLines.Add($"{senderName}: {message}");
            if (chatHistoryLines.Count > MaxVisibleChatMessages)
                chatHistoryLines.RemoveAt(0);

            chatHistoryText.text = string.Join("\n", chatHistoryLines);
        }

        private void HandleRoomDiscovered(DiscoveredLanRoom room)
        {
            if (NetworkClient.active || NetworkServer.active) return;

            if (addressInput != null && string.IsNullOrWhiteSpace(addressInput.text))
                addressInput.text = room.Address;

            SetStatus($"Найдена комната: {room.RoomName} · {room.PlayerCount}/{room.MaximumPlayers} · {room.Address}");
        }

        private void HandleConnected()
        {
            SetStatus("Подключено");
            RefreshPlayerList();
        }

        private void HandleDisconnected()
        {
            SetStatus("Соединение закрыто");
            RefreshPlayerList();
        }

        private void SetStatus(string value)
        {
            if (connectionStatusText != null)
            {
                connectionStatusText.text = value;
            }
        }

        private bool TryGetNetworkManager(out HideAndSeekNetworkManager manager)
        {
            manager = HideAndSeekNetworkManager.Instance;
            if (manager != null) return true;

            SetStatus("В сцене не найден HideAndSeekNetworkManager");
            return false;
        }
    }
}
