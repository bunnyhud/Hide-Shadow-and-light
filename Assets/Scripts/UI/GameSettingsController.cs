using HideAndSeek.Input;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace HideAndSeek.UI
{
    [DisallowMultipleComponent]
    public sealed class GameSettingsController : MonoBehaviour
    {
        [SerializeField] private InputSettings inputSettings;
        [SerializeField] private Slider sensitivitySlider;
        [SerializeField] private Toggle invertMouseYToggle;
        [SerializeField] private Button lowQualityButton;
        [SerializeField] private Button mediumQualityButton;
        [SerializeField] private Button highQualityButton;
        [SerializeField] private TMP_Text qualityStatusText;
        [SerializeField] private GameObject settingsPanel;
        [SerializeField] private Button openSettingsButton;
        [SerializeField] private Button closeSettingsButton;

        private void Start()
        {
            if (settingsPanel != null) settingsPanel.SetActive(false);
            if (openSettingsButton != null)
                openSettingsButton.onClick.AddListener(OpenSettings);
            if (closeSettingsButton != null)
                closeSettingsButton.onClick.AddListener(CloseSettings);

            int savedQuality = PlayerPrefs.GetInt(
                "hide_and_seek.quality_level",
                QualitySettings.GetQualityLevel());
            if (QualitySettings.names.Length > 0)
                QualitySettings.SetQualityLevel(
                    Mathf.Clamp(savedQuality, 0, QualitySettings.names.Length - 1),
                    true);

            if (sensitivitySlider != null)
            {
                sensitivitySlider.minValue = 0.1f;
                sensitivitySlider.maxValue = 3f;
                sensitivitySlider.SetValueWithoutNotify(
                    inputSettings != null ? inputSettings.MouseSensitivity : 1f);
                sensitivitySlider.onValueChanged.AddListener(SetMouseSensitivity);
            }

            if (invertMouseYToggle != null)
            {
                invertMouseYToggle.SetIsOnWithoutNotify(
                    inputSettings != null && inputSettings.InvertMouseY);
                invertMouseYToggle.onValueChanged.AddListener(SetInvertMouseY);
            }

            if (lowQualityButton != null)
                lowQualityButton.onClick.AddListener(SetLowQuality);
            if (mediumQualityButton != null)
                mediumQualityButton.onClick.AddListener(SetMediumQuality);
            if (highQualityButton != null)
                highQualityButton.onClick.AddListener(SetHighQuality);

            RefreshQualityLabel();
        }

        private void Update()
        {
            if (settingsPanel == null || !settingsPanel.activeSelf)
                return;

            if (Input.GetKeyDown(KeyCode.Escape))
                CloseSettings();
        }

        private void OnDestroy()
        {
            if (openSettingsButton != null)
                openSettingsButton.onClick.RemoveListener(OpenSettings);
            if (closeSettingsButton != null)
                closeSettingsButton.onClick.RemoveListener(CloseSettings);
            if (sensitivitySlider != null)
                sensitivitySlider.onValueChanged.RemoveListener(SetMouseSensitivity);
            if (invertMouseYToggle != null)
                invertMouseYToggle.onValueChanged.RemoveListener(SetInvertMouseY);
            if (lowQualityButton != null)
                lowQualityButton.onClick.RemoveListener(SetLowQuality);
            if (mediumQualityButton != null)
                mediumQualityButton.onClick.RemoveListener(SetMediumQuality);
            if (highQualityButton != null)
                highQualityButton.onClick.RemoveListener(SetHighQuality);
        }

        private void OpenSettings()
        {
            if (settingsPanel != null) settingsPanel.SetActive(true);
        }

        private void CloseSettings()
        {
            if (settingsPanel != null) settingsPanel.SetActive(false);
        }

        private void SetMouseSensitivity(float value)
        {
            if (inputSettings != null) inputSettings.SetMouseSensitivity(value);
        }

        private void SetInvertMouseY(bool value)
        {
            if (inputSettings != null) inputSettings.SetInvertMouseY(value);
        }

        public void SetLowQuality()
        {
            ApplyQuality(0);
        }

        public void SetMediumQuality()
        {
            ApplyQuality(Mathf.Min(1, QualitySettings.names.Length - 1));
        }

        public void SetHighQuality()
        {
            ApplyQuality(QualitySettings.names.Length - 1);
        }

        private void ApplyQuality(int index)
        {
            int qualityCount = QualitySettings.names.Length;
            if (qualityCount == 0) return;

            int safeIndex = Mathf.Clamp(index, 0, qualityCount - 1);
            QualitySettings.SetQualityLevel(safeIndex, true);
            PlayerPrefs.SetInt("hide_and_seek.quality_level", safeIndex);
            PlayerPrefs.Save();
            RefreshQualityLabel();
        }

        private void RefreshQualityLabel()
        {
            if (qualityStatusText == null) return;

            string[] qualityNames = QualitySettings.names;
            int index = QualitySettings.GetQualityLevel();
            string qualityName = qualityNames.Length > 0
                ? qualityNames[Mathf.Clamp(index, 0, qualityNames.Length - 1)]
                : "По умолчанию";
            qualityStatusText.text = $"Графика: {qualityName}";
        }
    }
}