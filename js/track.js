// Repair tracker. Looks up a ticket through the Google Apps Script in RepairLookup.gs
(function () {
  var SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwuwZUJAWe-NF26I6FJFCLt8sZKNSCpXAzjIqLZVQz7o_-_YYsJC0y7XIi9zDbrxKkZLA/exec';
  var spanish = document.documentElement.lang === 'es';

  // The sheet answers in English, so its words are translated here
  var ES = {
    'Received': 'Recibida', 'Diagnosing': 'En diagnóstico', 'In Progress': 'En proceso', 'Diagnosing / In Progress': 'En diagnóstico / En proceso',
    'Awaiting Parts': 'Esperando piezas', 'Ready for Pickup': 'Lista para recoger', 'Completed': 'Entregada',
    'Not yet updated': 'Sin actualizar todavía', 'TBD': 'Por confirmar'
  };
  var MONTHS = { Jan: 'ene', Feb: 'feb', Mar: 'mar', Apr: 'abr', May: 'may', Jun: 'jun', Jul: 'jul', Aug: 'ago', Sep: 'sep', Oct: 'oct', Nov: 'nov', Dec: 'dic' };
  var NOT_FOUND = spanish
    ? 'No encontré ningún arreglo con esos datos. Revisa tu número de ticket y el teléfono o correo que diste al dejar la PC.'
    : 'No repair matches those details. Check your ticket number and the phone or email you gave at drop-off.';
  var FAILED = spanish
    ? 'No pude chequear el estado. Prueba otra vez o mándame un texto al (813) 444-3599.'
    : "I couldn't check the status. Try again, or text me at (813) 444-3599.";

  function say(text) {
    if (!spanish) return text;
    var date = text.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/);
    return date ? date[2] + ' ' + MONTHS[date[1]] + ' ' + date[3] : ES[text] || text;
  }

  var form = document.getElementById('lookup-form');
  var error = document.getElementById('lookup-error');
  var result = document.getElementById('lookup-result');
  var button = form.querySelector('[type="submit"]');
  var label = button.textContent;

  function put(id, value, fallback) { document.getElementById(id).textContent = say(String(value || fallback)); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    error.hidden = result.hidden = true;
    button.disabled = true;
    button.textContent = button.dataset.sending;
    var query = new URLSearchParams({ ticket: form.ticket.value.trim(), contact: form.contact.value.trim() });
    fetch(SCRIPT_URL + '?' + query)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data.success) {
          put('result-status', data.status, 'Not yet updated');
          put('result-start', data.startDate, 'TBD');
          put('result-completion', data.estCompletion, 'TBD');
          result.hidden = false;
        } else {
          error.textContent = /no matching/i.test(data.error || '') ? NOT_FOUND : FAILED;
          error.hidden = false;
        }
      })
      .catch(function () { error.textContent = FAILED; error.hidden = false; })
      .then(function () { button.disabled = false; button.textContent = label; });
  });
})();
