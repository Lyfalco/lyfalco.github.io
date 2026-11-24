// Dil seçimi: ?lang=xx, sonra kayıtlı seçim, sonra tarayıcı dilleri, yoksa İngilizce. JS yoksa bütün diller görünür.
(function () {
  var LANGS = ['tr', 'en', 'de', 'fr', 'es', 'it', 'pt-BR', 'ar', 'ja', 'ko', 'zh-Hans', 'id', 'ru', 'uk', 'pl', 'nl', 'sv', 'zh-Hant', 'vi', 'th'];
  var root = document.documentElement;
  function norm(x) {
    if (!x) return null;
    x = String(x).toLowerCase();
    for (var i = 0; i < LANGS.length; i++) if (LANGS[i].toLowerCase() === x) return LANGS[i];
    if (x.indexOf('pt') === 0) return 'pt-BR';
    if (x.indexOf('zh') === 0) return /hant|tw|hk|mo/.test(x) ? 'zh-Hant' : 'zh-Hans';
    if (x.indexOf('in') === 0) return 'id';
    var base = x.split('-')[0];
    return LANGS.indexOf(base) >= 0 ? base : null;
  }
  function pick() {
    var q = norm(new URLSearchParams(location.search).get('lang'));
    if (q) return q;
    try { var s = norm(localStorage.getItem('evdefterim-lang')); if (s) return s; } catch (e) {}
    var list = navigator.languages || [navigator.language];
    for (var i = 0; i < list.length; i++) { var n = norm(list[i]); if (n) return n; }
    return 'en';
  }
  function apply(l) {
    root.classList.add('js');
    root.setAttribute('lang', l);
    root.setAttribute('dir', l === 'ar' ? 'rtl' : 'ltr');
    document.querySelectorAll('[data-l]').forEach(function (el) {
      el.classList.toggle('on', el.getAttribute('data-l') === l);
    });
    var sel = document.getElementById('lang');
    if (sel) sel.value = l;
    var t = document.querySelector('meta[name="t-' + l + '"]');
    if (t) document.title = t.content;
  }
  var current = pick();
  root.classList.add('js');
  document.addEventListener('DOMContentLoaded', function () {
    apply(current);
    var sel = document.getElementById('lang');
    if (sel) sel.addEventListener('change', function () {
      try { localStorage.setItem('evdefterim-lang', sel.value); } catch (e) {}
      apply(sel.value);
    });
  });
})();
