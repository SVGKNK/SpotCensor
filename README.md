# SpotCensor

[![Version](https://img.shields.io/badge/version-2.2.0-1ed760?style=flat-square)](#)
[![Spicetify](https://img.shields.io/badge/Spicetify-Extension-1ed760?style=flat-square)](https://spicetify.app)
[![Platform](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-Desktop-2196F3?style=flat-square)](#)
[![License](https://img.shields.io/badge/license-MIT-8A2BE2?style=flat-square)](LICENSE)

Автономное расширение для **Spotify Desktop (Spicetify)**, которое возвращает оригинальные версии зацензуренных треков без серверов, Node.js и фоновых программ.

## Возможности

* **100% автономно внутри Spotify** — один файл `spotcensor.js`. Открыл Spotify → уже работает.
* **Готовая база на 3 300+ треков** — автоматически подтягивает и матчит базу сообщества [FkCensorData](https://github.com/fcensor-data/FkCensorData) (от проекта [F_ckCensor](https://github.com/S4YN3X/F_ckCensor)).
* **Встроенный WASM AAC/fMP4 декодер (FAAD2)** — проигрывает не только MP3/FLAC/OGG/WAV, но и `ftypdash`/M4A треки, кодек для которых вырезан в браузерном движке Spotify.
* **Предзагрузка следующего трека** — заранее подгружает ровно 1 следующий трек из очереди, чтобы старт шёл без лага.
* **Нативный контроль** — ползунок громкости, кнопка mute, пауза, перемотка, лайки, очередь, Discord RPC и Spicy Lyrics продолжают работать штатно.
* **Свои подмены** — ПКМ по любому треку (`⋯`) → **«SpotCensor: Подменить трек»**:
  * выбор вручную из всей базы `FkCensorData`;
  * загрузка своего `.mp3` / `.flac` / `.wav` / `.ogg` / `.m4a` (хранится в IndexedDB внутри Spotify);
  * точный сдвиг синхронизации (`±50 мс` / `±200 мс`);
  * кнопка **«▶ Играть через SpotCensor»** для серых/удалённых треков;
  * скачивание MP3 без цензуры для синхронизации на телефон через *Spotify Local Files*.

## Установка (Windows)

1. Скачай последний архив из **Releases** (или нажми `Code → Download ZIP`) и распакуй.
2. Запусти **`INSTALL.bat`** (если Spicetify ещё не установлен — установщик сам предложит его поставить).
3. Открой **Spotify** — готово! Папку с установщиком после этого можно удалить.

### Ручная установка (Windows / macOS / Linux)

Скопируй `spotcensor.js` в папку `Extensions` вашего Spicetify (`spicetify path userdata`), затем выполни:

```bash
spicetify config extensions spotcensor.js
spicetify apply
```

## Использование

* **Иконка щита рядом с лайком** — загорается зелёным, когда текущий трек играет без цензуры (клик открывает настройки текущего трека).
* **Иконка щита вверху справа** — панель управления: вкл/выкл, автоподбор, показ/скрытие бейджа `UNCENSORED`, обновление базы, очистка кэша и быстрый поиск по базе.
* **ПКМ на треке (`⋯`) → `SpotCensor: Подменить трек`** — ручной выбор из базы или загрузка своего аудиофайла.

## Удаление

Запусти **`UNINSTALL.bat`** или выполни:

```bash
spicetify config extensions spotcensor.js-
spicetify apply
```

## Благодарности

* [F_ckCensor](https://github.com/S4YN3X/F_ckCensor) и [FkCensorData](https://github.com/fcensor-data/FkCensorData) — за базу замен.
* [wasm-audio-decoders](https://github.com/eshaz/wasm-audio-decoders) — за лёгкий WASM FAAD2 декодер.

## Дисклеймер

Проект создан в образовательных целях. Используйте на свой страх и риск. Расширение не обходит подписку Spotify и не снимает DRM.
