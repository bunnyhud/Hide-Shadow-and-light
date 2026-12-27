using UnityEngine;

namespace HideAndSeek.Core
{
    [DisallowMultipleComponent]
    public sealed class MobileRuntimeTuning : MonoBehaviour
    {
        [SerializeField, Range(30, 120)] private int targetFrameRate = 60;

        private int previousSleepTimeout;
        private int previousTargetFrameRate;
        private int previousVSyncCount;
        private bool settingsApplied;

        private void OnEnable()
        {
            previousSleepTimeout = Screen.sleepTimeout;
            previousTargetFrameRate = Application.targetFrameRate;
            previousVSyncCount = QualitySettings.vSyncCount;

            Application.targetFrameRate = Mathf.Clamp(targetFrameRate, 30, 120);
            QualitySettings.vSyncCount = 0;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            settingsApplied = true;
        }

        private void OnDisable()
        {
            if (!settingsApplied)
                return;

            Screen.sleepTimeout = previousSleepTimeout;
            Application.targetFrameRate = previousTargetFrameRate;
            QualitySettings.vSyncCount = previousVSyncCount;
            settingsApplied = false;
        }
    }
}