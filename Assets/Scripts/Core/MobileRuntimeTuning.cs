using UnityEngine;

namespace HideAndSeek.Core
{
    [DisallowMultipleComponent]
    public sealed class MobileRuntimeTuning : MonoBehaviour
    {
        [SerializeField, Range(30, 120)] private int targetFrameRate = 60;

        private int previousSleepTimeout;

        private void Awake()
        {
            previousSleepTimeout = Screen.sleepTimeout;
            Application.targetFrameRate = targetFrameRate;
            QualitySettings.vSyncCount = 0;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
        }

        private void OnDestroy()
        {
            Screen.sleepTimeout = previousSleepTimeout;
        }
    }
}