# Состояние проекта «Прятки 3D»

Документ фиксирует фактическую готовность ветки `feature/unity-foundation`. Наличие исходного файла не означает, что соответствующая игровая функция уже проверена в собранной игре.

## Среда

- Unity Editor: 2022.3 LTS (версия проекта зафиксирована в ProjectVersion.txt).
- Платформа: Android; Android Build Support, SDK, NDK и OpenJDK должны быть установлены через Unity Hub.
- Графика: URP package подключён; URP Asset и Renderer Data ещё нужно создать и назначить в Project Settings.
- Ввод: Unity Input System; предусмотрены сенсорный ввод и клавиатура/мышь.
- Сеть: Mirror подключён через OpenUPM; KCP Transport необходимо добавить и назначить в сцене.
- UI: TextMeshPro подключён.

## Что находится в исходниках

| Подсистема | Текущее состояние |
|---|---|
| Игровые состояния | Локальный GameManager и таймер раунда |
| Сетевая сессия | Базовый Mirror NetworkManager |
| Игрок | FPS-контроллер, ходьба/бег/приседание, шум |
| Управление | Чтение клавиатуры/мыши и сенсорного ввода; UI-переключатель |
| Фонарик | Сетевые SyncVar/Command, режимы луча и расход заряда |
| Лобби | Код списка игроков, статуса готовности и чата |
| Карта | Terrain по Perlin Noise и размещение объектов по якорям |
| CI | Workflow структурной проверки и условной сборки APK |

## Что ещё обязательно сделать в Unity Editor

1. Создать стартовую сцену и игровые сцены, сохранить их в `Assets/Scenes`.
2. Создать URP Pipeline Asset и Renderer, назначить их в Graphics и Quality.
3. Создать Player Prefab с NetworkIdentity, CharacterController и компонентами игрока.
4. Настроить Mirror NetworkManager, KCP Transport и Player Prefab.
5. Собрать Canvas лобби и сенсорный HUD; назначить ссылки в Inspector.
6. Создать ScriptableObject assets для GameConfig, PlayerMovementConfig, FlashlightConfig и MapConfig.
7. Добавить Light для фонарика и назначить ссылки на prefab.
8. Проверить ввод на Android с реальной USB OTG/Bluetooth клавиатурой и мышью.
9. Запустить две копии на устройствах в одной Wi-Fi сети и проверить сетевой матч.
10. Создать Android Player Settings: package identifier, ориентацию, min/target API и разрешения.

## Ограничения, которые не следует считать готовыми функциями

- Пока нет готовых сцен, prefab, моделей, звуков, материалов и пяти законченных карт.
- Положение игроков ещё не синхронизируется настроенным NetworkTransform.
- Сетевая синхронизация выбора карты/seed и генерации Terrain не завершена.
- Нет voice chat, поиска комнат, LAN discovery, паролей комнат и полноценного reconnect.
- Не проверены компиляция C#, работа Mirror и производительность на Android.
- Релизная подпись APK и Android keystore не настроены.

## Проверка и сборка

Локальная структурная проверка:

```bash
python3 Tools/validate_project.py
```

GitHub Actions выполняет эту проверку автоматически. Для запуска Unity Builder добавьте секрет репозитория `UNITY_LICENSE` с лицензией, допустимой для CI. Успешная структурная проверка не гарантирует успешную Unity-компиляцию; после первого запуска CI нужно исправить все ошибки импорта пакетов и C#.

APK, если Unity-сборка завершится успешно, появится в Artifacts запуска workflow. APK не хранится в Git-репозитории.
