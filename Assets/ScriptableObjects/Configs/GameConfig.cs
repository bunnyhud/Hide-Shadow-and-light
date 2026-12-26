using UnityEngine;

namespace HideAndSeek.Core
{
    /// <summary>
    /// Настройки игрового раунда, вынесенные в ScriptableObject.
    /// </summary>
    [CreateAssetMenu(
        fileName = "GameConfig",
        menuName = "HideAndSeek/Configs/Game"
    )]
    public sealed class GameConfig : ScriptableObject
    {
        [SerializeField, Min(1)] private int minimumPlayers = 2;
        [SerializeField, Range(2, 8)] private int maximumPlayers = 8;
        [SerializeField, Min(1f)] private float roundDurationSeconds = 300f;
        [SerializeField, Min(0f)] private float lobbyCountdownSeconds = 10f;

        public int MinimumPlayers => minimumPlayers;
        public int MaximumPlayers => maximumPlayers;
        public float RoundDurationSeconds => roundDurationSeconds;
        public float LobbyCountdownSeconds => lobbyCountdownSeconds;

        private void OnValidate()
        {
            minimumPlayers = Mathf.Clamp(minimumPlayers, 2, 8);
            maximumPlayers = Mathf.Clamp(maximumPlayers, minimumPlayers, 8);
            roundDurationSeconds = Mathf.Max(1f, roundDurationSeconds);
            lobbyCountdownSeconds = Mathf.Max(0f, lobbyCountdownSeconds);
        }
    }
}
