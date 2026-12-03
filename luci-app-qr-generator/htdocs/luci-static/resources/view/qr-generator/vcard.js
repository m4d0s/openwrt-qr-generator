'use strict';
'require view';
'require qr-generator.common as qrc';

var PHONE_TYPES = [ [ 'CELL', 'Мобильный' ], [ 'WORK', 'Рабочий' ], [ 'HOME', 'Домашний' ], [ 'FAX', 'Факс' ] ];
var URL_SCHEMES = [ [ 'https://', 'https://' ], [ 'http://', 'http://' ], [ '', 'Своя' ] ];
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

/* Тип для параметров: 2.1 — «;WORK», 3.0 — «;TYPE=WORK», 4.0 — «;TYPE=work» */
function typeParam(version, type) {
	if (!type) return '';
	if (version == '2.1') return ';' + type;
	if (version == '3.0') return ';TYPE=' + type;
	return ';TYPE=' + type.toLowerCase();
}

/*
 * Дата из формы ({ y, m, d }, год может отсутствовать) в формат версии:
 * 2.1/3.0 — 1990-12-03, 4.0 — 19901203 или --1203 без года (RFC 6350).
 */
function formatDate(version, dt) {
	if (version == '4.0')
		return (dt.y || '--') + dt.m + dt.d;
	return dt.y + '-' + dt.m + '-' + dt.d;
}

function buildVCard(version, c) {
	var lines = [ 'BEGIN:VCARD', 'VERSION:' + version ];
	var fn = [ c.last, c.first, c.middle ].filter(Boolean).join(' ');

	/* N: Фамилия;Имя;Отчество;Префикс;Суффикс — каждая часть экранируется отдельно */
	var n = [ c.last, c.first, c.middle, '', '' ].map(function(p) { return esc(version, p); }).join(';');
	lines.push(prop(version, 'N', n));
	lines.push(prop(version, 'FN', esc(version, fn)));

	if (c.nickname && version != '2.1')
		lines.push(prop(version, 'NICKNAME', esc(version, c.nickname)));

	/* ORG: Организация;Отдел */
	if (c.org || c.dept)
		lines.push(prop(version, 'ORG', [ c.org, c.dept ].filter(function(p, i) { return p || i == 0; })
			.map(function(p) { return esc(version, p); }).join(';')));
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
			lines.push('EMAIL;INTERNET;' + e.type + ':' + v);
		else if (version == '3.0')
			lines.push('EMAIL;TYPE=INTERNET,' + e.type + ':' + esc(version, v));
		else
			lines.push('EMAIL;TYPE=' + e.type.toLowerCase() + ':' + esc(version, v));
	});

	/* ADR: а/я;доп. адрес;улица;город;регион;индекс;страна */
	var a = c.adr;
	if (a.street || a.city || a.region || a.zip || a.country)
		lines.push(prop(version, 'ADR' + typeParam(version, a.type),
			[ '', '', a.street, a.city, a.region, a.zip, a.country ].map(function(p) { return esc(version, p); }).join(';')));

	c.urls.forEach(function(u) {
		var v = u.value.trim();
		if (!v) return;
		/* Протокол из списка, если в адресе его ещё нет; «Своя» — как введено (без схемы — https://) */
		if (!/^[a-z][a-z0-9+.\-]*:/i.test(v))
			v = (u.type || 'https://') + v.replace(/^\/\//, '');
		/* Кириллический домен — в punycode, кириллица и спецсимволы в пути — в %XX */
		try { v = new URL(v).href; } catch (e) {}
		lines.push('URL:' + v);
	});

	/* Мессенджеры — обычными ссылками: их открывает любой телефон, в отличие от IMPP/X-SOCIALPROFILE */
	if (c.telegram)
		lines.push('URL:' + c.telegram);
	if (c.whatsapp)
		lines.push('URL:' + c.whatsapp);

	if (c.bday)
		lines.push('BDAY:' + formatDate(version, c.bday));
	if (version == '4.0' && c.anniversary)
		lines.push('ANNIVERSARY:' + formatDate(version, c.anniversary));
	if (version == '4.0' && c.gender)
		lines.push('GENDER:' + c.gender);

	if (c.note)
		lines.push(prop(version, 'NOTE', esc(version, c.note)));

	lines.push('END:VCARD');
	return lines.join('\r\n');
}

/* ДД.ММ.ГГГГ, ДД.ММ или ГГГГ-ММ-ДД → { y, m, d }; пусто → null; ошибка → исключение */
function parseDate(raw, label, needYear) {
	raw = raw.trim();
	if (!raw)
		return null;

	var m, y, mo, d;
	if ((m = raw.match(/^(\d{1,2})[.\/-](\d{1,2})(?:[.\/-](\d{4}))?$/)))
		d = m[1], mo = m[2], y = m[3] || '';
	else if ((m = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)))
		y = m[1], mo = m[2], d = m[3];
	else
		throw new Error(label + ': введите дату как ДД.ММ.ГГГГ, например 03.12.1990.');

	if (!y && needYear)
		throw new Error(label + ': без года дату понимает только vCard 4.0 — укажите год или выберите 4.0.');

	var check = new Date(y ? +y : 2000, +mo - 1, +d);	/* 2000 — високосный: 29.02 без года допустим */
	if (check.getMonth() != +mo - 1 || check.getDate() != +d)
		throw new Error(label + ': такой даты нет — ' + raw + '.');

	return { y: y, m: ('0' + mo).slice(-2), d: ('0' + d).slice(-2) };
}

/* Telegram: @name, name, t.me/name или номер телефона → https://t.me/... */
function telegramUrl(raw) {
	var v = raw.trim().replace(/^(https?:\/\/)?(www\.)?(t\.me|telegram\.me)\//i, '').replace(/^@/, '');
	if (!v)
		return '';
	if (/^\+?[\d\s()\-]+$/.test(v)) {
		var digits = v.replace(/\D/g, '');
		if (digits.length < 7)
			throw new Error('Telegram: некорректный номер — ' + raw.trim() + '.');
		return 'https://t.me/+' + digits;
	}
	if (!/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(v))
		throw new Error('Telegram: имя пользователя — от 5 латинских букв, цифр или «_», например @ivanov.');
	return 'https://t.me/' + v;
}

/* WhatsApp: номер в международном формате → https://wa.me/79001234567 */
function whatsappUrl(raw) {
	var link = /^(https?:\/\/)?(wa\.me\/|api\.whatsapp\.com\/send\?phone=)/i;
	var isLink = link.test(raw.trim());
	var v = raw.trim().replace(link, '');
	if (!v)
		return '';
	var digits = v.replace(/\D/g, '');
	/* Без «+» не понять код страны: 8 900… в WhatsApp не сработает, нужен +7 900… */
	if (!/^\+?[\d\s()\-]+$/.test(v) || digits.length < 7 || (!isLink && v[0] != '+'))
		throw new Error('WhatsApp: укажите номер с кодом страны через «+», например +7 900 123-45-67.');
	return 'https://wa.me/' + digits;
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
		var nickname = textInput('Ваня');
		var org = textInput('ООО «Ромашка»');
		var dept = textInput('Отдел продаж');
		var title = textInput('Менеджер');
		var bday = textInput('ДД.ММ.ГГГГ');
		var anniversary = textInput('ДД.ММ.ГГГГ или ДД.ММ');
		var gender = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': '' }, 'Не указан'),
			E('option', { 'value': 'M' }, 'Мужской'),
			E('option', { 'value': 'F' }, 'Женский')
		]);

		var adrType = E('select', { 'class': 'cbi-input-select' },
			[ [ 'WORK', 'Рабочий' ], [ 'HOME', 'Домашний' ] ].map(function(t) { return E('option', { 'value': t[0] }, t[1]); }));
		var street = textInput('ул. Ленина, д. 1, кв. 2');
		var city = textInput('Москва');
		var region = textInput('Необязательно');
		var zip = textInput('101000');
		zip.setAttribute('inputmode', 'numeric');
		var country = textInput('Россия');

		var telegram = textInput('@username или номер');
		var whatsapp = textInput('+7 900 123-45-67');
		whatsapp.setAttribute('inputmode', 'tel');
		var note = E('textarea', { 'class': 'cbi-input-textarea', 'rows': 2, 'placeholder': 'Необязательно' });

		var phones = [ { type: 'CELL', value: '' } ];
		var emails = [ { type: 'WORK', value: '' } ];
		var urls = [ { type: 'https://', value: '' } ];

		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action important' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var version = versionSelect.value;
			var c = {
				last: last.value.trim(), first: first.value.trim(), middle: middle.value.trim(),
				nickname: nickname.value.trim(), org: org.value.trim(), dept: dept.value.trim(),
				title: title.value.trim(), note: note.value.trim(),
				phones: phones, emails: emails, urls: urls,
				adr: {
					type: adrType.value, street: street.value.trim(), city: city.value.trim(),
					region: region.value.trim(), zip: zip.value.trim(), country: country.value.trim()
				},
				bday: parseDate(bday.value, 'День рождения', version != '4.0'),
				anniversary: version == '4.0' ? parseDate(anniversary.value, 'Годовщина', false) : null,
				gender: version == '4.0' ? gender.value : '',
				telegram: telegramUrl(telegram.value),
				whatsapp: whatsappUrl(whatsapp.value)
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

		/* Поля, которые есть не во всех версиях vCard, показываются только для подходящей версии */
		var nicknameRow = qrc.field('Псевдоним', nickname);
		var bdayRow = qrc.field('День рождения', bday);
		var anniversaryRow = qrc.field('Годовщина', anniversary);
		var genderRow = qrc.field('Пол', gender);
		var bdayHint = bdayRow.querySelector('.cbi-value-field').appendChild(E('div', { 'class': 'cbi-value-description' }));

		function updateVersion() {
			var v = versionSelect.value;
			nicknameRow.style.display = v == '2.1' ? 'none' : '';
			anniversaryRow.style.display = v == '4.0' ? '' : 'none';
			genderRow.style.display = v == '4.0' ? '' : 'none';
			bday.placeholder = v == '4.0' ? 'ДД.ММ.ГГГГ или ДД.ММ' : 'ДД.ММ.ГГГГ';
			bdayHint.textContent = v == '4.0' ? 'Год можно не указывать.' : 'Дату без года понимает только vCard 4.0.';
		}
		versionSelect.addEventListener('change', updateVersion);
		updateVersion();

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Визитка'),
			E('div', { 'class': 'cbi-map-descr' }, 'QR-код с контактом vCard: после сканирования телефон предложит сохранить контакт.'),
			qrc.statusWarning(available),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, 'Параметры QR-кода'),
				qrc.field('Версия vCard', versionSelect, 'Поля формы зависят от версии: псевдоним — с 3.0, годовщина и пол — только в 4.0.'),
				qrc.field('Размер', size),
				qrc.field('Коррекция ошибок', level, 'Чем выше уровень, тем крупнее код, но тем лучше он читается при повреждении.')
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, 'Контакт'),
				qrc.field('Фамилия', last),
				qrc.field('Имя', first),
				qrc.field('Отчество', middle),
				nicknameRow,
				qrc.field('Организация', org),
				qrc.field('Отдел', dept),
				qrc.field('Должность', title),
				bdayRow,
				anniversaryRow,
				genderRow
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, 'Связь'),
				qrc.field('Телефоны', listEditor(phones, '+7 900 123-45-67', 'tel', PHONE_TYPES, 'CELL', 'телефон')),
				qrc.field('E-mail', listEditor(emails, 'ivan@example.com', 'email', EMAIL_TYPES, 'WORK', 'e-mail')),
				qrc.field('Сайты', listEditor(urls, 'example.com', 'url', URL_SCHEMES, 'https://', 'сайт')),
				qrc.field('Telegram', telegram),
				qrc.field('WhatsApp', whatsapp, 'Номер с кодом страны. Мессенджеры записываются ссылками t.me и wa.me — их открывает любой телефон.'),
				qrc.field('Заметка', note)
			]),

			E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, 'Адрес'),
				qrc.field('Тип', adrType),
				qrc.field('Улица, дом', street),
				qrc.field('Город', city),
				qrc.field('Регион', region),
				qrc.field('Индекс', zip),
				qrc.field('Страна', country)
			]),

			E('div', { 'class': 'cbi-page-actions' }, [ button ]),
			result
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
