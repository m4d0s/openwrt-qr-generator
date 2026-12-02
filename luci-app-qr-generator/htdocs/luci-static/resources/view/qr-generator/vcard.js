'use strict';
'require view';
'require qr-generator.common as qrc';

var PHONE_TYPES = [ [ 'CELL', 'Мобильный' ], [ 'HOME', 'Домашний' ], [ 'WORK', 'Рабочий' ], [ 'FAX', 'Факс' ] ];

/* Экранирование значений: 3.0/4.0 — RFC 2426/6350, 2.1 — только «;» */
function esc(version, value) {
	value = String(value).replace(/\r\n|\r|\n/g, '\n');
	if (version == '2.1')
		return value.replace(/;/g, '\;').replace(/\n/g, ' ');
	return value.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

/* В vCard 2.1 не-ASCII текст требует явной кодировки */
function charset(version, value) {
	return (version == '2.1' && /[^\x00-\x7f]/.test(value)) ? ';CHARSET=UTF-8' : '';
}

function buildVCard(version, fn, org, phones, emails, urls) {
	var lines = [ 'BEGIN:VCARD', 'VERSION:' + version ];

	if (fn) {
		/* N обязателен в 2.1/3.0: всё ФИО кладём в фамилию, чтобы не гадать порядок */
		lines.push('N' + charset(version, fn) + ':' + esc(version, fn) + ';;;;');
		lines.push('FN' + charset(version, fn) + ':' + esc(version, fn));
	}
	else if (version != '4.0') {
		lines.push('N:;;;;');
	}

	if (org)
		lines.push('ORG' + charset(version, org) + ':' + esc(version, org));

	phones.forEach(function(p) {
		var v = p.value.trim();
		if (!v) return;
		if (version == '2.1')
			lines.push('TEL;' + p.type + ':' + v);
		else if (version == '3.0')
			lines.push('TEL;TYPE=' + p.type + ':' + esc(version, v));
		else
			lines.push('TEL;VALUE=uri;TYPE=' + p.type.toLowerCase() + ':tel:' + v.replace(/[^0-9+*#,;]/g, ''));
	});

	emails.forEach(function(e) {
		var v = e.value.trim();
		if (!v) return;
		if (version == '2.1')
			lines.push('EMAIL;INTERNET:' + v);
		else if (version == '3.0')
			lines.push('EMAIL;TYPE=INTERNET:' + esc(version, v));
		else
			lines.push('EMAIL:' + esc(version, v));
	});

	urls.forEach(function(u) {
		var v = u.value.trim();
		if (v) lines.push('URL:' + v);
	});

	lines.push('END:VCARD');
	return lines.join('\r\n');
}

/* Редактируемый список строк: значения сохраняются в rows при вводе */
function listEditor(rows, placeholder, inputType, types, defaultType) {
	var box = E('div', { 'style': 'margin-top:5px' });

	function render() {
		while (box.firstChild)
			box.removeChild(box.firstChild);

		rows.forEach(function(row, idx) {
			var children = [];

			if (types) {
				var sel = E('select', { 'class': 'cbi-input-select', 'style': 'width:auto' },
					types.map(function(t) { return E('option', { 'value': t[0] }, t[1]); }));
				sel.value = row.type;
				sel.addEventListener('change', function() { row.type = sel.value; });
				children.push(sel);
			}

			var input = E('input', { 'type': inputType, 'class': 'cbi-input-text', 'style': 'flex:1; min-width:0', 'placeholder': placeholder });
			input.value = row.value;
			input.addEventListener('input', function() { row.value = input.value; });
			children.push(input);

			children.push(E('button', {
				'class': 'btn cbi-button cbi-button-remove',
				'click': function(ev) { ev.preventDefault(); rows.splice(idx, 1); render(); }
			}, 'Удалить'));

			box.appendChild(E('div', { 'style': 'display:flex; align-items:center; gap:8px; margin-bottom:8px' }, children));
		});

		box.appendChild(E('button', {
			'class': 'btn cbi-button cbi-button-add',
			'click': function(ev) { ev.preventDefault(); rows.push({ type: defaultType, value: '' }); render(); }
		}, '+ Добавить'));
	}

	render();
	return box;
}

return view.extend({
	load: function() {
		return qrc.status();
	},

	render: function(available) {
		var result = E('div', { 'class': 'alert-message', 'style': 'display:none; margin-top:15px' });

		var versionSelect = E('select', { 'class': 'cbi-input-select', 'style': 'max-width:320px' },
			[ '2.1', '3.0', '4.0' ].map(function(v) { return E('option', { 'value': v }, v); }));
		versionSelect.value = '3.0';

		var fnInput = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'style': 'width:100%', 'placeholder': 'Иван Иванов' });
		var orgInput = E('input', { 'type': 'text', 'class': 'cbi-input-text', 'style': 'width:100%', 'placeholder': 'ООО «Ромашка»' });

		var phoneRows = [ { type: 'CELL', value: '' } ];
		var emailRows = [ { type: '', value: '' } ];
		var urlRows = [ { type: '', value: '' } ];

		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var version = versionSelect.value;
			var fn = fnInput.value.trim();
			var org = orgInput.value.trim();

			if (version != '2.1' && !fn)
				throw new Error('для vCard ' + version + ' обязательно поле ФИО (FN).');

			var content = buildVCard(version, fn, org, phoneRows, emailRows, urlRows);
			if (content == buildVCard(version, '', '', [], [], []))
				throw new Error('заполните хотя бы одно поле визитки.');

			var bytes = new TextEncoder().encode(content).length;
			if (bytes > 2953)
				throw new Error('визитка занимает ' + bytes + ' байт, а QR-код вмещает не более 2953.');

			return {
				kind: 'vcard',
				content: content,
				size: +size.value,
				level: level.value,
				context: 'Визитка' + (fn ? ': ' + fn : ''),
				fileBase: 'contact',
				extraButtons: [
					E('button', {
						'class': 'btn cbi-button',
						'click': function() { qrc.downloadData('contact.vcf', 'text/vcard;charset=utf-8', content, false); }
					}, 'Скачать .vcf')
				]
			};
		});

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Визитка'),
			E('p', {}, 'QR-код визитки vCard со списком контактов: ФИО, телефоны, e-mail и сайты.'),
			qrc.statusWarning(available),
			E('div', { 'class': 'cbi-section' }, [
				qrc.field('Версия vCard', versionSelect),
				qrc.field('ФИО', fnInput),
				qrc.field('Организация', orgInput),
				qrc.field('Телефоны', listEditor(phoneRows, 'Номер телефона', 'tel', PHONE_TYPES, 'CELL')),
				qrc.field('Электронные почты', listEditor(emailRows, 'E-mail', 'email', null, '')),
				qrc.field('Сайты', listEditor(urlRows, 'https://example.com', 'url', null, '')),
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
