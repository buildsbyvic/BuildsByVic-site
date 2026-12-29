// Full-size photo viewer for the portfolio page
(function () {
  var viewer = document.getElementById('viewer');
  var img = document.getElementById('viewer-img');
  var text = document.getElementById('viewer-text');
  var shots = Array.prototype.slice.call(document.querySelectorAll('.shot'));
  var at = 0;

  function show(i) {
    at = (i + shots.length) % shots.length;
    var thumb = shots[at].querySelector('img');
    img.src = thumb.currentSrc || thumb.src;   // the photo already on screen
    img.width = thumb.getAttribute('width');
    img.height = thumb.getAttribute('height');
    img.alt = thumb.alt;
    img.src = shots[at].dataset.full;
    text.innerHTML = shots[at].querySelector('.shot-info').innerHTML;
  }

  shots.forEach(function (shot, i) {
    shot.addEventListener('click', function () { show(i); viewer.showModal(); });
  });
  viewer.addEventListener('click', function (e) {
    var step = e.target.closest('[data-step]');
    if (step) show(at + Number(step.dataset.step));
    else if (e.target === viewer || e.target.closest('[data-close]')) viewer.close();
  });
  viewer.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight') show(at + 1);
    if (e.key === 'ArrowLeft') show(at - 1);
  });
  viewer.addEventListener('close', function () { shots[at].focus(); });
})();
