'use strict';
'require baseclass';
'require rpc';
'require ui';

/*
 * Общий код страниц QR Code Generator.
 *
 * Все запросы идут через LuCI rpc (с сессией пользователя и проверкой ACL).
 * Роутер возвращает только матрицу QR-кода (строки из '0'/'1'),
 * а SVG/PNG рисуются здесь, в браузере: это компактно, быстро и без искажений.
 */

var callStatus = rpc.declare({
	object: 'luci.qr-generator',
	method: 'status',
	expect: { available: false }
});

var callGenerate = rpc.declare({
	object: 'luci.qr-generator',
	method: 'generate_typed',
	params: [ 'kind', 'content', 'size', 'level' ],
	reject: true
});

var callWifiList = rpc.declare({
	object: 'luci.qr-generator',
	method: 'wifi',
	expect: { networks: [] }
});

var callWifiGenerate = rpc.declare({
	object: 'luci.qr-generator',
	method: 'wifi_generate',
	params: [ 'id', 'size', 'level' ],
	reject: true
});

/* Обязательное «тихое» поле вокруг QR-кода, в модулях */
var MARGIN = 4;

var PRE_STYLE = 'margin:6px 0 0 0; padding:8px 10px; font-size:12px; line-height:1.45; ' +
	'background:rgba(127,127,127,.08); border:1px solid rgba(127,127,127,.3); border-radius:3px; ' +
	'max-height:220px; overflow:auto; white-space:pre-wrap; word-break:break-all; color:inherit';

function errorText(err) {
	if (err == null)
		return 'Неизвестная ошибка';
	if (typeof err === 'string')
		return err;
	return err.message || String(err);
}

function isMatrix(m) {
	return Array.isArray(m) && m.length >= 21 && m.every(function(row) {
		return typeof row === 'string' && row.length === m.length;
	});
}

/* SVG: один <path> из горизонтальных отрезков, без швов между модулями */
function matrixToSvg(matrix, scale) {
	var n = matrix.length, total = n + 2 * MARGIN, px = total * scale, d = [];

	for (var y = 0; y < n; y++) {
		var row = matrix[y];
		for (var x = 0; x < n; x++) {
			if (row.charAt(x) !== '1')
				continue;
			var start = x;
			while (x < n && row.charAt(x) === '1')
				x++;
			d.push('M' + (start + MARGIN) + ' ' + (y + MARGIN) + 'h' + (x - start) + 'v1h-' + (x - start) + 'z');
		}
	}

	return '<?xml version="1.0" encoding="UTF-8"?>\n' +
		'<svg xmlns="http://www.w3.org/2000/svg" width="' + px + '" height="' + px + '" ' +
		'viewBox="0 0 ' + total + ' ' + total + '" shape-rendering="crispEdges">' +
		'<rect width="' + total + '" height="' + total + '" fill="#fff"/>' +
		'<path fill="#000" d="' + d.join('') + '"/></svg>\n';
}

function svgDataUrl(svg) {
	return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function downloadBlob(name, blob) {
	var url = URL.createObjectURL(blob);
	var a = E('a', { 'href': url, 'download': name, 'style': 'display:none' });

	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	window.setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
}

function downloadData(name, mime, data) {
	downloadBlob(name, new Blob([ data ], { type: mime }));
}

function downloadPng(name, matrix, scale) {
	var n = matrix.length, total = n + 2 * MARGIN;
	var canvas = document.createElement('canvas');

	canvas.width = canvas.height = total * scale;

	var ctx = canvas.getContext('2d');
	ctx.fillStyle = '#fff';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.fillStyle = '#000';

	for (var y = 0; y < n; y++)
		for (var x = 0; x < n; x++)
			if (matrix[y].charAt(x) === '1')
				ctx.fillRect((x + MARGIN) * scale, (y + MARGIN) * scale, scale, scale);

	canvas.toBlob(function(blob) { downloadBlob(name, blob); }, 'image/png');
}

function selectOf(values, def, label) {
	var sel = E('select', { 'class': 'cbi-input-select' }, values.map(function(v) {
		return E('option', { 'value': String(v[0]) }, v[1]);
	}));
	sel.value = String(def);
	return sel;
}

return baseclass.extend({
	status: function() {
		/* null — статус неизвестен (ошибка RPC), предупреждение не показываем */
		return callStatus().catch(function() { return null; });
	},

	generate: function(kind, content, size, level) {
		return callGenerate(kind, content, size, level);
	},

	wifiList: function() {
		return callWifiList();
	},

	wifiGenerate: function(id, size, level) {
		return callWifiGenerate(id, size, level);
	},

	errorText: errorText,
	isMatrix: isMatrix,
	matrixToSvg: matrixToSvg,
	downloadData: downloadData,

	/* Размер одного модуля в пикселях: влияет на картинку на экране и PNG */
	sizeSelect: function() {
		return selectOf([ 2, 3, 4, 5, 6, 8, 10, 12, 16, 20 ].map(function(n) {
			return [ n, n + ' px на модуль' ];
		}), 6);
	},

	levelSelect: function() {
		return selectOf([
			[ 'L', 'L — 7%, максимум данных' ],
			[ 'M', 'M — 15%' ],
			[ 'Q', 'Q — 25%' ],
			[ 'H', 'H — 30%, самый надёжный' ]
		], 'M');
	},

	/* Строка формы в стандартной разметке LuCI (как в настройках роутера) */
	field: function(title, node, description) {
		return E('div', { 'class': 'cbi-value' }, [
			E('label', { 'class': 'cbi-value-title' }, title),
			E('div', { 'class': 'cbi-value-field' }, [
				node,
				description ? E('div', { 'class': 'cbi-value-description' }, description) : ''
			])
		]);
	},

	/* Предупреждение, если на роутере не установлен qrencode */
	statusWarning: function(available) {
		if (available !== false)
			return E('div');
		return E('div', { 'class': 'alert-message warning' },
			'Пакет qrencode не установлен: выполните «apk add qrencode» (или «opkg install qrencode»).');
	},

	/* Карточка результата: картинка слева, данные и кнопки справа */
	resultNodes: function(matrix, content, fileBase, scale, extraButtons, details) {
		var svg = matrixToSvg(matrix, scale);
		var px = (matrix.length + 2 * MARGIN) * scale;

		var buttons = [
			E('button', {
				'class': 'btn cbi-button cbi-button-action',
				'click': function(ev) { ev.preventDefault(); downloadPng(fileBase + '.png', matrix, scale); }
			}, 'Скачать PNG'),
			' ',
			E('button', {
				'class': 'btn cbi-button',
				'click': function(ev) { ev.preventDefault(); downloadData(fileBase + '.svg', 'image/svg+xml', svg); }
			}, 'Скачать SVG')
		];

		(extraButtons || []).forEach(function(b) { buttons.push(' ', b); });

		return [
			E('div', { 'style': 'display:flex; flex-wrap:wrap; gap:20px; align-items:flex-start' }, [
				E('div', { 'style': 'flex:0 0 auto; max-width:100%' }, [
					E('img', {
						'src': svgDataUrl(svg),
						'alt': 'QR-код',
						'width': px,
						'height': px,
						'style': 'display:block; max-width:100%; height:auto; background:#fff; border:1px solid rgba(127,127,127,.3)'
					}),
					E('div', { 'style': 'font-size:11px; opacity:.7; margin-top:4px; text-align:center' },
						matrix.length + '×' + matrix.length + ' модулей, ' + px + '×' + px + ' px')
				]),
				E('div', { 'style': 'flex:1 1 280px; min-width:0' }, [
					details || '',
					E('div', { 'style': 'font-weight:bold; margin-top:4px' }, 'Содержимое QR-кода:'),
					E('pre', { 'style': PRE_STYLE }, content),
					E('div', { 'style': 'margin-top:10px' }, buttons)
				])
			])
		];
	},

	/* Показ результата (карточка) или ошибки (alert) */
	showResult: function(box, ok, title, nodes) {
		box.style.display = '';
		box.className = ok ? 'cbi-section' : 'alert-message error';
		box.style.marginTop = '20px';
		while (box.firstChild)
			box.removeChild(box.firstChild);
		box.appendChild(ok ? E('h3', {}, title) : E('p', {}, title));
		(nodes || []).forEach(function(n) { box.appendChild(n); });
		if (ok && box.scrollIntoView)
			box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
	},

	/* Общий обработчик кнопки «Создать QR-код» */
	bindGenerate: function(button, box, getRequest) {
		var self = this;

		button.addEventListener('click', function(ev) {
			ev.preventDefault();

			var req;
			try {
				req = getRequest();
			}
			catch (e) {
				self.showResult(box, false, errorText(e));
				return;
			}

			button.disabled = true;
			button.textContent = 'Создание...';

			self.generate(req.kind, req.content, req.size, req.level).then(function(r) {
				if (!r || !r.ok || !isMatrix(r.matrix))
					throw new Error((r && r.error) || 'Не удалось создать QR-код');

				self.showResult(box, true, 'Контекст QR-кода: ' + req.context,
					self.resultNodes(r.matrix, r.content || req.content, req.fileBase || ('qr-' + req.kind),
						req.size, req.extraButtons, req.details));
			}).catch(function(e) {
				self.showResult(box, false, 'Ошибка: ' + errorText(e));
			}).finally(function() {
				button.disabled = false;
				button.textContent = 'Создать QR-код';
			});
		});
	}
});
