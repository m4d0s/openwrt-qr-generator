'use strict';
'require view';
'require qr-generator.common as qrc';

return view.extend({
	load: function() {
		return qrc.status();
	},

	render: function(available) {
		var result = E('div', { 'class': 'alert-message', 'style': 'display:none; margin-top:15px' });
		var url = E('input', {
			'type': 'text',
			'class': 'cbi-input-text',
			'style': 'width:100%',
			'placeholder': 'https://example.com'
		});
		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var u = url.value.trim();
			if (!u)
				throw new Error('Введите ссылку');
			/* Без схемы телефоны воспринимают ссылку как обычный текст */
			if (!/^[a-z][a-z0-9+.\-]*:/i.test(u))
				u = 'https://' + u;
			return { kind: 'url', content: u, size: +size.value, level: level.value, context: u, fileBase: 'qr-url' };
		});

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Ссылка'),
			E('p', {}, 'QR-код из веб-ссылки. Если схема не указана, добавляется https://.'),
			qrc.statusWarning(available),
			E('div', { 'class': 'cbi-section' }, [
				qrc.field('Ссылка', url),
				qrc.field('Размер', size),
				qrc.field('Коррекция ошибок', level),
				E('div', { 'style': 'margin-top:20px' }, [ button ]),
				result
			])
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
