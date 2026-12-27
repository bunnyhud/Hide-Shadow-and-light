#!/usr/bin/env python3
"""Проверяет базовую структуру Unity-проекта до запуска Unity Builder."""

from __future__ import annotations

import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
REQUIRED_FILES = (
    "ProjectSettings/ProjectVersion.txt",
    "Assets/Plugins/Android/AndroidManifest.xml",
    "Packages/manifest.json",
    "Assets/Scripts/Core/GameManager.cs",
    "Assets/Scripts/Core/MobileRuntimeTuning.cs",
    "Assets/Scripts/Audio/ProceduralAmbience.cs",
    "Assets/Scripts/Audio/NetworkFootstepAudio.cs",
    "Assets/Scripts/Networking/HideAndSeekNetworkManager.cs",
    "Assets/Scripts/Networking/PlayerMatchRole.cs",
    "Assets/Scripts/Networking/PlayerMatchState.cs",
    "Assets/Scripts/Networking/MatchRoundCoordinator.cs",
    "Assets/Scripts/Networking/MatchInteractionController.cs",
    "Assets/Scripts/Networking/HideableSpot.cs",
    "Assets/Scripts/Networking/RoundExit.cs",
    "Assets/Scripts/Networking/NetworkMapController.cs",
    "Assets/Scripts/Networking/NoisePingBroadcaster.cs",
    "Assets/Scripts/Networking/LanRoomDiscovery.cs",
    "Assets/Scripts/Player/PlayerController.cs",
    "Assets/Scripts/Player/PlayerVisualController.cs",
    "Assets/Scripts/Player/PlayerVisualMotion.cs",
    "Assets/Scripts/Player/FlashlightController.cs",
    "Assets/Scripts/UI/LobbyUIController.cs",
    "Assets/Scripts/UI/GameSettingsController.cs",
    "Assets/Scripts/UI/TouchStickUI.cs",
    "Assets/Scripts/Input/KeyboardMouseInputReader.cs",
    "Assets/Scripts/UI/TouchActionButton.cs",
    "Assets/Scripts/UI/TouchHudBinder.cs",
    "Assets/Scripts/UI/MatchHudPresenter.cs",
    "Assets/Scripts/UI/LobbyPanelVisibility.cs",
    "Assets/Scripts/Map/MapCatalog.cs",
    "Assets/Scripts/Map/MapGenerator.cs",
    "Assets/Scripts/Player/LocalPlayerCamera.cs",
    "Assets/Editor/StarterProjectGenerator.cs",
    "Assets/Editor/LobbyUiGenerator.cs",
)
REQUIRED_PACKAGES = (
    "com.unity.inputsystem",
    "com.unity.render-pipelines.universal",
    "com.mirrornetworking.mirror",
    "com.unity.textmeshpro",
)


def main() -> int:
    missing = [path for path in REQUIRED_FILES if not (ROOT / path).is_file()]
    if missing:
        print("ОШИБКА: отсутствуют обязательные файлы:")
        for path in missing:
            print(f"  - {path}")
        return 1

    try:
        manifest = json.loads((ROOT / "Packages/manifest.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as error:
        print(f"ОШИБКА: не удалось прочитать Packages/manifest.json: {error}")
        return 1

    dependencies = manifest.get("dependencies")
    if not isinstance(dependencies, dict):
        print("ОШИБКА: в manifest.json отсутствует объект dependencies.")
        return 1

    missing_packages = [name for name in REQUIRED_PACKAGES if name not in dependencies]
    if missing_packages:
        print("ОШИБКА: отсутствуют обязательные пакеты:")
        for name in missing_packages:
            print(f"  - {name}")
        return 1

    android_manifest = (ROOT / "Assets/Plugins/Android/AndroidManifest.xml").read_text(encoding="utf-8")
    required_permissions = (
        "android.permission.INTERNET",
        "android.permission.ACCESS_WIFI_STATE",
        "android.permission.CHANGE_WIFI_MULTICAST_STATE",
        "android.permission.ACCESS_NETWORK_STATE",
    )
    missing_permissions = [permission for permission in required_permissions if permission not in android_manifest]
    if missing_permissions:
        print("ОШИБКА: в AndroidManifest.xml отсутствуют разрешения:")
        for permission in missing_permissions:
            print(f"  - {permission}")
        return 1

    lan_discovery = (ROOT / "Assets/Scripts/Networking/LanRoomDiscovery.cs").read_text(encoding="utf-8")
    if "ClearDiscoveredRooms();" not in lan_discovery or "private void ClearDiscoveredRooms()" not in lan_discovery:
        print("ОШИБКА: LAN discovery должен очищать устаревшие комнаты при паузе приложения.")
        return 1

    touch_stick = (ROOT / "Assets/Scripts/UI/TouchStickUI.cs").read_text(encoding="utf-8")
    required_touch_lifecycle = (
        "private void OnApplicationFocus(bool hasFocus)",
        "private void OnApplicationPause(bool isPaused)",
        "ResetStick();",
    )
    missing_touch_lifecycle = [
        marker for marker in required_touch_lifecycle if marker not in touch_stick
    ]
    if missing_touch_lifecycle:
        print("ОШИБКА: TouchStickUI должен сбрасывать ввод при потере фокуса и паузе.")
        return 1

    keyboard_reader = (ROOT / "Assets/Scripts/Input/KeyboardMouseInputReader.cs").read_text(encoding="utf-8")
    required_keyboard_lifecycle = (
        "private void OnApplicationFocus(bool hasFocus)",
        "private void OnApplicationPause(bool isPaused)",
        "ReleaseCursor();",
        "ResetInput();",
    )
    missing_keyboard_lifecycle = [
        marker for marker in required_keyboard_lifecycle if marker not in keyboard_reader
    ]
    if missing_keyboard_lifecycle:
        print("ОШИБКА: KeyboardMouseInputReader должен освобождать курсор и сбрасывать ввод при паузе.")
        return 1

    version_file = ROOT / "ProjectSettings/ProjectVersion.txt"
    version_text = version_file.read_text(encoding="utf-8")
    if "m_EditorVersion: 2022.3." not in version_text:
        print("ОШИБКА: ожидается Unity 2022.3 LTS в ProjectVersion.txt.")
        return 1

    print("Проверка структуры пройдена.")
    print(f"Проверено обязательных файлов: {len(REQUIRED_FILES)}")
    print(f"Проверено обязательных пакетов: {len(REQUIRED_PACKAGES)}")
    print("Примечание: это структурная проверка, она не заменяет компиляцию в Unity.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
