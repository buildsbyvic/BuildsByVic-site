// Booking page: Cal.com calendars, loaded only when their tab is opened
(function (C, A, L) {
  var p = function (a, ar) { a.q.push(ar); };
  var d = C.document;
  C.Cal = C.Cal || function () {
    var cal = C.Cal;
    var ar = arguments;
    if (!cal.loaded) {
      cal.ns = {};
      cal.q = cal.q || [];
      d.head.appendChild(d.createElement('script')).src = A;
      cal.loaded = true;
    }
    if (ar[0] === L) {
      var api = function () { p(api, arguments); };
      var namespace = ar[1];
      api.q = api.q || [];
      if (typeof namespace === 'string') {
        cal.ns[namespace] = cal.ns[namespace] || api;
        p(cal.ns[namespace], ar);
        p(cal, ['initNamespace', namespace]);
      } else p(cal, ar);
      return;
    }
    p(cal, ar);
  };
})(window, 'https://app.cal.com/embed/embed.js', 'init');

(function () {
  var tabs = document.querySelector('.tabs');
  var picked = document.querySelector('[data-service="' + (new URLSearchParams(location.search).get('service') || '').replace(/[^a-z-]/g, '') + '"]');
  var topic = picked && picked.textContent;
  // A repair ticket from the services page
  if (/[?&]ticket=/.test(location.search)) {
    try { topic = JSON.parse(sessionStorage.getItem('bbv-ticket')).text || topic; } catch (e) { /* no ticket saved */ }
  }
  if (topic) {
    document.getElementById('picked-name').textContent = topic;
    document.getElementById('picked').hidden = false;
  }

  function loadCalendar(box) {
    if (!box || box.dataset.loaded) return;
    box.dataset.loaded = 'yes';
    var ns = box.id.replace('-', '');
    var config = { layout: 'month_view', theme: 'dark' };
    if (topic && box.id === 'cal-service') config.notes = topic;
    Cal('init', ns, { origin: 'https://cal.com' });
    Cal.ns[ns]('inline', { elementOrSelector: '#' + box.id, calLink: box.dataset.link, config: config });
    Cal.ns[ns]('ui', { theme: 'dark', styles: { branding: { brandColor: '#2CA1F0' } }, hideEventTypeDetails: false });
  }

  document.addEventListener('DOMContentLoaded', function () {
    tabs.addEventListener('tabshow', function (e) {
      loadCalendar(document.querySelector('#' + e.target.getAttribute('aria-controls') + ' .cal'));
    });
    function fromHash() { return document.getElementById(location.hash === '#custom-build' ? 't-build' : 't-service'); }
    tabs.showTab(fromHash());
    addEventListener('hashchange', function () { tabs.showTab(fromHash()); });
    tabs.addEventListener('click', function (e) {
      var tab = e.target.closest('[role="tab"]');
      if (tab) history.replaceState(null, '', location.pathname + location.search + (tab.id === 't-build' ? '#custom-build' : ''));
    });
    if (location.hash === '#custom-build') scrollTo(0, 0);
  });
})();
