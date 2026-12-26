using UnityEngine;

namespace HideAndSeek.Player
{
    /// <summary>
    /// Параметры движения игрока, настраиваемые без изменения кода.
    /// </summary>
    [CreateAssetMenu(
        fileName = "PlayerMovementConfig",
        menuName = "HideAndSeek/Configs/Player Movement"
    )]
    public sealed class PlayerMovementConfig : ScriptableObject
    {
        [Header("Скорость")]
        [SerializeField, Min(0.1f)] private float walkSpeed = 3.2f;
        [SerializeField, Min(0.1f)] private float runSpeed = 5.2f;
        [SerializeField, Min(0.1f)] private float crouchSpeed = 1.6f;

        [Header("Обзор")]
        [SerializeField, Min(0.1f)] private float touchLookSensitivity = 120f;
        [SerializeField, Range(20f, 85f)] private float verticalLookLimit = 80f;

        [Header("Персонаж")]
        [SerializeField, Min(0.5f)] private float standingHeight = 1.8f;
        [SerializeField, Min(0.5f)] private float crouchingHeight = 1.1f;
        [SerializeField, Min(0.1f)] private float crouchTransitionSpeed = 8f;
        [SerializeField, Min(0f)] private float gravity = 22f;

        [Header("Шум движения")]
        [SerializeField, Min(0f)] private float walkNoise = 0.35f;
        [SerializeField, Min(0f)] private float runNoise = 1f;
        [SerializeField, Min(0f)] private float crouchNoise = 0.12f;

        public float WalkSpeed => walkSpeed;
        public float RunSpeed => runSpeed;
        public float CrouchSpeed => crouchSpeed;
        public float TouchLookSensitivity => touchLookSensitivity;
        public float VerticalLookLimit => verticalLookLimit;
        public float StandingHeight => standingHeight;
        public float CrouchingHeight => crouchingHeight;
        public float CrouchTransitionSpeed => crouchTransitionSpeed;
        public float Gravity => gravity;
        public float WalkNoise => walkNoise;
        public float RunNoise => runNoise;
        public float CrouchNoise => crouchNoise;

        private void OnValidate()
        {
            standingHeight = Mathf.Max(0.5f, standingHeight);
            crouchingHeight = Mathf.Clamp(crouchingHeight, 0.5f, standingHeight);
            verticalLookLimit = Mathf.Clamp(verticalLookLimit, 20f, 85f);
        }
    }
}
