'use strict';
'require view';
'require ui';
'require qr-generator.common as qrc';

var ENC_NAMES = {
	'none': 'Открытая',
	'owe': 'OWE (открытая, шифрованная)',
	'psk': 'WPA-PSK',
	'psk2': 'WPA2-PSK',
	'psk-mixed': 'WPA/WPA2-PSK',
	'sae': 'WPA3-SAE',
	'sae-mixed': 'WPA2/WPA3',
	'wep': 'WEP',
	'wep-open': 'WEP',
	'wep-shared': 'WEP'
};

function encName(enc) {
	var base = String(enc || 'none').split('+')[0];
	return ENC_NAMES[base] || enc;
}

function showQR(net, button, size, level) {
	button.disabled = true;
	button.textContent = 'Создание...';

	return qrc.wifiGenerate(net.id, +size.value, level.value).then(function(r) {
		if (!r || !r.ok || !qrc.isMatrix(r.matrix))
			throw new Error((r && r.error) || 'Не удалось создать QR-код');

		var title = r.ssid || net.ssid;

		ui.showModal('Контекст QR-кода: Wi-Fi ' + title, [
			E('div', {}, qrc.resultNodes(r.matrix, r.content, 'wifi-' + (title || net.id).replace(/[^\w.-]+/g, '_'), +size.value, [],
				E('p', { 'style': 'margin:0 0 6px 0' }, [ 'Сеть: ', E('b', {}, title), E('br'), 'Защита: ' + encName(r.encryption) ]))),
			E('div', { 'class': 'right', 'style': 'margin-top:15px' }, [
				E('button', { 'class': 'btn cbi-button', 'click': ui.hideModal }, 'Закрыть')
			])
		], 'qr-wifi-modal');
	}).catch(function(e) {
		ui.addNotification(null, E('p', {}, 'Ошибка: ' + qrc.errorText(e)), 'danger');
	}).finally(function() {
		button.disabled = false;
		button.textContent = 'Показать QR';
	});
}

return view.extend({
	load: function() {
		return Promise.all([
			qrc.status(),
			qrc.wifiList().catch(function(e) {
				return { error: qrc.errorText(e) };
			})
		]);
	},

	render: function(data) {
		var available = data[0];
		var networks = Array.isArray(data[1]) ? data[1] : [];
		var listError = (data[1] && data[1].error) ? data[1].error : null;

		var size = qrc.sizeSelect();
		var level = qrc.levelSelect();

		var rows = networks.map(function(net) {
			var button = E('button', { 'class': 'btn cbi-button cbi-button-action' }, 'Показать QR');
			button.addEventListener('click', function(ev) {
				ev.preventDefault();
				showQR(net, button, size, level);
			});

			return E('tr', { 'class': 'tr' }, [
				E('td', { 'class': 'td' }, (net.ssid || '(без имени)') + (net.hidden ? ' (скрытая)' : '')),
				E('td', { 'class': 'td' }, encName(net.encryption)),
				E('td', { 'class': 'td' }, net.device ? net.id + ' (' + net.device + ')' : net.id),
				E('td', { 'class': 'td' }, button)
			]);
		});

		var body;
		if (listError)
			body = E('div', { 'class': 'alert-message error' }, 'Не удалось загрузить список точек доступа: ' + listError);
		else if (!rows.length)
			body = E('p', {}, 'Включённые точки доступа не найдены.');
		else
			body = E('table', { 'class': 'table' }, [
				E('tr', { 'class': 'tr table-titles' }, [
					E('th', { 'class': 'th' }, 'Имя сети'),
					E('th', { 'class': 'th' }, 'Защита'),
					E('th', { 'class': 'th' }, 'Интерфейс'),
					E('th', { 'class': 'th' }, 'Действие')
				])
			].concat(rows));

		return E('div', { 'class': 'cbi-map' }, [
			E('h2', {}, 'Wi-Fi'),
			E('p', {}, 'QR-коды для подключения к точкам доступа роутера. Пароль берётся из настроек Wi-Fi, вводить его не нужно.'),
			qrc.statusWarning(available),
			E('div', { 'class': 'cbi-section' }, [
				qrc.field('Размер', size),
				qrc.field('Коррекция ошибок', level)
			]),
			body
		]);
	},

	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
