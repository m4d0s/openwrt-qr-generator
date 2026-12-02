#!/usr/bin/env ucode

'use strict';

import { access, popen } from 'fs';
import { cursor } from 'uci';

const QRENCODE = '/usr/bin/qrencode';

/* Максимум для QR-кода версии 40 (уровень L, байтовый режим) — 2953 байта. */
const MAX_CONTENT = 2953;
const KINDS = [ 'text', 'email', 'url', 'vcard' ];
const LEVELS = [ 'L', 'M', 'Q', 'H' ];

/* ---------- вспомогательные функции ---------- */

/* Экранирование для /bin/sh: 'abc'"'"'def' */
function shell_quote(s) {
	return "'" + join("'\\''", split(s, "'")) + "'";
}

function parse_size(v) {
	let size = int(v ?? 8);
	if (type(size) != 'int' || size < 1 || size > 20)
		return null;
	return size;
}

function parse_level(v) {
	let level = v ?? 'M';
	return (type(level) == 'string' && index(LEVELS, level) != -1) ? level : null;
}

function qrencode(content, size, level) {
	if (!access(QRENCODE, 'x'))
		return { ok: false, error: 'Пакет qrencode не установлен' };

	/*
	 * Команда передаётся строкой (через /bin/sh -c), а не массивом:
	 * массивная форма popen() есть только в свежих версиях ucode.
	 * Все пользовательские данные экранируются shell_quote(),
	 * размер и уровень предварительно проверены.
	 */
	let cmd = sprintf('%s -t SVG -o - -s %d -l %s -- %s 2>/dev/null',
		QRENCODE, size, level, shell_quote(content));

	let proc = popen(cmd, 'r');
	if (!proc)
		return { ok: false, error: 'Не удалось запустить qrencode' };

	let out = proc.read('all');
	let code = proc.close();

	if ((type(code) == 'int' && code != 0) || type(out) != 'string' || index(out, '<svg') == -1)
		return { ok: false, error: 'qrencode не смог создать QR-код (возможно, данных слишком много для выбранного уровня коррекции)' };

	return { ok: true, image: b64enc(out) };
}

function check_content(content) {
	if (type(content) != 'string' || length(content) == 0)
		return 'Пустой контент';
	if (length(content) > MAX_CONTENT)
		return sprintf('Слишком длинный контент: %d байт (максимум %d)', length(content), MAX_CONTENT);
	if (index(content, chr(0)) != -1)
		return 'Недопустимый символ в контенте';
	return null;
}

/* ---------- Wi-Fi ---------- */

/* Экранирование спецсимволов формата WIFI: (\ ; , : ") */
function wifi_escape(value) {
	return replace('' + (value ?? ''), /([\\;,:"])/g, '\\$1');
}

function starts_with(s, prefix) {
	return substr(s, 0, length(prefix)) == prefix;
}

/* Определение типа защиты для QR по значению option encryption */
function wifi_security(encryption) {
	if (encryption == 'none' || starts_with(encryption, 'owe'))
		return 'nopass';
	if (starts_with(encryption, 'psk') || starts_with(encryption, 'sae'))
		return 'WPA';
	if (starts_with(encryption, 'wep'))
		return 'WEP';
	/* wpa, wpa2, wpa3 и т.п. — Enterprise (802.1X), в QR не передаётся */
	return null;
}

function wifi_key(section, security) {
	let key = section.key ?? '';
	if (security == 'WEP' && match(key, /^[1-4]$/))
		key = section['key' + key] ?? '';
	if (security == 'WEP' && starts_with(key, 's:'))
		key = substr(key, 2);
	return key;
}

function build_wifi_payload(section) {
	let ssid = section.ssid ?? '';
	let encryption = section.encryption ?? 'none';
	let security = wifi_security(encryption);

	if (!security)
		return { error: 'Сети WPA-Enterprise (802.1X) не поддерживаются QR-кодом Wi-Fi' };
	if (ssid == '')
		return { error: 'У точки доступа не задано имя сети (SSID)' };

	let payload = 'WIFI:T:' + security + ';S:' + wifi_escape(ssid) + ';';

	if (security != 'nopass') {
		let key = wifi_key(section, security);
		if (key == '')
			return { error: 'Для точки доступа не задан пароль' };
		payload += 'P:' + wifi_escape(key) + ';';
	}

	if (section.hidden == '1')
		payload += 'H:true;';

	payload += ';';

	return { payload: payload, ssid: ssid, encryption: encryption };
}

/* Курсор создаётся на каждый вызов: rpcd загружает плагин один раз,
 * и общий курсор возвращал бы устаревшую конфигурацию wireless. */
function wifi_ifaces() {
	let uci = cursor();
	let list = [];

	uci.foreach('wireless', 'wifi-iface', function(s) {
		if (s.mode != 'ap' || s.disabled == '1')
			return;
		if (s.device && uci.get('wireless', s.device, 'disabled') == '1')
			return;
		push(list, s);
	});

	return list;
}

/* ---------- RPC методы ---------- */

const methods = {
	status: {
		call: function() {
			return { available: !!access(QRENCODE, 'x') };
		}
	},

	generate_typed: {
		args: { kind: 'text', content: '', size: 8, level: 'M' },
		call: function(request) {
			let args = request.args ?? {};
			let kind = args.kind ?? 'text';
			let content = args.content;
			let size = parse_size(args.size);
			let level = parse_level(args.level);

			if (type(kind) != 'string' || index(KINDS, kind) == -1)
				return { ok: false, error: 'Неизвестный тип QR-кода' };
			if (size == null)
				return { ok: false, error: 'Некорректный размер (допустимо 1–20)' };
			if (level == null)
				return { ok: false, error: 'Некорректный уровень коррекции (L, M, Q, H)' };

			let err = check_content(content);
			if (err)
				return { ok: false, error: err };

			let r = qrencode(content, size, level);
			if (!r.ok)
				return r;

			return { ok: true, kind: kind, image: r.image, content: content };
		}
	},

	wifi: {
		call: function() {
			let networks = [];

			for (let s in wifi_ifaces())
				push(networks, {
					id: s['.name'],
					ssid: s.ssid ?? '',
					encryption: s.encryption ?? 'none',
					device: s.device ?? '',
					hidden: s.hidden == '1'
				});

			return { ok: true, networks: networks };
		}
	},

	wifi_generate: {
		args: { id: '', size: 8, level: 'M' },
		call: function(request) {
			let args = request.args ?? {};
			let id = args.id;
			let size = parse_size(args.size);
			let level = parse_level(args.level);

			if (type(id) != 'string' || !match(id, /^[A-Za-z0-9_]+$/))
				return { ok: false, error: 'Некорректный идентификатор интерфейса' };
			if (size == null)
				return { ok: false, error: 'Некорректный размер (допустимо 1–20)' };
			if (level == null)
				return { ok: false, error: 'Некорректный уровень коррекции (L, M, Q, H)' };

			let section = null;
			for (let s in wifi_ifaces())
				if (s['.name'] == id)
					section = s;

			if (!section)
				return { ok: false, error: 'Точка доступа не найдена или отключена' };

			let wp = build_wifi_payload(section);
			if (wp.error)
				return { ok: false, error: wp.error };

			let r = qrencode(wp.payload, size, level);
			if (!r.ok)
				return r;

			return { ok: true, ssid: wp.ssid, encryption: wp.encryption, image: r.image, content: wp.payload };
		}
	}
};

return { 'luci.qr-generator': methods };
