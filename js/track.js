// Repair tracker. Looks up a ticket through the Google Apps Script in RepairLookup.gs
(function () {
  var SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbwuwZUJAWe-NF26I6FJFCLt8sZKNSCpXAzjIqLZVQz7o_-_YYsJC0y7XIi9zDbrxKkZLA/exec';
  var spanish = document.documentElement.lang === 'es';

  // The sheet answers in English. Statuses use the words in the page's own list, the rest is translated here
  var ES = {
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

  // Fill the list on the right in orange, up to the step the repair is on.
  // The repair log's choices, in order: Received, Diagnosed, Parts Ordered,
  // In Progress, Ready for Pickup, Complete. It doesn't say whether a job needed
  // parts, so every earlier step fills.
  var steps = Array.prototype.slice.call(document.querySelectorAll('.statuses li'));
  var STEPS = [/received/i, /diagnos/i, /part/i, /progress/i, /ready/i, /complete|picked up/i];
  function stepOf(status) {
    var now = -1;
    STEPS.forEach(function (words, i) { if (words.test(status || '')) now = i; });
    return now;
  }
  function fill(now) {
    steps.forEach(function (li, i) {
      li.style.setProperty('--n', i);
      li.classList.toggle('done', i <= now);
      if (i === now) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    });
  }

  function put(id, value, fallback) { document.getElementById(id).textContent = say(String(value || fallback)); }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    error.hidden = result.hidden = true;
    fill(-1);
    button.disabled = true;
    button.textContent = button.dataset.sending;
    var query = new URLSearchParams({ ticket: form.ticket.value.trim(), contact: form.contact.value.trim() });
    fetch(SCRIPT_URL + '?' + query)
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (data.success) {
          var now = stepOf(data.status);
          put('result-status', now < 0 ? data.status : steps[now].querySelector('h3').textContent, 'Not yet updated');
          put('result-start', data.startDate, 'TBD');
          put('result-completion', data.estCompletion, 'TBD');
          result.hidden = false;
          fill(now);
        } else {
          error.textContent = /no matching/i.test(data.error || '') ? NOT_FOUND : FAILED;
          error.hidden = false;
        }
      })
      .catch(function () { error.textContent = FAILED; error.hidden = false; })
      .then(function () { button.disabled = false; button.textContent = label; });
  });
})();
