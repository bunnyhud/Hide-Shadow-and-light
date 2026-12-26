using System;
using HideAndSeek.Input;
using HideAndSeek.Networking;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Player
{
    /// <summary>
    /// Локальное FPS-управление персонажем. Сетевая синхронизация положения
    /// настраивается отдельным Mirror NetworkTransform в Player Prefab.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public sealed class PlayerController : NetworkBehaviour
    {
        [Header("Ссылки")]
        [SerializeField] private Transform cameraPivot;
        [SerializeField] private InputSettings inputSettings;
        [SerializeField] private KeyboardMouseInputReader keyboardInput;
        [SerializeField] private TouchInputReader touchInput;
        [SerializeField] private PlayerMovementConfig movementConfig;

        public event Action<float, Vector3> NoiseProduced;
        public event Action InteractRequested;
        public event Action FlashlightToggleRequested;

        public float CurrentNoise { get; private set; }
        public bool IsCrouching { get; private set; }
        public bool IsRunning { get; private set; }

        private CharacterController characterController;
        private float verticalVelocity;
        private float cameraPitch;
        private float currentHeight;
        private float noiseEmissionTimer;
        private bool hasAuthorityStarted;

        private void Awake()
        {
            characterController = GetComponent<CharacterController>();

            if (keyboardInput != null)
                keyboardInput.enabled = false;
        }

        public override void OnStartAuthority()
        {
            base.OnStartAuthority();
            hasAuthorityStarted = true;
            currentHeight = characterController.height;

            if (keyboardInput != null)
            {
                keyboardInput.enabled = true;
            }
        }

        public override void OnStopAuthority()
        {
            hasAuthorityStarted = false;

            if (keyboardInput != null)
            {
                keyboardInput.enabled = false;
            }

            if (touchInput != null)
            {
                touchInput.ResetInput();
            }

            base.OnStopAuthority();
        }

        private void Update()
        {
            if (!hasAuthorityStarted || !isLocalPlayer ||
                movementConfig == null || inputSettings == null)
            {
                return;
            }

            ReadInput(out Vector2 move, out Vector2 look,
                out bool runHeld, out bool crouchHeld);

            ApplyLook(look);
            PlayerMatchState matchState = GetComponent<PlayerMatchState>();
            if (matchState != null && (matchState.IsCaught || matchState.IsEscaped))
            {
                ApplyMovement(Vector2.zero, false, false);
                return;
            }

            if (matchState != null && matchState.Role == PlayerMatchRole.Seeker &&
                !matchState.IsSeekerReleased)
            {
                ApplyMovement(Vector2.zero, false, false);
                return;
            }

            if (matchState != null && matchState.IsHidden)
            {
                ApplyMovement(Vector2.zero, false, false);
                HandleActions();
                return;
            }

            ApplyMovement(move, runHeld, crouchHeld);
            HandleActions();
        }

        private void ReadInput(
            out Vector2 move,
            out Vector2 look,
            out bool runHeld,
            out bool crouchHeld)
        {
            if (inputSettings.ControlMode == InputControlMode.KeyboardAndMouse)
            {
                move = keyboardInput != null ? keyboardInput.Move : Vector2.zero;
                look = keyboardInput != null ? keyboardInput.Look : Vector2.zero;
                runHeld = keyboardInput != null && keyboardInput.RunHeld;
                crouchHeld = keyboardInput != null && keyboardInput.CrouchHeld;
                return;
            }

            move = touchInput != null ? touchInput.Move : Vector2.zero;
            look = touchInput != null ? touchInput.Look : Vector2.zero;
            runHeld = touchInput != null && touchInput.RunHeld;
            crouchHeld = touchInput != null && touchInput.CrouchHeld;
        }

        private void ApplyLook(Vector2 lookInput)
        {
            float sensitivity = inputSettings.ControlMode == InputControlMode.Touch
                ? movementConfig.TouchLookSensitivity * Time.deltaTime
                : 1f;

            transform.Rotate(Vector3.up * (lookInput.x * sensitivity));

            cameraPitch = Mathf.Clamp(
                cameraPitch - lookInput.y * sensitivity,
                -movementConfig.VerticalLookLimit,
                movementConfig.VerticalLookLimit
            );

            if (cameraPivot != null)
            {
                cameraPivot.localRotation = Quaternion.Euler(cameraPitch, 0f, 0f);
            }
        }

        private void ApplyMovement(Vector2 moveInput, bool runHeld, bool crouchHeld)
        {
            IsCrouching = crouchHeld;
            IsRunning = runHeld && !IsCrouching && moveInput.sqrMagnitude > 0.01f;

            float targetHeight = IsCrouching
                ? movementConfig.CrouchingHeight
                : movementConfig.StandingHeight;

            currentHeight = Mathf.MoveTowards(
                currentHeight,
                targetHeight,
                movementConfig.CrouchTransitionSpeed * Time.deltaTime
            );

            characterController.height = currentHeight;
            characterController.center = new Vector3(
                characterController.center.x,
                currentHeight * 0.5f,
                characterController.center.z
            );

            float speed = IsCrouching
                ? movementConfig.CrouchSpeed
                : IsRunning ? movementConfig.RunSpeed : movementConfig.WalkSpeed;

            Vector3 direction = transform.right * moveInput.x +
                                transform.forward * moveInput.y;

            if (characterController.isGrounded && verticalVelocity < 0f)
            {
                verticalVelocity = -2f;
            }

            verticalVelocity -= movementConfig.Gravity * Time.deltaTime;

            Vector3 velocity = direction * speed;
            velocity.y = verticalVelocity;
            characterController.Move(velocity * Time.deltaTime);

            UpdateNoise(moveInput);
        }

        private void UpdateNoise(Vector2 moveInput)
        {
            if (moveInput.sqrMagnitude <= 0.01f)
            {
                CurrentNoise = 0f;
                noiseEmissionTimer = 0f;
                return;
            }

            CurrentNoise = IsCrouching
                ? movementConfig.CrouchNoise
                : IsRunning ? movementConfig.RunNoise : movementConfig.WalkNoise;

            noiseEmissionTimer -= Time.deltaTime;

            if (noiseEmissionTimer > 0f)
            {
                return;
            }

            noiseEmissionTimer = IsRunning ? 0.22f : IsCrouching ? 0.65f : 0.38f;
            NoiseProduced?.Invoke(CurrentNoise, transform.position);
        }

        private void HandleActions()
        {
            if (inputSettings.ControlMode == InputControlMode.KeyboardAndMouse)
            {
                if (keyboardInput != null && keyboardInput.InteractPressed)
                {
                    InteractRequested?.Invoke();
                }

                if (keyboardInput != null && keyboardInput.FlashlightPressed)
                {
                    FlashlightToggleRequested?.Invoke();
                }

                return;
            }

            if (touchInput != null && touchInput.ConsumeInteract())
            {
                InteractRequested?.Invoke();
            }

            if (touchInput != null && touchInput.ConsumeFlashlight())
            {
                FlashlightToggleRequested?.Invoke();
            }
        }
    }
}
