// BuildsByVic: shared behavior for every page
(function () {
  var spanishPage = document.documentElement.lang === 'es';

  // Remember the language someone picked. Old ?lang=es links still work.
  var link = document.querySelector('[data-lang-link]');
  function remember(v) { try { localStorage.setItem('bbv-lang', v); } catch (e) { /* private mode */ } }
  function remembered() { try { return localStorage.getItem('bbv-lang'); } catch (e) { return null; } }
  if (link) {
    var asked = new URLSearchParams(location.search).get('lang');
    var here = spanishPage ? 'es' : 'en';
    var arriving = document.referrer.indexOf(location.origin + '/') !== 0;
    if (asked === 'es' || asked === 'en') remember(asked);
    var want = asked || (arriving && !spanishPage ? remembered() : null);
    if ((want === 'es' || want === 'en') && want !== here) location.replace(link.getAttribute('href') + location.hash);
    link.addEventListener('click', function () {
      remember(spanishPage ? 'en' : 'es');
      link.href = link.getAttribute('href').split(/[?#]/)[0] + location.search.replace(/[?&]lang=\w+/, '') + location.hash;
    });
  }

  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // Phone menu
  var toggle = document.querySelector('.nav-toggle');
  var menu = document.getElementById('site-menu');
  function setMenu(open) {
    menu.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open);
  }
  if (toggle && menu) {
    toggle.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); toggle.focus(); }
    });
  }

  // Tabs: a [role=tablist] whose buttons point at panels with aria-controls.
  // Without JavaScript every panel simply stays visible.
  document.querySelectorAll('[role="tablist"]').forEach(function (list) {
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    function show(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus();
      tab.dispatchEvent(new CustomEvent('tabshow', { bubbles: true }));
    }
    list.addEventListener('click', function (e) {
      (list.closest('.picker') || list).classList.add('used');
      var tab = e.target.closest('[role="tab"]');
      if (tab) show(tab);
    });
    list.addEventListener('keydown', function (e) {
      var step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      show(tabs[(tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length], true);
    });
    list.showTab = show;
    list.parentElement.classList.add('ready');
    list.hidden = false;
    show(tabs[0]);
  });

  // Contact and build forms: send in the background, then go to the thank-you page
  document.querySelectorAll('form[data-send]').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var button = form.querySelector('[type="submit"]');
      var error = form.querySelector('.error');
      var label = button.textContent;
      error.hidden = true;
      button.disabled = true;
      button.textContent = button.dataset.sending;
      fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
        .then(function (res) {
          if (!res.ok) throw new Error('Form service answered ' + res.status);
          track('form_sent', form.id);
          location.href = (spanishPage ? '/es' : '') + '/thanks.html';
        })
        .catch(function () {
          error.hidden = false;
          button.disabled = false;
          button.textContent = label;
        });
    });
  });

  // Motion. Everything stays visible if this never runs.
  var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!still && 'IntersectionObserver' in window) {
    var watch = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.replace('wait', 'seen');
        watch.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.08 });
    var pile = window.matchMedia('(min-width: 861px)').matches;
    // The browser reports positions in its own time, so nothing here forces a layout
    var sort = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var el = entry.target;
        sort.unobserve(el);
        if (entry.boundingClientRect.top < window.innerHeight) return;
        var peers = Array.prototype.filter.call(el.parentElement.children, function (x) { return x.tagName === el.tagName; });
        el.style.setProperty('--i', peers.indexOf(el) % 3);
        el.classList.add('wait');
        watch.observe(el);
      });
    });
    document.querySelectorAll('.section-head, main .card, .shot, .said, .owned, .steps li, .ways li, .versus li, .facts li, .group > h2, .faq h2, .story .print').forEach(function (el) {
      if (el.closest('.picker, form, [role="tabpanel"], .tab-panel') || (pile && el.matches('.print'))) return;
      sort.observe(el);
    });
  }

  // Edge light follows the mouse on cards and photos
  if (window.matchMedia('(hover: hover)').matches) {
    document.addEventListener('pointermove', function (e) {
      var el = e.target.closest && e.target.closest('.card, .shot');
      if (!el) return;
      var box = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - box.left) / box.width * 100 + '%');
      el.style.setProperty('--my', (e.clientY - box.top) / box.height * 100 + '%');
    }, { passive: true });
  }

  // About page: snapshots pile up as the chapters pass the middle of the screen
  var story = document.querySelector('.story');
  if (story && 'IntersectionObserver' in window) {
    var chapters = Array.prototype.slice.call(story.querySelectorAll('.chapter'));
    var mark = function (now) {
      chapters.forEach(function (c, i) {
        c.classList.toggle('past', i < now);
        c.classList.toggle('on', i === now);
        c.classList.toggle('later', i > now);
      });
    };
    mark(0);
    story.classList.add('pile');
    var middle = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) mark(chapters.indexOf(entry.target.parentElement));
      });
    }, { rootMargin: '-50% 0px -50% 0px' });
    chapters.forEach(function (c) { middle.observe(c.querySelector('.chapter-text')); });
  }

  // Count calls, texts, emails and booking clicks in both analytics tools
  function track(name, detail) {
    if (window.gtag) gtag('event', name, { detail: detail });
    if (window.umami && umami.track) umami.track(name, { detail: detail });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (/^(tel|sms|mailto):/.test(href)) track('contact_click', href.split(':')[0]);
    else if (/\/book\.html/.test(href)) track('book_click', location.pathname);
  });

  // Light pulses on the circuit art: desktops only, never with reduced motion
  var wide = window.matchMedia('(min-width: 861px) and (prefers-reduced-motion: no-preference)');
  function pulses() {
    if (wide.matches && document.querySelector('main')) import('/js/circuit.js').catch(function () {});
  }
  window.addEventListener('load', function () { setTimeout(pulses, 1500); });
  wide.addEventListener('change', pulses);
})();
