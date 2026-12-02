'use strict';
'require baseclass';
'require rpc';
'require ui';

/*
 * Общий код страниц QR Code Generator.
 * Все запросы идут через LuCI rpc (с сессией пользователя и проверкой ACL),
 * без самодельных fetch('/ubus') и без неавторизованного CGI.
 */

var callStatus = rpc.declare({
	object: 'luci.qr-generator',
	method: 'status',
	expect: { available: false }
});

var callGenerate = rpc.declare({
	object: 'luci.qr-generator',
	method: 'generate_typed',
	params: [ 'kind', 'content', 'size', 'level' ]
});

var callWifiList = rpc.declare({
	object: 'luci.qr-generator',
	method: 'wifi',
	expect: { networks: [] }
});

var callWifiGenerate = rpc.declare({
	object: 'luci.qr-generator',
	method: 'wifi_generate',
	params: [ 'id', 'size', 'level' ]
});

var PRE_STYLE = 'text-align:left; margin:10px 0 0 0; padding:8px; background:rgba(127,127,127,.12); ' +
	'border:1px solid rgba(127,127,127,.35); max-height:150px; overflow:auto; white-space:pre-wrap; word-break:break-all';

function errorText(err) {
	if (err == null)
		return 'Неизвестная ошибка';
	if (typeof err === 'string')
		return err;
	return err.message || String(err);
}

function svgDataUrl(b64) {
	return 'data:image/svg+xml;base64,' + b64;
}

function downloadData(name, mime, data, isBase64) {
	var bytes;

	if (isBase64) {
		var bin = atob(data);
		bytes = new Uint8Array(bin.length);
		for (var i = 0; i < bin.length; i++)
			bytes[i] = bin.charCodeAt(i);
	}

	var blob = new Blob([ isBase64 ? bytes : data ], { type: mime });
	var url = URL.createObjectURL(blob);
	var a = E('a', { 'href': url, 'download': name, 'style': 'display:none' });

	document.body.appendChild(a);
	a.click();
	document.body.removeChild(a);
	window.setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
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
	svgDataUrl: svgDataUrl,
	downloadData: downloadData,

	sizeSelect: function() {
		var sel = E('select', { 'class': 'cbi-input-select' }, [ 1, 2, 4, 6, 8, 10, 12, 16, 20 ].map(function(n) {
			return E('option', { 'value': String(n) }, String(n));
		}));
		sel.value = '8';
		return sel;
	},

	levelSelect: function() {
		var sel = E('select', { 'class': 'cbi-input-select' }, [ 'L', 'M', 'Q', 'H' ].map(function(n) {
			return E('option', { 'value': n }, n);
		}));
		sel.value = 'M';
		return sel;
	},

	field: function(title, node) {
		return E('div', { 'style': 'margin-top:15px' }, [
			E('label', { 'class': 'cbi-value-title', 'style': 'display:block; float:none; width:auto' }, title),
			node
		]);
	},

	/* Предупреждение, если на роутере не установлен qrencode */
	statusWarning: function(available) {
		if (available !== false)
			return E('div');
		return E('div', { 'class': 'alert-message warning' },
			'Пакет qrencode не установлен: выполните «apk add qrencode» (или «opkg install qrencode»).');
	},

	/* Блок с картинкой, текстом кода и кнопками скачивания */
	resultNodes: function(image, content, fileBase, extraButtons) {
		var buttons = [
			E('button', {
				'class': 'btn cbi-button',
				'click': function() { downloadData(fileBase + '.svg', 'image/svg+xml', image, true); }
			}, 'Скачать SVG')
		].concat(extraButtons || []);

		return [
			E('img', {
				'src': svgDataUrl(image),
				'alt': 'QR',
				'style': 'display:block; width:220px; max-width:100%; height:auto; margin:10px auto; background:#fff; image-rendering:pixelated'
			}),
			E('div', { 'style': 'text-align:left' }, [
				E('b', {}, 'QR-код:'),
				E('pre', { 'style': PRE_STYLE }, [ E('code', {}, content) ])
			]),
			E('div', { 'class': 'right', 'style': 'margin-top:10px' }, buttons)
		];
	},

	/* Показ результата/ошибки в контейнере alert-message */
	showResult: function(box, ok, title, nodes) {
		box.style.display = '';
		box.className = 'alert-message ' + (ok ? 'success' : 'error');
		while (box.firstChild)
			box.removeChild(box.firstChild);
		box.appendChild(E('p', {}, title));
		(nodes || []).forEach(function(n) { box.appendChild(n); });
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
				if (!r || !r.ok || !r.image)
					throw new Error((r && r.error) || 'Не удалось создать QR-код');

				self.showResult(box, true, 'Контекст QR-кода: ' + req.context,
					self.resultNodes(r.image, r.content || req.content, req.fileBase || ('qr-' + req.kind), req.extraButtons));
			}).catch(function(e) {
				self.showResult(box, false, 'Ошибка: ' + errorText(e));
			}).finally(function() {
				button.disabled = false;
				button.textContent = 'Создать QR-код';
			});
		});
	}
});
