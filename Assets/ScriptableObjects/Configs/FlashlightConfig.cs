using UnityEngine;

namespace HideAndSeek.Player
{
    /// <summary>
    /// Настройки яркости, дальности и расхода заряда фонаря.
    /// </summary>
    [CreateAssetMenu(
        fileName = "FlashlightConfig",
        menuName = "HideAndSeek/Configs/Flashlight"
    )]
    public sealed class FlashlightConfig : ScriptableObject
    {
        [Header("Батарея")]
        [SerializeField, Min(1f)] private float batteryCapacitySeconds = 180f;
        [SerializeField, Min(0f)] private float rechargePerSecond = 12f;

        [Header("Широкий луч")]
        [SerializeField, Min(0f)] private float wideIntensity = 2.2f;
        [SerializeField, Min(0f)] private float wideRange = 18f;
        [SerializeField, Range(1f, 179f)] private float wideAngle = 65f;
        [SerializeField, Min(0f)] private float wideDrainMultiplier = 1f;

        [Header("Сфокусированный луч")]
        [SerializeField, Min(0f)] private float focusedIntensity = 3.4f;
        [SerializeField, Min(0f)] private float focusedRange = 28f;
        [SerializeField, Range(1f, 179f)] private float focusedAngle = 28f;
        [SerializeField, Min(0f)] private float focusedDrainMultiplier = 1.7f;

        public float BatteryCapacitySeconds => batteryCapacitySeconds;
        public float RechargePerSecond => rechargePerSecond;
        public float WideIntensity => wideIntensity;
        public float WideRange => wideRange;
        public float WideAngle => wideAngle;
        public float WideDrainMultiplier => wideDrainMultiplier;
        public float FocusedIntensity => focusedIntensity;
        public float FocusedRange => focusedRange;
        public float FocusedAngle => focusedAngle;
        public float FocusedDrainMultiplier => focusedDrainMultiplier;

        private void OnValidate()
        {
            batteryCapacitySeconds = Mathf.Max(1f, batteryCapacitySeconds);
            rechargePerSecond = Mathf.Max(0f, rechargePerSecond);
            wideAngle = Mathf.Clamp(wideAngle, 1f, 179f);
            focusedAngle = Mathf.Clamp(focusedAngle, 1f, 179f);
        }
    }
}
