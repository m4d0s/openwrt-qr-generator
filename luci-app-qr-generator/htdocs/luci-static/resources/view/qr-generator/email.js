'use strict';
'require view';
'require qr-generator.common as qrc';

function mailto(to, subject, body) {
	var url = 'mailto:' + encodeURI(to || '').replace(/[#?&]/g, encodeURIComponent);
	var q = [];
	if (subject) q.push('subject=' + encodeURIComponent(subject));
	if (body) q.push('body=' + encodeURIComponent(body.replace(/\r?\n/g, '\r\n')));
	if (q.length) url += '?' + q.join('&');
	return url;
}

return view.extend({
	load: function() {
		return qrc.status();
	},

	render: function(available) {
		var result = E('div', { 'class': 'alert-message', 'style': 'display:none; margin-top:15px' });
		var to = E('input', { 'type': 'email', 'class': 'cbi-input-text', 'style': 'width:100%', 'placeholder': 'Адрес получателя' });
		var subject = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'style': 'width:100%', 'placeholder': 'Тема' });
		var body = E('textarea', { 'class': 'cbi-input-textarea', 'style': 'width:100%; min-height:100px', 'placeholder': 'Текст письма' });
		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var t = to.value.trim();
			if (!t && !subject.value.trim() && !body.value.trim())
				throw new Error('Заполните хотя бы одно поле');
			if (t && !/^[^\s@,;?]+@[^\s@,;?]+$/.test(t))
				throw new Error('Некорректный адрес: ' + t);
			var content = mailto(t, subject.value.trim(), body.value.trim());
			return { kind: 'email', content: content, size: +size.value, level: level.value, context: 'письмо' + (t ? ' для ' + t : ''), fileBase: 'qr-email' };
		});

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Электронная почта'),
			E('p', {}, 'QR-код со ссылкой mailto для быстрого написания письма.'),
			qrc.statusWarning(available),
			E('div', { 'class': 'cbi-section' }, [
				qrc.field('Получатель', to),
				qrc.field('Тема', subject),
				qrc.field('Текст письма', body),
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
