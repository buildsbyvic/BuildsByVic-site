// BuildsByVic — English / Spanish language toggle
// The HTML stays in English. This swaps text in place using js/i18n-es.js,
// remembers the visitor's choice, and swaps it back without reloading.
(function () {
  var STORAGE_KEY = 'bbv-lang';
  var ATTRS = ['placeholder', 'alt', 'aria-label'];
  var SKIP = 'script, style, noscript, svg, [data-i18n], [data-no-i18n]';
  var dict = window.BBV_ES;
  if (!dict) return;

  var lang = 'en';
  var missing = [];
  var has = Object.prototype.hasOwnProperty;

  function normalize(s) { return String(s).replace(/\s+/g, ' ').trim(); }

  // Translate one English string. Anything unknown is returned unchanged.
  function t(english) {
    if (lang !== 'es') return english;
    var key = normalize(english);
    if (has.call(dict.text, key)) return dict.text[key];
    var date = key.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/);
    if (date && has.call(dict.months, date[1])) {
      return date[2] + ' ' + dict.months[date[1]] + ' ' + date[3];
    }
    // Only record real words: skip prices, phone numbers, names of things, etc.
    if (/[a-z]{3}/i.test(key) && missing.indexOf(key) === -1) missing.push(key);
    return english;
  }

  function translateTextNode(node) {
    if (node.__en === undefined) node.__en = node.nodeValue;
    var english = node.__en;
    var core = english.trim();
    if (!core) return;
    var next = english;
    if (lang === 'es') {
      var translated = t(core);
      if (translated !== core) {
        // Keep the original surrounding spaces so inline elements don't collide
        next = english.match(/^\s*/)[0] + translated + english.match(/\s*$/)[0];
        // Spanish punctuation that opens a phrase attaches to the word before it
        if (translated.charAt(0) === ':') next = translated;
      }
    }
    if (node.nodeValue !== next) node.nodeValue = next;
  }

  function translateText() {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      if (!node.parentElement.closest(SKIP)) translateTextNode(node);
    }
  }

  function translateBlocks() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      if (el.__enHTML === undefined) el.__enHTML = el.innerHTML;
      var key = el.getAttribute('data-i18n');
      var next = (lang === 'es' && has.call(dict.blocks, key)) ? dict.blocks[key] : el.__enHTML;
      if (el.__shown !== next && !(el.__shown === undefined && next === el.__enHTML)) {
        el.innerHTML = next;
      }
      el.__shown = next;
    });
  }

  function translateAttributes() {
    ATTRS.forEach(function (name) {
      document.body.querySelectorAll('[' + name + ']').forEach(function (el) {
        if (el.closest('[data-no-i18n]')) return;
        el.__enAttr = el.__enAttr || {};
        if (el.__enAttr[name] === undefined) el.__enAttr[name] = el.getAttribute(name);
        var english = el.__enAttr[name];
        if (!english) return;
        el.setAttribute(name, t(english));
      });
    });
  }

  var englishTitle = document.title;
  var description = document.querySelector('meta[name="description"]');
  var englishDescription = description ? description.getAttribute('content') : '';

  function translateMeta() {
    function pick(english) {
      return (lang === 'es' && has.call(dict.meta, english)) ? dict.meta[english] : english;
    }
    document.title = pick(englishTitle);
    if (description) description.setAttribute('content', pick(englishDescription));
  }

  var button;

  function updateButton() {
    if (!button) return;
    // The button always names the language you'd be switching TO
    var label = button.querySelector('.lang-label');
    label.textContent = lang === 'es' ? 'English' : 'Español';
    button.setAttribute('lang', lang === 'es' ? 'en' : 'es');
    button.setAttribute('aria-label', lang === 'es' ? 'Switch to English' : 'Cambiar a español');
  }

  function apply() {
    missing = [];
    document.documentElement.lang = lang;
    translateBlocks();
    translateText();
    translateAttributes();
    translateMeta();
    // Lets form submissions tell Vic which language the customer was using
    document.querySelectorAll('input[data-site-lang]').forEach(function (input) {
      input.value = lang === 'es' ? 'Español' : 'English';
    });
    updateButton();
    document.dispatchEvent(new CustomEvent('bbv:langchange', { detail: { lang: lang } }));
  }

  function save(value) {
    try { localStorage.setItem(STORAGE_KEY, value); } catch (e) { /* private mode */ }
  }

  function saved() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function setLanguage(value) {
    lang = value === 'es' ? 'es' : 'en';
    save(lang);
    apply();
  }

  function addButton() {
    var slot = document.querySelector('.nav-cta');
    if (!slot) return;
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'lang-toggle';
    button.setAttribute('data-no-i18n', '');
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/>' +
      '<path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>' +
      '<span class="lang-label"></span>';
    button.addEventListener('click', function () {
      // If the address has ?lang=, drop it so a refresh respects this click
      var url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.delete('lang');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
      }
      setLanguage(lang === 'es' ? 'en' : 'es');
    });
    slot.appendChild(button);
  }

  // For text that page scripts change after load (button states, tracker results)
  function set(el, english) {
    el.textContent = english;
    if (el.firstChild) translateTextNode(el.firstChild);
  }

  window.BBVI18n = {
    t: t,
    set: set,
    setLanguage: setLanguage,
    getLanguage: function () { return lang; },
    missing: function () { return missing.slice(); }
  };

  // Wait for DOMContentLoaded so page scripts (like the review carousel, which
  // copies slides) finish working with the original English first.
  document.addEventListener('DOMContentLoaded', function () {
    // buildsbyvic.com/?lang=es opens straight in Spanish (handy for sharing)
    var fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (fromUrl === 'es' || fromUrl === 'en') save(fromUrl);
    lang = (fromUrl || saved()) === 'es' ? 'es' : 'en';
    addButton();
    apply();
  });

  // Back/forward buttons can restore an old copy of a page; re-sync its language
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    var choice = saved();
    if (choice && choice !== lang) setLanguage(choice);
  });
})();
