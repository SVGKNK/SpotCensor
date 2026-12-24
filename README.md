# SpotCensor — Spotify без цензуры

[![Version](https://img.shields.io/badge/version-2.6.0-1ed760?style=flat-square)](#)
[![Spicetify](https://img.shields.io/badge/Spicetify-Extension-1ed760?style=flat-square)](https://github.com/spicetify/cli)
[![Platform](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-Desktop-2196F3?style=flat-square)](#)
[![License](https://img.shields.io/badge/license-MIT-8A2BE2?style=flat-square)](LICENSE)

Автономное расширение для **Spotify Desktop** на базе [Spicetify](https://github.com/spicetify/cli) — **обход цензуры в Spotify** одним файлом, без серверов, Node.js и фоновых программ. Возвращает оригинальные версии зацензуренных треков без запикивания.

<table>
  <tr>
    <td align="center"><img alt="Главная панель SpotCensor" src="images/main.png" width="420" /><br/><sub>Главная: авто-громкость, темы и цвета</sub></td>
    <td align="center"><img alt="Тема Стекло и кастомная HSV-палитра" src="images/glass-picker.png" width="420" /><br/><sub>Тема «Стекло» + кастомная палитра</sub></td>
  </tr>
  <tr>
    <td align="center"><img alt="Blacklist и Whitelist" src="images/blacklist-whitelist.png" width="420" /><br/><sub>Blacklist / Whitelist по трекам и артистам</sub></td>
    <td align="center"><img alt="Моя база — локальные треки" src="images/local-db.png" width="420" /><br/><sub>Моя база: Drag &amp; Drop, ID3-теги, Экспорт/Импорт</sub></td>
  </tr>
  <tr>
    <td align="center"><img alt="Поиск по базе FkCensorData" src="images/fkcensor-db.png" width="420" /><br/><sub>База FkCensor (3 400+ треков)</sub></td>
    <td align="center">
      <img alt="Иконка SpotCensor в верхнем левом углу Spotify" src="images/topbar-icon.png" width="340" /><br/>
      <sub>Иконка щита в верхнем левом углу Spotify</sub><br/><br/>
      <img alt="Контекстное меню трека SpotCensor" src="images/context-menu.jpg" width="340" /><br/>
      <sub>Меню трека по ПКМ</sub>
    </td>
  </tr>
</table>

## Возможности

* **100% автономно внутри Spotify** — один файл `spotcensor.js`. Открыл Spotify → уже работает.
* **Готовая база на 3 400+ треков** — автоматически подтягивает и матчит базу сообщества [FkCensorData](https://github.com/fcensor-data/FkCensorData) (от проекта [F_ckCensor](https://github.com/S4YN3X/F_ckCensor)).
* **Локальная база («Моя база»)** — перетаскивай пачкой `.mp3` / `.flac` / `.m4a` / `.wav` / `.ogg` прямо в окно Spotify: ID3-теги и `Артист - Название` читаются сами, треки автоматически подхватываются с приоритетом выше `FkCensorData`, есть inline-редактирование, прослушка и **Экспорт / Импорт** одним `.json`-файлом для друзей.
* **Blacklist / Whitelist** — гибкий фильтр подмен по трекам и артистам: либо подменять всё кроме Blacklist, либо только треки/артистов из Whitelist (добавление в 1 клик через ПКМ по треку или артисту).
* **Авто-выравнивание громкости под Spotify** — встроенный WebAudio-нормализатор (переключатель + пресеты `Тише / Норма / Громче` + плавная подстройка `±12 дБ`) и совпадение кривой ползунка громкости Spotify. Настройки самого Spotify трогать не нужно.
* **Темы и цвета** — режим **`Авто`** (подстраивается под любую тему Spicetify и дефолтный Spotify), плюс пресеты **`Spotify`**, **`Моно`** и **`Стекло`** (glassmorphism), мини-переключатель акцента и кастомная HSV-палитра.
* **Встроенный WASM AAC/fMP4 декодер (FAAD2)** — проигрывает не только MP3/FLAC/OGG/WAV, но и `ftypdash`/M4A треки, кодек для которых вырезан в браузерном движке Spotify.
* **Предзагрузка следующего трека** — заранее подгружает ровно 1 следующий трек из очереди, чтобы переключение шло без лага.
* **Нативный контроль** — ползунок громкости, кнопка mute, пауза, перемотка, лайки, очередь, Discord RPC и Spicy Lyrics продолжают работать штатно.
* **Настройка любого трека** — ПКМ по треку (`⋯`) → **«SpotCensor: Подменить трек»**:
  * выбор версии вручную из базы `FkCensorData` или загрузка своего файла;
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

* **Автоподмена** — просто включаешь трек в Spotify. Если он есть в «Моей базе» или в `FkCensorData`, SpotCensor сам переключит звук на версию без цензуры, а иконка щита рядом с лайком подсветится акцентным цветом.
* **Панель управления (иконка щита в верхнем левом углу Spotify)** — авто-громкость, темы и цвета, переключение Blacklist/Whitelist, загрузка своей локальной базы, поиск и предпрослушивание треков из `FkCensorData`. При наведении на любую настройку через секунду появляется подсказка с описанием.
* **Настройка конкретного трека (ПКМ на треке или `⋯` → `SpotCensor: Подменить трек`, либо клик по щиту у лайка)** — ручной выбор версии, загрузка своего аудиофайла, сдвиг синхронизации (`±50 мс`), добавление в Blacklist/Whitelist и скачивание MP3.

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
