'use strict';
'require view';
'require qr-generator.common as qrc';

/* [код, подпись]; '' — «Другой»: код вводится вручную */
var COUNTRIES = [
	[ '7', 'Россия +7' ],
	[ '7', 'Казахстан +7' ],
	[ '375', 'Беларусь +375' ],
	[ '380', 'Украина +380' ],
	[ '998', 'Узбекистан +998' ],
	[ '996', 'Кыргызстан +996' ],
	[ '992', 'Таджикистан +992' ],
	[ '993', 'Туркменистан +993' ],
	[ '374', 'Армения +374' ],
	[ '994', 'Азербайджан +994' ],
	[ '995', 'Грузия +995' ],
	[ '373', 'Молдова +373' ],
	[ '371', 'Латвия +371' ],
	[ '370', 'Литва +370' ],
	[ '372', 'Эстония +372' ],
	[ '358', 'Финляндия +358' ],
	[ '48', 'Польша +48' ],
	[ '49', 'Германия +49' ],
	[ '44', 'Великобритания +44' ],
	[ '33', 'Франция +33' ],
	[ '39', 'Италия +39' ],
	[ '34', 'Испания +34' ],
	[ '90', 'Турция +90' ],
	[ '381', 'Сербия +381' ],
	[ '972', 'Израиль +972' ],
	[ '971', 'ОАЭ +971' ],
	[ '86', 'Китай +86' ],
	[ '66', 'Таиланд +66' ],
	[ '1', 'США и Канада +1' ],
	[ '', 'Другой код' ]
];

/*
 * Номер в международном формате: +<код><номер>.
 * Номер, начатый с «+», берётся как есть. Иначе отбрасывается междугородний префикс:
 * «8» для +7 (8 900… → +7 900…) и ведущий «0» для остальных, кроме Италии, где 0 — часть номера.
 */
function intlNumber(code, raw) {
	var v = raw.trim();
	var digits = v.replace(/\D/g, '');

	if (!digits)
		throw new Error('введите номер телефона.');

	if (v[0] == '+')
		return '+' + digits;

	if (!/^\d{1,4}$/.test(code))
		throw new Error('укажите код страны цифрами, например 7 или 375.');

	if (code == '7' && digits.length == 11 && /^[78]/.test(digits))
		digits = digits.slice(1);
	else if (code != '39' && code != '7' && digits[0] == '0')
		digits = digits.slice(1);

	if (digits.length < 4)
		throw new Error('слишком короткий номер: ' + v + '.');

	return '+' + code + digits;
}

function input(placeholder, style) {
	return E('input', { 'type': 'text', 'class': 'cbi-input-text', 'placeholder': placeholder, 'style': style || '' });
}

return view.extend({
	load: function() {
		return qrc.status();
	},

	render: function(available) {
		var result = E('div', { 'style': 'display:none' });

		var mode = E('select', { 'class': 'cbi-input-select' }, [
			E('option', { 'value': 'tel' }, 'Звонок'),
			E('option', { 'value': 'sms' }, 'SMS')
		]);

		var country = E('select', { 'class': 'cbi-input-select', 'style': 'flex:0 0 11em; width:11em; min-width:0; max-width:45%; margin:0' },
			COUNTRIES.map(function(c, i) { return E('option', { 'value': String(i) }, c[1]); }));
		var customCode = input('код', 'flex:0 0 5em; width:5em; min-width:0; margin:0; display:none');
		customCode.setAttribute('inputmode', 'numeric');
		var number = input('900 123-45-67', 'flex:1 1 0; width:auto; min-width:0; max-width:none; margin:0');
		number.setAttribute('inputmode', 'tel');
		number.setAttribute('autocomplete', 'tel-national');

		var ext = input('Необязательно', 'width:100%; max-width:12em');
		ext.setAttribute('inputmode', 'numeric');
		var message = E('textarea', { 'class': 'cbi-input-textarea', 'style': 'width:100%; min-height:100px', 'placeholder': 'Текст сообщения (необязательно)' });

		var preview = E('div', { 'class': 'cbi-value-description', 'style': 'word-break:break-all' });

		/* Цифры, пробел, + - ( ) — как в поле телефона визитки */
		function filter(el, re) {
			el.addEventListener('input', function() {
				var clean = el.value.replace(re, '');
				if (clean !== el.value)
					el.value = clean;
			});
		}
		filter(number, /[^0-9+\-() ]/g);
		filter(customCode, /[^0-9]/g);
		filter(ext, /[^0-9]/g);

		function code() {
			var c = COUNTRIES[+country.value];
			return c[0] || customCode.value.replace(/^\+/, '').trim();
		}

		function build() {
			var n = intlNumber(code(), number.value);
			if (mode.value == 'tel') {
				/* Запятая — пауза: после соединения телефон сам наберёт добавочный */
				var e = ext.value.trim();
				return 'tel:' + n + (e ? ',' + e : '');
			}
			/* SMSTO:номер:текст — формат, который понимают камеры iPhone и Android */
			var m = message.value.replace(/\r\n|\r/g, '\n').trim();
			return 'SMSTO:' + n + (m ? ':' + m : '');
		}

		function update() {
			customCode.style.display = COUNTRIES[+country.value][0] ? 'none' : '';
			extRow.style.display = mode.value == 'tel' ? '' : 'none';
			messageRow.style.display = mode.value == 'sms' ? '' : 'none';

			var text;
			try {
				text = number.value.trim() ? 'Получится: ' + build() : '';
			}
			catch (e) {
				text = 'Ошибка: ' + qrc.errorText(e);
			}
			preview.textContent = text;
		}

		var extRow = qrc.field('Добавочный', ext, 'Телефон наберёт его после соединения (через паузу).');
		var messageRow = qrc.field('Сообщение', message, 'Откроется готовое SMS — останется нажать «Отправить».');

		[ mode, country ].forEach(function(el) { el.addEventListener('change', update); });
		[ customCode, number, ext, message ].forEach(function(el) { el.addEventListener('input', update); });

		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();
		var button = E('button', { 'class': 'btn cbi-button cbi-button-action' }, 'Создать QR-код');

		qrc.bindGenerate(button, result, function() {
			var content = build();
			var n = intlNumber(code(), number.value);
			return {
				kind: 'text',
				content: content,
				size: +size.value,
				level: level.value,
				context: (mode.value == 'tel' ? 'звонок на ' : 'SMS на ') + n,
				fileBase: (mode.value == 'tel' ? 'qr-tel-' : 'qr-sms-') + n.replace(/\D/g, '')
			};
		});

		update();

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Телефон'),
			E('div', { 'class': 'cbi-map-descr' }, 'QR-код для звонка или SMS: после сканирования телефон предложит позвонить или откроет готовое сообщение.'),
			qrc.statusWarning(available),
			E('div', { 'class': 'cbi-section' }, [
				qrc.field('Действие', mode),
				qrc.field('Номер', E('div', {}, [
					E('div', { 'style': 'display:flex; flex-wrap:nowrap; align-items:center; gap:6px; width:100%; max-width:520px; box-sizing:border-box' }, [ country, customCode, number ]),
					preview
				]), 'Можно ввести и целиком с «+» — тогда код страны из списка не используется.'),
				extRow,
				messageRow,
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
