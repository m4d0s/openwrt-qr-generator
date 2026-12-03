'use strict';
'require view';
'require qr-generator.common as qrc';

var PHONE_TYPES = [ [ 'CELL', 'Мобильный' ], [ 'WORK', 'Рабочий' ], [ 'HOME', 'Домашний' ], [ 'FAX', 'Факс' ] ];
var EMAIL_TYPES = [ [ 'WORK', 'Рабочий' ], [ 'HOME', 'Личный' ] ];

var BS = String.fromCharCode(92);	/* обратный слеш */

/*
 * Экранирование значений vCard.
 * 3.0/4.0 (RFC 2426/6350): \ ; , и перевод строки.
 * 2.1: только ; (запятая и \ там не служебные), переводы строк заменяются пробелом.
 */
function esc(version, value) {
	value = String(value).replace(/\r\n|\r|\n/g, '\n');
	if (version == '2.1')
		return value.split(';').join(BS + ';').replace(/\n/g, ' ');
	return value
		.split(BS).join(BS + BS)
		.split(';').join(BS + ';')
		.split(',').join(BS + ',')
		.split('\n').join(BS + 'n');
}

/* В vCard 2.1 не-ASCII текст требует явной кодировки */
function charset(version, value) {
	return (version == '2.1' && /[^\x00-\x7f]/.test(value)) ? ';CHARSET=UTF-8' : '';
}

function prop(version, name, value) {
	return name + charset(version, value) + ':' + value;
}

function buildVCard(version, c) {
	var lines = [ 'BEGIN:VCARD', 'VERSION:' + version ];
	var fn = [ c.last, c.first, c.middle ].filter(Boolean).join(' ');

	/* N: Фамилия;Имя;Отчество;Префикс;Суффикс — каждая часть экранируется отдельно */
	var n = [ c.last, c.first, c.middle, '', '' ].map(function(p) { return esc(version, p); }).join(';');
	lines.push(prop(version, 'N', n));
	lines.push(prop(version, 'FN', esc(version, fn)));

	if (c.org)
		lines.push(prop(version, 'ORG', esc(version, c.org)));
	if (c.title)
		lines.push(prop(version, 'TITLE', esc(version, c.title)));

	c.phones.forEach(function(p) {
		var v = p.value.trim();
		if (!v) return;
		if (version == '2.1')
			lines.push('TEL;' + p.type + ':' + v);
		else if (version == '3.0')
			lines.push('TEL;TYPE=' + p.type + (p.type == 'CELL' ? ',VOICE' : '') + ':' + esc(version, v));
		else
			lines.push('TEL;VALUE=uri;TYPE=' + p.type.toLowerCase() + ':tel:' + v.replace(/[^0-9+*#,;]/g, ''));
	});

	c.emails.forEach(function(e) {
		var v = e.value.trim();
		if (!v) return;
		if (version == '2.1')
			lines.push('EMAIL;INTERNET:' + v);
		else if (version == '3.0')
			lines.push('EMAIL;TYPE=INTERNET,' + e.type + ':' + esc(version, v));
		else
			lines.push('EMAIL;TYPE=' + e.type.toLowerCase() + ':' + esc(version, v));
	});

	c.urls.forEach(function(u) {
		var v = u.value.trim();
		if (!v) return;
		if (!/^[a-z][a-z0-9+.\-]*:/i.test(v))
			v = 'https://' + v;
		lines.push('URL:' + v);
	});

	if (c.note)
		lines.push(prop(version, 'NOTE', esc(version, c.note)));

	lines.push('END:VCARD');
	return lines.join('\r\n');
}

function textInput(placeholder, type) {
	return E('input', { 'type': type || 'text', 'class': 'cbi-input-text', 'placeholder': placeholder });
}

/* Редактируемый список: значения сохраняются в rows при вводе */
function listEditor(rows, placeholder, inputType, types, defaultType, addLabel) {
	var box = E('div');

	function render() {
		while (box.firstChild)
			box.removeChild(box.firstChild);

		rows.forEach(function(row, idx) {
			var children = [];

			if (types) {
				/* Ширины заданы явно: темы LuCI по-разному растягивают select/input */
				var sel = E('select', { 'class': 'cbi-input-select', 'style': 'flex:0 0 9.5em; width:9.5em; min-width:0; max-width:45%; margin:0' },
					types.map(function(t) { return E('option', { 'value': t[0] }, t[1]); }));
				sel.value = row.type;
				sel.addEventListener('change', function() { row.type = sel.value; });
				children.push(sel);
			}

			/* type="tel" многие темы LuCI не стилизуют (поле выглядит как голый браузерный input),
			 * поэтому телефон — обычный text, а цифровую клавиатуру даёт inputmode="tel" */
			var input = textInput(placeholder, inputType == 'tel' ? 'text' : inputType);
			input.style.cssText = 'flex:1 1 0; width:auto; min-width:0; max-width:none; margin:0';
			if (inputType == 'tel') {
				input.setAttribute('inputmode', 'tel');
				input.setAttribute('autocomplete', 'tel');
				/* В номере допустимы только цифры, пробел и + - ( ) , (запятая — пауза перед добавочным) */
				input.addEventListener('input', function() {
					var clean = input.value.replace(/[^0-9+\-() ,]/g, '');
					if (clean !== input.value)
						input.value = clean;
				});
			}
			input.value = row.value;
			input.addEventListener('input', function() { row.value = input.value; });
			input.addEventListener('change', function() { row.value = input.value; });
			children.push(input);

			if (rows.length > 1)
				children.push(E('button', {
					'class': 'btn cbi-button cbi-button-remove',
					'title': 'Удалить',
					'style': 'flex:0 0 auto',
					'click': function(ev) { ev.preventDefault(); rows.splice(idx, 1); render(); }
				}, '✕'));

			box.appendChild(E('div', { 'style': 'display:flex; flex-wrap:nowrap; align-items:center; gap:6px; margin-bottom:6px; width:100%; max-width:520px; box-sizing:border-box' }, children));
		});

		box.appendChild(E('button', {
			'class': 'btn cbi-button cbi-button-add',
			'click': function(ev) { ev.preventDefault(); rows.push({ type: defaultType, value: '' }); render(); }
		}, '+ Добавить ' + addLabel));
	}

	render();
	return box;
}

return view.extend({
	load: function() {
		return qrc.status();
	},

	render: function(available) {
		var result = E('div', { 'style': 'display:none' });

		var versionSelect = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': '3.0' }, '3.0 — рекомендуется'),
			E('option', { 'value': '4.0' }, '4.0'),
			E('option', { 'value': '2.1' }, '2.1 — для старых телефонов')
		]);
		versionSelect.value = '3.0';

		var last = textInput('Иванов');
		var first = textInput('Иван');
		var middle = textInput('Иванович');
		var org = textInput('ООО «Ромашка»');
		var title = textInput('Менеджер');
		var note = E('textarea', { 'class': 'cbi-input-textarea', 'rows': 2, 'placeholder': 'Необязательно' });

		var phones = [ { type: 'CELL', value: '' } ];
		var emails = [ { type: 'WORK', value: '' } ];
		var urls = [ { type: '', value: '' } ];

		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action important' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var version = versionSelect.value;
			var c = {
				last: last.value.trim(), first: first.value.trim(), middle: middle.value.trim(),
				org: org.value.trim(), title: title.value.trim(), note: note.value.trim(),
				phones: phones, emails: emails, urls: urls
			};

			var badPhone = phones.filter(function(p) {
				var v = p.value.trim();
				return v && v.replace(/\D/g, '').length < 3;
			})[0];
			if (badPhone)
				throw new Error('некорректный номер телефона: ' + badPhone.value.trim());

			if (!c.last && !c.first)
				throw new Error('укажите хотя бы фамилию или имя: без них телефоны не сохранят контакт.');

			var content = buildVCard(version, c);
			var bytes = new TextEncoder().encode(content).length;
			if (bytes > 2953)
				throw new Error('визитка занимает ' + bytes + ' байт, а QR-код вмещает не более 2953.');

			var name = [ c.last, c.first, c.middle ].filter(Boolean).join(' ');
			var file = 'contact-' + name.replace(/[^\wа-яё.-]+/gi, '_');

			return {
				kind: 'vcard',
				content: content,
				size: +size.value,
				level: level.value,
				context: 'Визитка ' + name,
				fileBase: file,
				details: E('p', { 'style': 'margin:0 0 6px 0' }, [
					E('b', {}, name), c.title || c.org ? E('br') : '',
					[ c.title, c.org ].filter(Boolean).join(', ')
				]),
				extraButtons: [
					E('button', {
						'class': 'btn cbi-button',
						'click': function(ev) { ev.preventDefault(); qrc.downloadData(file + '.vcf', 'text/vcard;charset=utf-8', content); }
					}, 'Скачать .vcf')
				]
			};
		});

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Визитка'),
			E('div', { 'class': 'cbi-map-descr' }, 'QR-код с контактом vCard: после сканирования телефон предложит сохранить контакт.'),
			qrc.statusWarning(available),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, 'Параметры QR-кода'),
				qrc.field('Версия vCard', versionSelect),
				qrc.field('Размер', size),
				qrc.field('Коррекция ошибок', level, 'Чем выше уровень, тем крупнее код, но тем лучше он читается при повреждении.')
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, 'Контакт'),
				qrc.field('Фамилия', last),
				qrc.field('Имя', first),
				qrc.field('Отчество', middle),
				qrc.field('Организация', org),
				qrc.field('Должность', title)
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, 'Связь'),
				qrc.field('Телефоны', listEditor(phones, '+7 900 123-45-67', 'tel', PHONE_TYPES, 'CELL', 'телефон')),
				qrc.field('E-mail', listEditor(emails, 'ivan@example.com', 'email', EMAIL_TYPES, 'WORK', 'e-mail')),
				qrc.field('Сайты', listEditor(urls, 'example.com', 'url', null, '', 'сайт')),
				qrc.field('Заметка', note)
			]),

			E('div', { 'class': 'cbi-page-actions' }, [ button ]),
			result
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
