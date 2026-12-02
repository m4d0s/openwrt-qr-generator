'use strict';
'require view';
'require qr-generator.common as qrc';

return view.extend({
	load: function() {
		return qrc.status();
	},

	render: function(available) {
		var result = E('div', { 'class': 'alert-message', 'style': 'display:none; margin-top:15px' });
		var content = E('textarea', {
			'class': 'cbi-input-textarea',
			'style': 'width:100%; min-height:120px',
			'placeholder': 'Введите текст для QR-кода'
		});
		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var text = content.value;
			if (!text.trim())
				throw new Error('Введите текст');
			return { kind: 'text', content: text, size: +size.value, level: level.value, context: text.length > 80 ? text.substr(0, 80) + '…' : text, fileBase: 'qr-text' };
		});

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Текст'),
			E('p', {}, 'QR-код из произвольного текста.'),
			qrc.statusWarning(available),
			E('div', { 'class': 'cbi-section' }, [
				qrc.field('Текст', content),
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
