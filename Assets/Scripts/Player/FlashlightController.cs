using System;
using HideAndSeek.Input;
using Mirror;
using UnityEngine;

namespace HideAndSeek.Player
{
    /// <summary>
    /// Сетевой фонарик: состояние и заряд подтверждаются сервером,
    /// а визуальный свет отображается на каждом клиенте.
    /// </summary>
    public sealed class FlashlightController : NetworkBehaviour
    {
        [Header("Ссылки")]
        [SerializeField] private Light flashlightLight;
        [SerializeField] private InputSettings inputSettings;
        [SerializeField] private KeyboardMouseInputReader keyboardInput;
        [SerializeField] private TouchInputReader touchInput;
        [SerializeField] private FlashlightConfig flashlightConfig;

        [SyncVar(hook = nameof(OnModeChanged))]
        private FlashlightMode currentMode = FlashlightMode.Off;

        [SyncVar(hook = nameof(OnBatteryChanged))]
        private float batterySeconds;

        public FlashlightMode CurrentMode => currentMode;
        public float BatterySeconds => batterySeconds;
        public float BatteryNormalized => flashlightConfig == null
            ? 0f
            : Mathf.Clamp01(batterySeconds / flashlightConfig.BatteryCapacitySeconds);

        public event Action<FlashlightMode> ModeChanged;
        public event Action<float, float> BatteryChanged;

        private void Start()
        {
            if (isServer && flashlightConfig != null)
            {
                batterySeconds = flashlightConfig.BatteryCapacitySeconds;
            }

            ApplyLightSettings();
        }

        private void Update()
        {
            if (isLocalPlayer)
            {
                ReadToggleInput();
            }

            if (!isServer || flashlightConfig == null ||
                currentMode == FlashlightMode.Off)
            {
                return;
            }

            float drainMultiplier = currentMode == FlashlightMode.Focused
                ? flashlightConfig.FocusedDrainMultiplier
                : flashlightConfig.WideDrainMultiplier;

            batterySeconds = Mathf.Max(
                0f,
                batterySeconds - Time.deltaTime * drainMultiplier
            );

            if (batterySeconds <= 0f)
            {
                currentMode = FlashlightMode.Off;
            }
        }

        /// <summary>
        /// Переключает фонарь между выключенным и широким режимом.
        /// </summary>
        public void ToggleFlashlight()
        {
            if (!isLocalPlayer)
            {
                return;
            }

            CmdToggleFlashlight();
        }

        /// <summary>
        /// Переключает широкий и сфокусированный луч.
        /// </summary>
        public void SwitchBeamMode()
        {
            if (!isLocalPlayer)
            {
                return;
            }

            CmdSwitchBeamMode();
        }

        /// <summary>
        /// Пополняет батарею. Вызывать только серверной системой подбора предметов.
        /// </summary>
        [Server]
        public void Recharge(float seconds)
        {
            if (flashlightConfig == null || seconds <= 0f)
            {
                return;
            }

            batterySeconds = Mathf.Clamp(
                batterySeconds + seconds,
                0f,
                flashlightConfig.BatteryCapacitySeconds
            );
        }

        [Command]
        private void CmdToggleFlashlight()
        {
            if (flashlightConfig == null || batterySeconds <= 0f)
            {
                currentMode = FlashlightMode.Off;
                return;
            }

            currentMode = currentMode == FlashlightMode.Off
                ? FlashlightMode.Wide
                : FlashlightMode.Off;
        }

        [Command]
        private void CmdSwitchBeamMode()
        {
            if (currentMode == FlashlightMode.Off || batterySeconds <= 0f)
            {
                return;
            }

            currentMode = currentMode == FlashlightMode.Wide
                ? FlashlightMode.Focused
                : FlashlightMode.Wide;
        }

        private void ReadToggleInput()
        {
            if (inputSettings == null)
            {
                return;
            }

            if (inputSettings.ControlMode == InputControlMode.KeyboardAndMouse)
            {
                if (keyboardInput != null && keyboardInput.FlashlightPressed)
                {
                    ToggleFlashlight();
                }

                return;
            }

            if (touchInput != null && touchInput.ConsumeFlashlight())
            {
                ToggleFlashlight();
            }
        }

        private void OnModeChanged(FlashlightMode oldMode, FlashlightMode newMode)
        {
            ApplyLightSettings();
            ModeChanged?.Invoke(newMode);
        }

        private void OnBatteryChanged(float oldValue, float newValue)
        {
            float capacity = flashlightConfig != null
                ? flashlightConfig.BatteryCapacitySeconds
                : 1f;

            BatteryChanged?.Invoke(newValue, capacity);
        }

        private void ApplyLightSettings()
        {
            if (flashlightLight == null || flashlightConfig == null)
            {
                return;
            }

            flashlightLight.enabled = currentMode != FlashlightMode.Off;

            if (currentMode == FlashlightMode.Wide)
            {
                flashlightLight.intensity = flashlightConfig.WideIntensity;
                flashlightLight.range = flashlightConfig.WideRange;
                flashlightLight.spotAngle = flashlightConfig.WideAngle;
            }
            else if (currentMode == FlashlightMode.Focused)
            {
                flashlightLight.intensity = flashlightConfig.FocusedIntensity;
                flashlightLight.range = flashlightConfig.FocusedRange;
                flashlightLight.spotAngle = flashlightConfig.FocusedAngle;
            }
        }
    }
}
