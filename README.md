# SpotCensor

[![Version](https://img.shields.io/badge/version-2.6.0-1ed760?style=flat-square)](#)
[![Spicetify](https://img.shields.io/badge/Spicetify-Extension-1ed760?style=flat-square)](https://github.com/spicetify/cli)
[![Platform](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-Desktop-2196F3?style=flat-square)](#)
[![License](https://img.shields.io/badge/license-MIT-8A2BE2?style=flat-square)](LICENSE)

Автономное расширение для **Spotify Desktop** на базе [Spicetify](https://github.com/spicetify/cli), которое возвращает оригинальные версии зацензуренных треков — без серверов, Node.js и фоновых программ.

<table>
  <tr>
    <td><img alt="Панель управления SpotCensor" src="images/panel.jpg" width="460" /></td>
    <td><img alt="Контекстное меню трека SpotCensor" src="images/context-menu.jpg" width="320" /></td>
  </tr>
</table>

## Возможности

* **100% автономно внутри Spotify** — один файл `spotcensor.js`. Открыл Spotify → уже работает.
* **Готовая база на 3 300+ треков** — автоматически подтягивает и матчит базу сообщества [FkCensorData](https://github.com/fcensor-data/FkCensorData) (от проекта [F_ckCensor](https://github.com/S4YN3X/F_ckCensor)).
* **Встроенный WASM AAC/fMP4 декодер (FAAD2)** — проигрывает не только MP3/FLAC/OGG/WAV, но и `ftypdash`/M4A треки, кодек для которых вырезан в браузерном движке Spotify.
* **Локальная база («Моя база»)** — перетаскивай пачкой `.mp3` / `.flac` / `.m4a` прямо в окно Spotify: ID3-теги и `Артист - Название` читаются сами, треки автоматически подхватываются с приоритетом выше `FkCensorData`, есть inline-редактирование, прослушка и **Экспорт / Импорт** одним файлом для друзей.
* **Blacklist / Whitelist** — гибкий фильтр подмен по трекам и артистам: либо подменять всё кроме Blacklist, либо только треки/артистов из Whitelist, добавление в 1 клик через ПКМ.
* **Авто-выравнивание громкости под Spotify** — встроенный WebAudio-нормализатор (переключатель + `Тише / Норма / Громче` + плавная подстройка в дБ) и совпадение кривой ползунка громкости Spotify. Настройки самого Spotify трогать не нужно.
* **Предзагрузка следующего трека** — заранее подгружает ровно 1 следующий трек из очереди, чтобы переключение шло без лага.
* **Нативный контроль** — ползунок громкости, кнопка mute, пауза, перемотка, лайки, очередь, Discord RPC и Spicy Lyrics продолжают работать штатно.
* **Свои подмены** — ПКМ по любому треку (`⋯`) → **«SpotCensor: Подменить трек»**:
  * выбор вручную из всей базы `FkCensorData`;
  * загрузка своего `.mp3` / `.flac` / `.wav` / `.ogg` / `.m4a` (хранится в IndexedDB внутри Spotify);
  * точный сдвиг синхронизации (`±50 мс` / `±200 мс`);
  * скачивание MP3 без цензуры для синхронизации на телефон через *Spotify Local Files*.

## Установка

Требуется десктопный Spotify и **[Spicetify](https://github.com/spicetify/cli)**.

### Windows (быстрая установка)

1. Скачай последний архив из **Releases** (или нажми `Code → Download ZIP`) и распакуй.
2. Запусти **`INSTALL.bat`** (если [Spicetify](https://github.com/spicetify/cli) ещё не установлен — установщик сам предложит его поставить).
3. Открой **Spotify** — готово! Папку с установщиком после этого можно удалить.

### Ручная установка (Windows / macOS / Linux)

Установи [Spicetify](https://github.com/spicetify/cli), скопируй `spotcensor.js` в папку `Extensions` (`spicetify path userdata`), затем выполни:

```bash
spicetify config extensions spotcensor.js
spicetify apply
```

## Использование

* **Автоподмена** — просто включаешь трек в Spotify. Если он есть в базе `FkCensorData` или в твоих подменах, SpotCensor сам переключит звук на версию без цензуры, а иконка щита рядом с лайком загорится зелёным.
* **Панель управления (иконка щита в верхней панели Spotify)** — включение/выключение подмены, автоподбор, показ или скрытие бейджа `UNCENSORED`, обновление базы, очистка кэша, а также быстрый поиск и предпрослушивание треков из базы `FkCensorData`.
* **Настройка конкретного трека (ПКМ на треке или `⋯` → `SpotCensor: Подменить трек`, либо клик по щиту у лайка)** — ручной выбор версии из базы, загрузка своего аудиофайла, настройка сдвига синхронизации (`±50 мс`), отключение подмены для этого трека и скачивание MP3.

## Удаление

Запусти **`UNINSTALL.bat`** или выполни:

```bash
spicetify config extensions spotcensor.js-
spicetify apply
```

## Благодарности

* [Spicetify](https://github.com/spicetify/cli) — за платформу расширений для Spotify Desktop.
* [F_ckCensor](https://github.com/S4YN3X/F_ckCensor) и [FkCensorData](https://github.com/fcensor-data/FkCensorData) — за базу замен.
* [wasm-audio-decoders](https://github.com/eshaz/wasm-audio-decoders) — за лёгкий WASM FAAD2 декодер.

## Дисклеймер

Проект создан в образовательных целях. Используйте на свой страх и риск. Расширение не обходит подписку Spotify и не снимает DRM.
