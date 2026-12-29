// Services page: pick jobs and watch the labor add up on a repair ticket.
// Prices and times come from the data attributes on the service cards, and all
// the words from services.html, so the Spanish page needs nothing extra here.
(function () {
  var ticket = document.getElementById('ticket');
  if (!ticket) return;
  var find = function (s) { return ticket.querySelector(s); };
  var word = function (k) { return ticket.querySelector('[data-word="' + k + '"]').textContent; };
  var lines = find('.t-lines');
  var where = find('.t-where select');
  var total = find('.t-total strong');
  var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY = 'bbv-ticket';
  var MAX_FANS = 6;

  var jobs = {};
  document.querySelectorAll('[data-job]').forEach(function (card) {
    var link = card.querySelector('h3 a');
    jobs[card.dataset.job] = {
      card: card, name: link.textContent, price: +card.dataset.price, bundle: +card.dataset.bundle,
      min: +card.dataset.min, max: +card.dataset.max, button: card.querySelector('.add')
    };
    link.replaceWith(link.textContent);
  });

  var state = { on: [], gpu: false, fans: 1, at: 'drop' };
  try {
    var saved = JSON.parse(sessionStorage.getItem(KEY));
    if (saved) {
      state.on = saved.on.filter(function (id) { return jobs[id]; });
      state.gpu = !!saved.gpu;
      state.fans = Math.min(MAX_FANS, Math.max(1, saved.fans | 0));
      if (where.querySelector('[value="' + saved.at + '"]')) state.at = saved.at;
    }
  } catch (e) { /* nothing saved, or storage is off */ }

  // A single fan is $10 and every full set of three is $25
  // Files cost less to move or save when there's another repair on the ticket
  // (a fan on its own doesn't count, or adding one would lower the total)
  function bundled(id) {
    return jobs[id].bundle && state.on.some(function (o) { return o !== id && o !== 'fans'; });
  }
  function price(id) {
    if (bundled(id)) return jobs[id].bundle;
    if (id === 'fans') return Math.floor(state.fans / 3) * 25 + (state.fans % 3) * 10;
    return jobs[id].price + (id === 'cleaning' && state.gpu ? 20 : 0);
  }
  function hours(m) { return Math.round(m / 30) / 2; }
  function time() {
    var lo = 0, hi = 0;
    state.on.forEach(function (id) { lo += jobs[id].min; hi += jobs[id].max; });
    if (hi < 60) return lo === hi ? lo + ' ' + word('min') : lo + ' ' + word('to') + ' ' + hi + ' ' + word('min');
    lo = Math.max(0.5, hours(lo)); hi = hours(hi);
    return (lo === hi ? hi : lo + ' ' + word('to') + ' ' + hi) + ' ' + word(hi === 1 ? 'hour' : 'hours');
  }
  function label(id) {
    var name = jobs[id].name;
    if (id === 'fans' && state.fans > 1) name += ' x' + state.fans;
    if (id === 'cleaning' && state.gpu) name += ' + GPU';
    return name;
  }

  function el(tag, attrs, text) {
    var n = document.createElement(tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }
  function line(id, fresh) {
    var li = el('li', fresh ? { 'class': 'new' } : {});
    var cost = el('span', { 'class': 't-cost' });
    if (bundled(id)) cost.append(el('s', {}, '$' + jobs[id].price), ' ');
    cost.append(el('span', {}, '$' + price(id)));
    li.append(el('span', {}, label(id)), cost);
    li.append(el('button', { type: 'button', 'class': 'x', 'data-drop': id, 'aria-label': word('remove') + ': ' + jobs[id].name }, '\u00d7'));
    if (id === 'diagnostic') li.append(el('small', {}, word('credit')));
    if (bundled(id)) li.append(el('small', {}, word('bundle')));
    if (id === 'cleaning') {
      var box = el('input', { type: 'checkbox', id: 't-gpu' });
      box.checked = state.gpu;
      var lab = el('label', { 'for': 't-gpu' });
      lab.append(box, word('gpu'));
      li.append(lab);
    }
    if (id === 'fans') {
      var row = el('div', { 'class': 't-fans', role: 'group', 'aria-label': word('fans') });
      row.append(el('button', { type: 'button', 'data-fan': -1, 'aria-label': word('fewer') }, '\u2212'),
        el('output', {}, state.fans), el('button', { type: 'button', 'data-fan': 1, 'aria-label': word('more') }, '+'));
      li.append(row);
    }
    return li;
  }

  // The bar at the bottom of phone screens, in place of the call/text/book bar
  var bar = el('a', { 'class': 'ticket-bar', href: '#ticket', hidden: '' });
  var barSum = el('b', {});
  bar.append(barSum, el('span', {}, word('see')));
  document.querySelector('main').append(bar);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (seen) {
    bar.classList.toggle('away', seen[0].isIntersecting);
  }, { rootMargin: '0px 0px -35% 0px' }).observe(ticket);

  var shown = 0, frame;
  function count(to) {
    cancelAnimationFrame(frame);
    if (still || shown === to) { shown = to; total.textContent = barSum.textContent = '$' + to; return; }
    var from = shown, start = performance.now();
    (function step(now) {
      var k = Math.min(1, Math.max(0, (now - start) / 350));
      shown = Math.round(from + (to - from) * k);
      total.textContent = barSum.textContent = '$' + shown;
      if (k < 1) frame = requestAnimationFrame(step);
    })(start);
  }

  function draw(fresh) {
    var some = state.on.length > 0;
    var has = function (id) { return state.on.indexOf(id) >= 0; };
    Object.keys(jobs).forEach(function (id) {
      jobs[id].card.classList.toggle('picked-job', has(id));
      jobs[id].button.setAttribute('aria-pressed', has(id));
    });
    lines.replaceChildren.apply(lines, state.on.map(function (id) { return line(id, id === fresh); }));
    find('.t-empty').hidden = some;
    find('.t-full').hidden = !some;
    find('[data-tip="data"]').hidden = !(has('drive') && !has('data'));
    find('[data-tip="backup"]').hidden = !(has('windows') && !has('data') && !has('drive'));
    find('[data-tip="virus"]').hidden = !(has('windows') && has('virus'));
    bar.hidden = !some;
    where.value = state.at;
    var place = where.selectedOptions[0];
    var labor = state.on.reduce(function (n, id) { return n + price(id); }, 0);
    // Small repairs at the client's place are topped up to the on-site minimum.
    // A diagnostic by itself isn't: that stays $40 if they decline the repair.
    var repair = state.on.some(function (id) { return id !== 'diagnostic'; });
    var extra = state.at === 'drop' || !repair ? 0 : Math.max(0, +where.dataset.min - labor);
    var sum = labor + extra + +place.dataset.fee;
    find('.t-min').hidden = !extra;
    find('.t-min b').textContent = '$' + extra;
    count(some ? sum : 0);
    if (some) find('.t-time').textContent = time();

    var text = state.on.map(function (id) { return label(id) + ' $' + price(id); });
    if (extra && some) text.push(word('minimum') + ' +$' + extra);
    var short = some ? text.join(', ') + '. ' + word('labor') + ': $' + sum + '. ' + word('where') + ': ' + place.textContent : '';
    ticket.dataset.text = word('hi') + '\n' + text.join('\n') + '\n' + word('where') + ': ' + place.textContent + '\n' + word('labor') + ': $' + sum;
    find('.t-text').href = 'sms:+18134443599?&body=' + encodeURIComponent(ticket.dataset.text);
    try {
      if (some) sessionStorage.setItem(KEY, JSON.stringify({ on: state.on, gpu: state.gpu, fans: state.fans, at: state.at, text: short }));
      else sessionStorage.removeItem(KEY);
    } catch (e) { /* storage is off: the ticket still works on this page */ }
  }
  function toggle(id) {
    var i = state.on.indexOf(id);
    if (i < 0) state.on.push(id); else state.on.splice(i, 1);
    draw(i < 0 ? id : null);
    if (i < 0 && window.umami && umami.track) umami.track('ticket_add', { detail: id });
  }

  Object.keys(jobs).forEach(function (id) {
    var card = jobs[id].card;
    card.classList.add('pickable');
    jobs[id].button.hidden = false;
    jobs[id].button.append(el('span', { 'class': 'sr' }, ': ' + jobs[id].name));
    card.addEventListener('click', function () { if (!String(getSelection())) toggle(id); });
  });
  ticket.addEventListener('click', function (e) {
    var drop = e.target.closest('[data-drop]');
    var fan = e.target.closest('[data-fan]');
    if (drop) {
      toggle(drop.dataset.drop);
      jobs[drop.dataset.drop].button.focus({ preventScroll: true });
    }
    if (fan) {
      state.fans = Math.min(MAX_FANS, Math.max(1, state.fans + +fan.dataset.fan));
      draw();
      find('[data-fan="' + fan.dataset.fan + '"]').focus({ preventScroll: true });
    }
  });
  ticket.addEventListener('change', function (e) {
    if (e.target === where) { state.at = where.value; draw(); }
    if (e.target.id === 't-gpu') { state.gpu = e.target.checked; draw(); document.getElementById('t-gpu').focus({ preventScroll: true }); }
  });
  var copy = find('.t-copy');
  copy.addEventListener('click', function () {
    navigator.clipboard.writeText(ticket.dataset.text).then(function () {
      var was = copy.textContent;
      copy.textContent = copy.dataset.done;
      setTimeout(function () { copy.textContent = was; }, 1800);
    });
  });

  ticket.hidden = false;
  draw();
  if (location.hash === '#ticket') document.getElementById(innerWidth > 1000 ? 'repair' : 'ticket').scrollIntoView();
})();
