# luci-app-qr-generator

LuCI-приложение для OpenWrt: QR-коды для Wi-Fi точек доступа роутера, текста, ссылок, e-mail, звонков и SMS, визиток (vCard).
Меню: **Службы → QR Code Generator**.

## Структура

```
luci-app-qr-generator/
├── Makefile                                   — пакет LuCI (PKG_VERSION=1.5.0)
├── htdocs/luci-static/resources/
│   ├── qr-generator/common.js                 — общий код (rpc, элементы формы, вывод результата)
│   └── view/qr-generator/*.js                 — страницы: wifi, text, url, email, vcard
└── root/usr/share/
    ├── luci/menu.d/luci-app-qr-generator.json — меню
    ├── rpcd/acl.d/luci-app-qr-generator.json  — права доступа
    └── rpcd/ucode/luci-qr-generator.uc        — backend (ubus-объект luci.qr-generator)
```

Зависимости на роутере: `luci-base`, `qrencode`, `rpcd-mod-ucode`, `ucode-mod-fs`, `ucode-mod-uci`
(ставятся автоматически).

## Готовые пакеты

- Релизы: вкладка **Releases** репозитория (`.apk` для OpenWrt 25.12+, `.ipk` для 24.10, файл `SHA256SUMS`).
- Сборки по каждому коммиту: вкладка **Actions** → workflow *Build package* → артефакты.

Пакет архитектурно-независимый (`_all`), подходит для любого роутера.

## Установка

OpenWrt 25.12 и новее (apk):

```
apk add --allow-untrusted /tmp/luci-app-qr-generator-1.5.0-r1.apk
```

OpenWrt 24.10 (opkg):

```
opkg install /tmp/luci-app-qr-generator_1.5.0-r1_all.ipk
```

После установки, если страница не появилась:

```
/etc/init.d/rpcd restart
rm -f /tmp/luci-indexcache.*; rm -rf /tmp/luci-modulecache/
```

## Сборка в OpenWrt SDK

1. Скачать и распаковать SDK для своей версии: https://downloads.openwrt.org/
2. Подготовить фиды (нужен `luci` и `packages` для `qrencode`):

   ```
   cd /opt/openwrt-sdk
   ./scripts/feeds update -a
   ./scripts/feeds install luci-base qrencode
   ```

3. Скопировать пакет и собрать:

   ```
   cp -r /path/to/repo/luci-app-qr-generator package/
   make defconfig
   make package/luci-app-qr-generator/compile V=s
   ```

4. Готовый пакет: `bin/packages/<arch>/base/luci-app-qr-generator*` (`.apk` или `.ipk`, в зависимости от версии SDK).

## Выпуск релиза

Версии имеют вид `X.Y.Z`, суффикс `-rN` в номере релиза не используется:
- `Z` повышается после исправлений и незначительных изменений (1.3.3 → 1.3.4);
- `Y` после более крупных изменений, `Z` при этом сбрасывается (1.3.4 → 1.4.0);
- `X` только по решению владельца проекта.

`PKG_RELEASE` в Makefile всегда `1`: OpenWrt требует это поле, поэтому в имени файла пакета остаётся `-r1`.

1. Поднимите `PKG_VERSION` в `luci-app-qr-generator/Makefile` и добавьте раздел `## <версия>` в `CHANGELOG.md`.
2. Слейте изменения в `main` (через pull request). После мержа workflow **Build package** соберёт пакеты для 24.10 и 25.12
   и автоматически создаст тег `v<PKG_VERSION>`
   и релиз с текстом из `CHANGELOG.md`, `.apk`, `.ipk` и `SHA256SUMS`.
3. Если такой тег уже есть (версию не поднимали), сборка пройдёт, а публикация будет пропущена с пометкой в логе.

Вручную: **Actions → Build package → Run workflow**, ветка `main`, отметьте **release** (и при желании **draft**),
или пуш тега: `git tag v1.5.0 && git push origin v1.5.0`.

## Изменения

См. [CHANGELOG.md](CHANGELOG.md).
