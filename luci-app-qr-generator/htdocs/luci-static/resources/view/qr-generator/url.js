'use strict';
'require view';
'require qr-generator.common as qrc';

/* Протоколы: [префикс, подпись, подсказка в поле]. Пустой префикс — «Своя»: ссылка вводится целиком */
var SCHEMES = [
	[ 'https://', 'https://', 'example.com/page' ],
	[ 'http://', 'http://', 'example.com/page' ],
	[ 'ftp://', 'ftp://', 'ftp.example.com/file.zip' ],
	[ 'mailto:', 'mailto:', 'ivan@example.com' ],
	[ 'tel:', 'tel:', '+79001234567' ],
	[ 'sms:', 'sms:', '+79001234567' ],
	[ 'geo:', 'geo:', '55.7558,37.6173' ],
	[ '', 'Своя', 'https://example.com/page?a=1' ]
];

var SCHEME_RE = /^[a-z][a-z0-9+.\-]*:/i;

/* В значениях параметров экранируются символы, которые иначе сломают их разбор */
function encodePart(v) {
	return String(v).replace(/[%&=#+\s\x00-\x1f\x7f]/g, function(ch) {
		return encodeURIComponent(ch);
	});
}

/*
 * Приводим ссылку к виду, который поймёт любой сканер: кириллический домен — в punycode
 * (сайт.рф → xn--80aswg.xn--p1ai), кириллица и спецсимволы в пути и параметрах — в %XX.
 * Это делает стандартный URL браузера; уже закодированное (%D0%BF) повторно не кодируется.
 */
function normalizeUrl(u) {
	try {
		return new URL(u).href;
	}
	catch (e) {
		return u;
	}
}

function input(placeholder, style) {
	return E('input', { 'type': 'text', 'class': 'cbi-input-text', 'placeholder': placeholder, 'style': style });
}

/* Ссылка из протокола, адреса и параметров; параметры добавляются к уже имеющимся в адресе */
function buildUrl(scheme, address, params) {
	var u = address.trim();
	if (!u)
		return '';

	if (scheme) {
		/* Вставили ссылку целиком — протокол уже есть, второй не добавляем */
		var known = SCHEMES.some(function(s) { return s[0] && u.toLowerCase().indexOf(s[0]) == 0; });
		if (!known)
			u = scheme + u.replace(/^\/\//, '');
	}
	else if (!SCHEME_RE.test(u)) {
		/* Без схемы телефоны воспринимают ссылку как обычный текст */
		u = 'https://' + u;
	}

	var query = params.filter(function(p) { return p.key.trim(); }).map(function(p) {
		return encodePart(p.key.trim()) + (p.value === '' ? '' : '=' + encodePart(p.value));
	}).join('&');

	if (query) {
		/* Параметры встают перед #якорем */
		var hash = '', i = u.indexOf('#');
		if (i >= 0) {
			hash = u.slice(i);
			u = u.slice(0, i);
		}
		u += (u.indexOf('?') < 0 ? '?' : (/[?&]$/.test(u) ? '' : '&')) + query + hash;
	}

	return normalizeUrl(u);
}

return view.extend({
	load: function() {
		return qrc.status();
	},

	render: function(available) {
		var result = E('div', { 'style': 'display:none' });
		var params = [];

		var scheme = E('select', { 'class': 'cbi-input-select', 'style': 'flex:0 0 7.5em; width:7.5em; min-width:0; max-width:40%; margin:0' },
			SCHEMES.map(function(s) { return E('option', { 'value': s[0] }, s[1]); }));
		var url = input('', 'flex:1 1 0; width:auto; min-width:0; max-width:none; margin:0');
		var preview = E('div', { 'class': 'cbi-value-description', 'style': 'word-break:break-all' });
		/* Предпросмотр — в читаемом виде (кириллица как есть), в QR-код идёт закодированная ссылка */
		var paramBox = E('div', { 'style': 'margin-top:6px' });

		function updatePlaceholder() {
			var s = SCHEMES.filter(function(s) { return s[0] == scheme.value; })[0];
			url.placeholder = s[2];
		}

		function updatePreview() {
			var u = buildUrl(scheme.value, url.value, params), shown = u;
			try { shown = decodeURI(u); } catch (e) {}
			preview.textContent = u ? 'Получится: ' + shown + (shown != u ? ' (в QR-коде — в закодированном виде)' : '') : 'Выберите протокол и введите адрес, или «Своя» — для ссылки целиком.';
		}

		/* Вставили ссылку с известным протоколом — переключаем список и оставляем в поле только адрес */
		url.addEventListener('input', function() {
			var v = url.value.trim();
			var s = SCHEMES.filter(function(s) { return s[0] && v.toLowerCase().indexOf(s[0]) == 0; })[0];
			if (s && scheme.value !== '') {
				scheme.value = s[0];
				url.value = v.slice(s[0].length);
				updatePlaceholder();
			}
			updatePreview();
		});
		scheme.addEventListener('change', function() { updatePlaceholder(); updatePreview(); });

		function renderParams() {
			while (paramBox.firstChild)
				paramBox.removeChild(paramBox.firstChild);

			params.forEach(function(p, idx) {
				var key = input('параметр', 'flex:0 1 35%; width:auto; min-width:0; max-width:none; margin:0');
				var val = input('значение', 'flex:1 1 0; width:auto; min-width:0; max-width:none; margin:0');
				key.value = p.key;
				val.value = p.value;
				key.addEventListener('input', function() { p.key = key.value; updatePreview(); });
				val.addEventListener('input', function() { p.value = val.value; updatePreview(); });

				paramBox.appendChild(E('div', { 'style': 'display:flex; flex-wrap:nowrap; align-items:center; gap:6px; margin-bottom:6px; width:100%; max-width:520px; box-sizing:border-box' }, [
					key, E('span', { 'style': 'flex:0 0 auto' }, '='), val,
					E('button', {
						'class': 'btn cbi-button cbi-button-remove',
						'title': 'Удалить',
						'style': 'flex:0 0 auto',
						'click': function(ev) { ev.preventDefault(); params.splice(idx, 1); renderParams(); updatePreview(); }
					}, '✕')
				]));
			});

			paramBox.appendChild(E('button', {
				'class': 'btn cbi-button cbi-button-add',
				'click': function(ev) {
					ev.preventDefault();
					params.push({ key: '', value: '' });
					renderParams();
					var inputs = paramBox.querySelectorAll('input');
					if (inputs.length > 1)
						inputs[inputs.length - 2].focus();
				}
			}, '+ Добавить параметр'));
		}

		updatePlaceholder();
		renderParams();
		updatePreview();

		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var u = buildUrl(scheme.value, url.value, params);
			if (!u)
				throw new Error('Введите ссылку');
			return { kind: 'url', content: u, size: +size.value, level: level.value, context: u, fileBase: 'qr-url' };
		});

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Ссылка'),
			E('div', { 'class': 'cbi-map-descr' }, 'QR-код из ссылки. Выберите протокол и введите только адрес, или «Своя» — чтобы вставить ссылку целиком.'),
			qrc.statusWarning(available),
			E('div', { 'class': 'cbi-section' }, [
				qrc.field('Ссылка', E('div', {}, [
					E('div', { 'style': 'display:flex; flex-wrap:nowrap; align-items:center; gap:6px; width:100%; max-width:520px; box-sizing:border-box' }, [ scheme, url ]),
					preview
				])),
				qrc.field('Параметры', paramBox, 'Необязательно: добавятся после «?». Можно не добавлять и написать параметры прямо в ссылке.'),
				qrc.field('Размер', size),
				qrc.field('Коррекция ошибок', level),
				E('div', { 'class': 'cbi-page-actions' }, [ button ]),
				result
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
