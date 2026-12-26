using System;
using System.Collections;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Networking
{
    /// <summary>
    /// Точка управления сетевой сессией. Транспорт (например, KCP) назначается
    /// в Inspector через поле Transport базового NetworkManager.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class HideAndSeekNetworkManager : NetworkManager
    {
        public static HideAndSeekNetworkManager Instance { get; private set; }

        [Header("Настройки комнаты")]
        [SerializeField, Min(2)] private int roomPlayerLimit = 8;
        [SerializeField] private string defaultAddress = "localhost";
        [SerializeField, Range(0, 10)] private int reconnectAttempts = 5;
        [SerializeField, Min(1f)] private float reconnectDelaySeconds = 3f;

        private string lastServerAddress;
        private bool shouldReconnect;
        private Coroutine reconnectRoutine;

        public event Action<int> ServerPlayerCountChanged;
        public event Action<NetworkConnectionToClient> ServerClientConnected;
        public event Action<NetworkConnectionToClient> ServerClientDisconnected;
        public event Action ClientConnected;
        public event Action ClientDisconnected;

        public int ConnectedPlayerCount => NetworkServer.connections.Count;

        public override void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Debug.LogWarning("Обнаружен второй сетевой менеджер. Удаляю дубликат.", this);
                Destroy(gameObject);
                return;
            }

            Instance = this;
            maxConnections = Mathf.Clamp(roomPlayerLimit, 2, 8);
            autoCreatePlayer = true;
            base.Awake();
        }

        public override void OnDestroy()
        {
            if (Instance == this)
            {
                Instance = null;
            }

            base.OnDestroy();
        }

        /// <summary>
        /// Создаёт комнату и запускает хост: сервер и локальный клиент.
        /// </summary>
        public bool CreateRoom(int playerLimit = 8)
        {
            if (NetworkServer.active || NetworkClient.active)
            {
                Debug.LogWarning("Сетевая сессия уже запущена.", this);
                return false;
            }

            shouldReconnect = false;
            maxConnections = Mathf.Clamp(playerLimit, 2, 8);
            networkAddress = defaultAddress;
            StartHost();
            return true;
        }

        /// <summary>
        /// Подключается к хосту по IP-адресу или имени узла.
        /// </summary>
        public bool JoinRoom(string address)
        {
            if (string.IsNullOrWhiteSpace(address))
            {
                Debug.LogWarning("Для подключения необходимо указать IP-адрес.", this);
                return false;
            }

            if (NetworkClient.active || NetworkServer.active)
            {
                Debug.LogWarning("Сначала завершите текущую сетевую сессию.", this);
                return false;
            }

            lastServerAddress = address.Trim();
            networkAddress = lastServerAddress;
            shouldReconnect = true;
            StartClient();
            return true;
        }

        /// <summary>
        /// Останавливает хост, сервер или клиент в зависимости от текущего режима.
        /// </summary>
        public void StopSession()
        {
            shouldReconnect = false;
            if (reconnectRoutine != null)
            {
                StopCoroutine(reconnectRoutine);
                reconnectRoutine = null;
            }
            if (NetworkServer.active && NetworkClient.isConnected)
            {
                StopHost();
                return;
            }

            if (NetworkServer.active)
            {
                StopServer();
                return;
            }

            if (NetworkClient.active)
            {
                StopClient();
            }
        }

        public override void OnStartServer()
        {
            base.OnStartServer();
            ServerPlayerCountChanged?.Invoke(ConnectedPlayerCount);
        }

        public override void OnServerConnect(NetworkConnectionToClient connection)
        {
            base.OnServerConnect(connection);
            ServerClientConnected?.Invoke(connection);
            ServerPlayerCountChanged?.Invoke(ConnectedPlayerCount);
        }

        public override void OnServerDisconnect(NetworkConnectionToClient connection)
        {
            PlayerMatchState leavingPlayer = connection != null && connection.identity != null
                ? connection.identity.GetComponent<PlayerMatchState>()
                : null;
            PlayerMatchRole leavingRole = leavingPlayer != null
                ? leavingPlayer.Role
                : PlayerMatchRole.None;

            base.OnServerDisconnect(connection);
            ServerClientDisconnected?.Invoke(connection);
            ServerPlayerCountChanged?.Invoke(ConnectedPlayerCount);

            if (!NetworkServer.active) return;
            MatchRoundCoordinator coordinator = FindObjectOfType<MatchRoundCoordinator>();
            if (coordinator == null || coordinator.State != NetworkRoundState.Playing) return;

            if (leavingRole == PlayerMatchRole.Seeker)
                coordinator.ServerAbortRound();
            else
                coordinator.ServerCheckWinConditions();
        }

        public override void OnClientConnect()
        {
            base.OnClientConnect();
            ClientConnected?.Invoke();
        }

        public override void OnClientDisconnect()
        {
            base.OnClientDisconnect();
            ClientDisconnected?.Invoke();

            if (shouldReconnect && reconnectAttempts > 0 && reconnectRoutine == null)
                reconnectRoutine = StartCoroutine(ReconnectClient());
        }

        private IEnumerator ReconnectClient()
        {
            for (int attempt = 1; attempt <= reconnectAttempts; attempt++)
            {
                if (!shouldReconnect) break;
                yield return new WaitForSecondsRealtime(reconnectDelaySeconds);
                if (!shouldReconnect) break;

                networkAddress = lastServerAddress;
                StartClient();

                float waitedSeconds = 0f;
                while (shouldReconnect && NetworkClient.active &&
                       !NetworkClient.isConnected && waitedSeconds < 8f)
                {
                    yield return new WaitForSecondsRealtime(0.5f);
                    waitedSeconds += 0.5f;
                }

                if (NetworkClient.isConnected) break;
                if (NetworkClient.active) StopClient();
            }

            reconnectRoutine = null;
        }
    }
}
