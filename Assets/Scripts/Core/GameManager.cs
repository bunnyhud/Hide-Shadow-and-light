using System;
using UnityEngine;

namespace HideAndSeek.Core
{
    /// <summary>
    /// Управляет жизненным циклом матча и сообщает системам об изменении состояния.
    /// Сетевые команды должны вызывать эти методы только на авторитетной стороне.
    /// </summary>
    public sealed class GameManager : MonoBehaviour
    {
        public static GameManager Instance { get; private set; }

        [SerializeField] private GameConfig gameConfig;
        [SerializeField] private GameState initialState = GameState.Menu;

        public GameState CurrentState { get; private set; }
        public RoundResult LastRoundResult { get; private set; } = RoundResult.None;
        public float RoundTimeRemaining { get; private set; }

        public event Action<GameState, GameState> StateChanged;
        public event Action<float> RoundTimerChanged;
        public event Action<RoundResult> RoundEnded;

        private bool isInitialized;

        private void Awake()
        {
            if (Instance != null && Instance != this)
            {
                Debug.LogWarning("Обнаружен второй GameManager. Удаляю дубликат.", this);
                Destroy(gameObject);
                return;
            }

            Instance = this;
            CurrentState = initialState;
            isInitialized = true;
        }

        private void OnDestroy()
        {
            if (Instance == this)
            {
                Instance = null;
            }
        }

        private void Update()
        {
            if (CurrentState != GameState.Playing)
            {
                return;
            }

            UpdateRoundTimer();
        }

        /// <summary>
        /// Переводит игру в лобби.
        /// </summary>
        public bool OpenLobby()
        {
            return TryChangeState(GameState.Lobby);
        }

        /// <summary>
        /// Запускает раунд. Вызывается после проверки готовности игроков и карты.
        /// </summary>
        public bool StartRound()
        {
            if (CurrentState != GameState.Lobby)
            {
                return false;
            }

            if (gameConfig == null)
            {
                Debug.LogError("GameManager: не назначен GameConfig.", this);
                return false;
            }

            LastRoundResult = RoundResult.None;
            RoundTimeRemaining = gameConfig.RoundDurationSeconds;
            bool changed = TryChangeState(GameState.Playing);

            if (changed)
            {
                RoundTimerChanged?.Invoke(RoundTimeRemaining);
            }

            return changed;
        }

        /// <summary>
        /// Завершает текущий раунд с указанным результатом.
        /// </summary>
        public bool EndRound(RoundResult result)
        {
            if (CurrentState != GameState.Playing || result == RoundResult.None)
            {
                return false;
            }

            LastRoundResult = result;

            if (!TryChangeState(GameState.Ended))
            {
                LastRoundResult = RoundResult.None;
                return false;
            }

            RoundEnded?.Invoke(result);
            return true;
        }

        /// <summary>
        /// Возвращает игроков из итогового экрана в лобби.
        /// </summary>
        public bool ReturnToLobby()
        {
            if (CurrentState != GameState.Ended)
            {
                return false;
            }

            LastRoundResult = RoundResult.None;
            RoundTimeRemaining = 0f;
            return TryChangeState(GameState.Lobby);
        }

        /// <summary>
        /// Возвращает игру в главное меню.
        /// </summary>
        public bool ReturnToMenu()
        {
            if (CurrentState == GameState.Playing)
            {
                return false;
            }

            LastRoundResult = RoundResult.None;
            RoundTimeRemaining = 0f;
            return TryChangeState(GameState.Menu);
        }

        /// <summary>
        /// Принудительно завершает матч при отключении хоста или ошибке комнаты.
        /// </summary>
        public bool AbortMatch()
        {
            if (CurrentState == GameState.Menu)
            {
                return false;
            }

            LastRoundResult = RoundResult.None;
            RoundTimeRemaining = 0f;
            return TryChangeState(GameState.Menu);
        }

        private void UpdateRoundTimer()
        {
            if (RoundTimeRemaining <= 0f)
            {
                EndRound(RoundResult.HidersWon);
                return;
            }

            RoundTimeRemaining = Mathf.Max(0f, RoundTimeRemaining - Time.deltaTime);
            RoundTimerChanged?.Invoke(RoundTimeRemaining);

            if (RoundTimeRemaining <= 0f)
            {
                EndRound(RoundResult.HidersWon);
            }
        }

        private bool TryChangeState(GameState nextState)
        {
            if (!isInitialized || CurrentState == nextState)
            {
                return false;
            }

            GameState previousState = CurrentState;

            if (!IsTransitionAllowed(previousState, nextState))
            {
                Debug.LogWarning(
                    $"Недопустимый переход состояния: {previousState} -> {nextState}.",
                    this
                );
                return false;
            }

            CurrentState = nextState;
            StateChanged?.Invoke(previousState, nextState);
            return true;
        }

        private static bool IsTransitionAllowed(GameState from, GameState to)
        {
            switch (from)
            {
                case GameState.Menu:
                    return to == GameState.Lobby;

                case GameState.Lobby:
                    return to == GameState.Menu ||
                           to == GameState.Playing;

                case GameState.Playing:
                    return to == GameState.Ended;

                case GameState.Ended:
                    return to == GameState.Lobby ||
                           to == GameState.Menu;

                default:
                    return false;
            }
        }
    }
}
