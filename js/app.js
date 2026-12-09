(function () {
  'use strict';
  var D = window.MISTL_DATA;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ITEMS = {}; D.items.forEach(function (it, i) { it.no = ('0' + (i + 1)).slice(-2); ITEMS[it.id] = it; });
  var CAT = {}; D.categories.forEach(function (c) { CAT[c.hash] = c; CAT[c.id] = c; });
  var img = function (p) { return 'img/' + p; };
  var uah = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₴'; };
  var pad = function (n) { return ('0' + n).slice(-2); };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var lines = function (t) { return t.split('|').map(function (l) { return '<span class="ln"><span>' + l + '</span></span>'; }).join(''); };

  var view = $('#view'), shop = $('#shop'), intro = $('#intro');

  /* ---------- навігація ---------- */
  var NAV = [['home', 'Головна'], ['story', 'Історія'], ['looks', 'Образи'], ['outerwear', 'Верхній одяг'], ['bottoms', 'Нижній одяг'], ['shoes', 'Взуття'], ['accessories', 'Аксесуари']];
  $('#nav').innerHTML = NAV.map(function (n) { return '<a class="u" href="#' + n[0] + '" data-k="' + n[0] + '">' + n[1] + '</a>'; }).join('');
  $('#mnav').innerHTML = NAV.map(function (n) { return '<a href="#' + n[0] + '">' + n[1] + '</a>'; }).join('');

  /* ---------- шаблони ---------- */
  function cell(it) {
    return '<a class="cell" href="#' + it.id + '" data-cur="Дивитися"><div class="pic"><img src="' + img(it.img) + '" alt="' + esc(it.name) + '" loading="lazy"></div>' +
      '<div class="no">' + it.no + '</div><div class="nm">' + esc(it.name) + '</div><p class="ds">' + esc(short(it.comp)) + '</p>' +
      '<div class="cf"><span class="cap">Детальніше</span><span class="pr">' + uah(it.price) + '</span></div></a>';
  }
  function short(t) { var s = t.split('. ')[0]; return s.length > 90 ? s.slice(0, 88) + '…' : s.replace(/\.$/, '') + '.'; }
  function grid(ids, cls) { return '<div class="grid ' + (cls || '') + '">' + ids.map(function (id) { return cell(ITEMS[id]); }).join('') + '</div>'; }
  function crumbs(list) {
    return '<div class="crumbs rv"><div>' + list.map(function (c, i) {
      return i < list.length - 1 ? '<a class="u" href="#' + c[0] + '">' + c[1] + '</a><i>/</i>' : '<b>' + c[1] + '</b>';
    }).join('') + '</div><a class="u" href="#' + list[list.length - 2][0] + '">← ' + list[list.length - 2][1] + '</a></div>';
  }
  function lookCard(l, i, big) {
    return '<a class="lk rv" href="#look-' + (i + 1) + '" data-cur="Образ"><div class="lk-pic"><img src="' + img(l.cover) + '" alt="Образ ' + pad(i + 1) + '" loading="lazy"></div>' +
      '<div class="lk-t"><b>Образ ' + pad(i + 1) + '</b><span class="cap g">' + l.items.length + ' ' + plural(l.items.length) + '</span></div>' + (big ? '<p class="g">' + esc(l.line) + '</p>' : '') + '</a>';
  }

  /* ---------- сторінки ---------- */
  function pHome() {
    var cats = [['looks', 'Образи', D.looks.length, D.looks[2].cover, true], ['outerwear', 'Верхній одяг', count('outer'), 'w/drape-blazer.jpg'],
      ['bottoms', 'Нижній одяг', count('bottom'), 'w/pinstripe-trousers.jpg'], ['shoes', 'Взуття', count('shoes'), 'w/patent-boots.jpg'],
      ['accessories', 'Аксесуари', count('acc'), 'w/embossed-bag.jpg']];
    return '<section class="hero"><div class="h-l"><span class="cap g rv">Колекція FW26</span>' +
      '<h1 class="h-logo">' + lines('MISTL') + '</h1>' +
      '<p class="h-p rv">Перша колекція: ' + D.items.length + ' речей і ' + D.looks.length + ' образи. Шкіра, вовна, шифон. Розміри XS–XL.</p>' +
      '<div class="h-cta rv"><a class="btn" href="#outerwear"><span>Перейти до каталогу</span></a><a class="btn o" href="#story"><span>Історія</span></a><a class="lnk" href="#looks">Дивитися образи</a></div>' +
      '<div class="h-sc cap g"><span>Гортайте вниз</span><span>01 / 04</span></div></div>' +
      '<div class="h-pic ri" data-par="0.05"><img src="' + img('v3/glove.jpg') + '" alt="Шкіряна рукавичка зі збіркою"></div></section>' +
      '<section class="sec"><div class="sec-h"><div><span class="cap g k rv">02 / 04</span><h2>' + lines('Розділи') + '</h2></div><span class="cap g rv">' + D.items.length + ' речей</span></div>' +
      '<div class="cats">' + cats.map(function (c) {
        return '<a class="cat rv" href="#' + c[0] + '" data-cur="Відкрити"><div class="cat-pic' + (c[4] ? ' full' : '') + '"><img src="' + img(c[3]) + '" alt="" loading="lazy"></div>' +
          '<div class="cat-t"><b>' + c[1] + '</b><span class="cap g">' + pad(c[2]) + '</span></div></a>';
      }).join('') + '</div></section>' +
      '<section class="sec"><div class="sec-h"><div><span class="cap g k rv">03 / 04</span><h2>' + lines('Образи') + '</h2></div><a class="lnk rv" href="#looks">Усі образи</a></div>' +
      '<div class="lks">' + D.looks.map(function (l, i) { return lookCard(l, i); }).join('') + '</div></section>' +
      '<section class="sec"><div class="sec-h"><div><span class="cap g k rv">04 / 04</span><h2>' + lines('Нове в каталозі') + '</h2></div><a class="lnk rv" href="#outerwear">Увесь каталог</a></div>' +
      grid(['croc-jacket', 'sheer-corset-top', 'wide-jeans', 'buckle-bag'], 'rv') + '</section>';
  }
  function count(cat) { return D.items.filter(function (i) { return i.cat === cat; }).length; }

  function pLooks() {
    var c = CAT.looks;
    return crumbs([['home', 'Головна'], ['', 'Образи']]) +
      '<div class="page-h"><h1>' + lines('Образи') + '</h1><p class="rv">' + esc(c.lead) + '</p></div>' +
      '<div class="lx">' + D.looks.map(function (l, i) { return lookCard(l, i, true); }).join('') + '</div>';
  }

  function pLook(n) {
    var l = D.looks[n - 1]; if (!l) return pNotFound();
    var tot = D.looks.length, prev = n > 1 ? n - 1 : tot, next = n < tot ? n + 1 : 1;
    var sum = l.items.reduce(function (s, id) { return s + ITEMS[id].price; }, 0);
    return crumbs([['home', 'Головна'], ['looks', 'Образи'], ['', 'Образ ' + pad(n)]]) +
      '<section class="spread"><div class="sp-side">' + l.views.slice(0, 2).map(function (v) { return '<div class="ri"><img src="' + img(v) + '" alt=""></div>'; }).join('') + '</div>' +
      '<div class="sp-main ri"><img src="' + img(l.cover) + '" alt="Образ ' + pad(n) + '"></div>' +
      '<div class="sp-r"><p class="sp-txt rv"><span class="cap">Образ ' + pad(n) + ' — FW26</span>' + esc(l.text) + '</p>' +
      '<div class="sp-det ri"><img src="' + img(l.detail) + '" alt=""></div></div></section>' +
      '<div class="sp-foot"><h1>' + lines('Образ ' + pad(n)) + '</h1><p class="rv">' + esc(l.line) + '</p></div>' +
      '<div class="lnav"><a class="lnk" href="#look-' + prev + '">← Образ ' + pad(prev) + '</a><div class="lstrip">' +
      D.looks.map(function (x, i) { return '<a class="ls' + (i === n - 1 ? ' on' : '') + '" href="#look-' + (i + 1) + '"><img src="' + img(x.cover) + '" alt="Образ ' + pad(i + 1) + '"></a>'; }).join('') +
      '</div><a class="lnk" href="#look-' + next + '">Образ ' + pad(next) + ' →</a></div>' +
      '<section class="sec"><div class="sec-h"><h2>' + lines('Речі з образу') + '</h2><span class="cap g rv">' + l.items.length + ' ' + plural(l.items.length) + ' · ' + uah(sum) + '</span></div>' +
      grid(l.items, 'items seq') + '</section>';
  }

  function pCat(hash) {
    var c = CAT[hash], ids = D.items.filter(function (i) { return i.cat === c.id; }).map(function (i) { return i.id; });
    var tabs = [['outerwear', 'Верхній одяг'], ['bottoms', 'Нижній одяг'], ['shoes', 'Взуття'], ['accessories', 'Аксесуари'], ['looks', 'Образи']];
    return crumbs([['home', 'Головна'], ['', c.title]]) +
      '<div class="page-h"><div><h1>' + lines(c.title) + '</h1><span class="cap g rv" style="display:block;margin-top:18px">' + ids.length + ' ' + plural(ids.length) + '</span></div><p class="rv">' + esc(c.lead) + '</p></div>' +
      '<nav class="tabs rv">' + tabs.map(function (t) { return '<a href="#' + t[0] + '"' + (t[0] === hash ? ' class="on"' : '') + '>' + t[1] + '</a>'; }).join('') +
      '<span class="sp cap g">Ціни в гривнях</span></nav><div class="cat-grid">' + grid(ids, 'items seq') + '</div>';
  }
  function plural(n) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'річ' : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'речі' : 'речей'; }

  function pItem(it) {
    var c = CAT[it.cat], look = -1;
    D.looks.forEach(function (l, i) { if (look < 0 && l.items.indexOf(it.id) >= 0) look = i; });
    var sizes = it.sizes === 'clothes' ? '<div class="sizes" id="sizes">' + ['XS', 'S', 'M', 'L', 'XL'].map(function (s) { return '<button class="sz" data-s="' + s + '">' + s + '</button>'; }).join('') + '</div>'
      : it.sizes === 'shoes' ? '<div class="sizes s6" id="sizes">' + [36, 37, 38, 39, 40, 41].map(function (s) { return '<button class="sz" data-s="' + s + '">' + s + '</button>'; }).join('') + '</div>'
        : '<div class="one">Єдиний розмір</div>';
    var calc = it.sizes === 'clothes' ? '<div class="calc" id="calc"><button class="calc-h" id="calc-h" aria-expanded="false"><span>Підібрати розмір</span><i>+</i></button><div class="calc-b"><div><div class="calc-in">' +
      '<div class="row"><label>Зріст, см<input inputmode="numeric" data-f="h" placeholder="168"></label><label>Вага, кг<input inputmode="numeric" data-f="w" placeholder="54"></label></div>' +
      '<div class="row"><label>Обхват грудей, см<input inputmode="numeric" data-f="c" placeholder="86"></label><label>Обхват талії, см<input inputmode="numeric" data-f="t" placeholder="64"></label></div>' +
      '<div class="seg" id="fit"><button data-fit="-1">Щільно</button><button data-fit="0" class="on">По фігурі</button><button data-fit="1">Вільно</button></div>' +
      '<p class="res" id="res">Введіть параметри — підкажемо розмір.</p></div></div></div></div>' : '';
    var match = D.items.filter(function (x) { return x.id !== it.id && (look >= 0 ? D.looks[look].items.indexOf(x.id) >= 0 : x.cat !== it.cat); }).map(function (x) { return x.id; });
    D.items.forEach(function (x) { if (match.length < 4 && x.id !== it.id && match.indexOf(x.id) < 0 && x.cat !== it.cat) match.push(x.id); });
    match = match.slice(0, 4);
    return crumbs([['home', 'Головна'], [c.hash, c.title], ['', it.name]]) +
      '<section class="pd"><div><div class="pd-pic ri"><img src="' + img(it.img) + '" alt="' + esc(it.name) + '"></div></div>' +
      '<div class="pd-i"><span class="cap g rv">' + it.no + ' · ' + c.title + '</span><h1>' + lines(esc(it.name)) + '</h1>' +
      '<div class="pd-p rv">' + uah(it.price) + '</div><p class="pd-d rv">' + esc(it.tag) + '. ' + esc(short(it.comp)) + '</p>' +
      '<div class="rv"><div class="bh"><span class="cap">Розмір</span>' + (it.sizes !== 'one' ? '<button type="button" id="chart">Таблиця розмірів</button>' : '') + '</div>' + sizes + '</div>' + calc +
      '<button class="order rv" id="order">Замовити</button><p class="note">Демо-сайт: оформлення замовлення вимкнено.</p>' +
      '<div class="acc rv"><details><summary>Склад<i>+</i></summary><p>' + esc(it.comp) + '</p></details><details><summary>Крій і посадка<i>+</i></summary><p>' + esc(it.cut) + '</p></details><details><summary>Догляд<i>+</i></summary><p>' + esc(it.care) + '</p></details></div>' +
      (look >= 0 ? '<a class="pd-look rv" href="#look-' + (look + 1) + '" data-cur="Образ"><div class="lp"><img src="' + img(D.looks[look].cover) + '" alt=""></div><div><span class="cap g">У цьому образі</span><b>Образ ' + pad(look + 1) + '</b><span class="lnk">Дивитися образ</span></div></a>' : '') +
      '</div></section>' +
      '<section class="sec"><div class="sec-h"><h2>' + lines('Підходящі речі') + '</h2>' + (look >= 0 ? '<a class="lnk rv" href="#look-' + (look + 1) + '">Увесь образ ' + pad(look + 1) + '</a>' : '') + '</div>' + grid(match, 'items seq') + '</section>';
  }
  function pNotFound() { return '<div class="page-h"><h1>Сторінку не знайдено</h1><a class="btn" href="#home"><span>На головну</span></a></div>'; }

  /* ---------- калькулятор ---------- */
  var CHART = [['XS', 84, 64], ['S', 88, 68], ['M', 92, 72], ['L', 98, 78], ['XL', 104, 84]];
  function bindItem() {
    $$('.sz').forEach(function (b) { b.addEventListener('click', function () { $$('.sz').forEach(function (x) { x.classList.toggle('on', x === b); }); }); });
    $('#order').addEventListener('click', function () { openModal(); });
    var chb = $('#chart'); if (chb && !$('#calc')) chb.addEventListener('click', function () { openModal('Таблиця розмірів', INFO.sizes); });
    var calc = $('#calc'); if (!calc) return;
    var open = function (v) { calc.classList.toggle('open', v); $('#calc-h').setAttribute('aria-expanded', v); };
    $('#calc-h').addEventListener('click', function () { open(!calc.classList.contains('open')); });
    var ch = $('#chart'); if (ch) ch.addEventListener('click', function () { open(true); });
    var fit = 0;
    $$('#fit button').forEach(function (b) { b.addEventListener('click', function () { fit = +b.dataset.fit; $$('#fit button').forEach(function (x) { x.classList.toggle('on', x === b); }); calcSize(); }); });
    $$('.calc input').forEach(function (i) { i.addEventListener('input', calcSize); });
    function calcSize() {
      var v = {}; $$('.calc input').forEach(function (i) { v[i.dataset.f] = parseFloat(i.value.replace(',', '.')); });
      var idx = -1;
      if (v.c || v.t) {
        CHART.forEach(function (r, i) { if (idx < 0 && (!v.c || v.c <= r[1]) && (!v.t || v.t <= r[2])) idx = i; });
        if (idx < 0) idx = 5;
      } else if (v.h && v.w) {
        var bmi = v.w / Math.pow(v.h / 100, 2); idx = bmi < 18 ? 0 : bmi < 20.5 ? 1 : bmi < 23 ? 2 : bmi < 26 ? 3 : bmi < 29 ? 4 : 5;
      }
      var res = $('#res');
      if (idx < 0) { res.textContent = 'Введіть параметри — підкажемо розмір.'; return; }
      idx = Math.max(0, idx + fit);
      if (idx > 4) { res.innerHTML = 'Більше за <b>XL</b> — у цій моделі такого розміру немає.'; return; }
      var s = CHART[idx][0];
      res.innerHTML = 'Ваш розмір — <b>' + s + '</b>. ' + ['Посадка щільна.', 'Посадка по фігурі.', 'Посадка вільна.'][fit + 1];
      $$('.sz').forEach(function (x) { x.classList.toggle('on', x.dataset.s === s); });
    }
  }

  /* ---------- вікно ---------- */
  var INFO = {
    sizes: '<table class="chart"><tr><th>Розмір</th><th>Груди</th><th>Талія</th><th>Стегна</th></tr><tr><td>XS</td><td>80–84</td><td>60–64</td><td>86–90</td></tr><tr><td>S</td><td>84–88</td><td>64–68</td><td>90–94</td></tr><tr><td>M</td><td>88–92</td><td>68–72</td><td>94–98</td></tr><tr><td>L</td><td>92–98</td><td>72–78</td><td>98–104</td></tr><tr><td>XL</td><td>98–104</td><td>78–84</td><td>104–110</td></tr></table>',
    delivery: 'Доставляємо Новою поштою по всій Україні за 1–3 дні. Від 3 000 ₴ — безкоштовно.<br><br>Це демо-сайт, тому замовлення поки не приймаються.',
    returns: 'Річ можна повернути протягом 14 днів, якщо збережені бирки й товарний вигляд.<br><br>Це демо-сайт, тому замовлення поки не приймаються.',
    care: 'Шкіру — тільки суха чистка в майстерні. Вовну й трикотаж — делікатне прання при 30°. Шифон і шовк — ручне прання, сушити горизонтально.',
    social: 'Соцмережі бренду з’являться після запуску колекції.'
  };
  var modal = $('#modal'), lastFocus;
  var M_T = $('#m-t').innerHTML, M_D = $('#m-d').innerHTML;
  function openModal(t, d) {
    $('#m-t').innerHTML = t || M_T; $('#m-d').innerHTML = d || M_D;
    lastFocus = document.activeElement; modal.hidden = false; document.body.classList.add('lock');
    requestAnimationFrame(function () { requestAnimationFrame(function () { modal.classList.add('in'); $('#m-ok').focus(); }); });
  }
  function closeModal() {
    modal.classList.remove('in'); document.body.classList.remove('lock');
    setTimeout(function () { modal.hidden = true; if (lastFocus) lastFocus.focus(); }, 420);
  }
  $('#m-ok').addEventListener('click', closeModal); $('#m-x').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  /* ---------- reveal ---------- */
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
  function reveal(root) {
    $$('.seq', root).forEach(function (g) { $$('.cell', g).forEach(function (c, i) { c.style.transitionDelay = (i % 4) * 0.18 + Math.floor(i / 4) * 0.08 + 's'; }); });
    $$('.ln', root).forEach(function (l) { l.classList.add('rvl'); });
    var els = $$('.rv,.ri,.ln,.items', root);
    if (!io || RM) { els.forEach(function (e) { e.classList.add('in'); }); return; }
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- маршрутизатор ---------- */
  var current = null, prevRoute = 'home', first = true;
  function routeBackLabel(r) {
    if (r === 'intro') return 'До заставки';
    if (r === 'home' || !r) return 'На головну';
    if (r === 'looks') return 'До образів';
    if (/^look-\d+$/.test(r)) return 'До образу';
    if (CAT[r]) return CAT[r].title;
    return 'Назад';
  }
  function openStoryRoute() {
    first = false;
    closeMenu();
    if (!intro.hidden) {
      intro.hidden = true;
      intro.className = 'intro';
      document.body.classList.remove('is-loading');
    }
    if (shop.hidden && prevRoute !== 'intro') {
      shop.hidden = false;
      render(prevRoute || 'home');
      showHeader(0);
    }
    current = 'story';
    document.title = 'Історія — MISTL';
    $$('#nav a').forEach(function (a) { a.classList.toggle('on', a.dataset.k === 'story'); });
    if (window.MISTL_STORY) {
      var backTarget = prevRoute || 'home';
      window.MISTL_STORY.open({
        backLabel: routeBackLabel(backTarget),
        hideHomeLink: backTarget === 'home',
        onBack: function () {
          location.hash = '#' + backTarget;
        },
        onLooks: function () {
          location.hash = '#looks';
        }
      });
    }
  }
  function render(h) {
    var html, active = '', title = 'MISTL';
    if (h === 'home' || h === '') { html = pHome(); active = 'home'; }
    else if (h === 'looks') { html = pLooks(); active = 'looks'; title = 'Образи — MISTL'; }
    else if (/^look-\d+$/.test(h)) { var n = +h.split('-')[1]; html = pLook(n); active = 'looks'; title = 'Образ ' + pad(n) + ' — MISTL'; }
    else if (CAT[h] && h !== 'looks' && CAT[h].hash === h) { html = pCat(h); active = h; title = CAT[h].title + ' — MISTL'; }
    else if (ITEMS[h]) { html = pItem(ITEMS[h]); active = CAT[ITEMS[h].cat].hash; title = ITEMS[h].name + ' — MISTL'; }
    else { html = pNotFound(); }
    view.innerHTML = html; document.title = title;
    $$('#nav a').forEach(function (a) { a.classList.toggle('on', a.dataset.k === active); });
    window.scrollTo(0, 0); hd.classList.remove('hide', 'line');
    if (ITEMS[h]) bindItem();
    reveal(view);
    view.focus({ preventScroll: true });
  }
  function route() {
    var h = location.hash.slice(1);
    if (h === 'top') { history.replaceState(null, '', '#' + (current || 'home')); window.scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); return; }
    if (h === 'story') {
      if (current && current !== 'story') prevRoute = current;
      openStoryRoute();
      return;
    }
    var wasStory = window.MISTL_STORY && window.MISTL_STORY.isOpen();
    if (wasStory) window.MISTL_STORY.close();
    if (h === 'intro') { current = 'intro'; showIntro(); return; }
    if (!h && first) { current = 'intro'; showIntro(); return; }
    closeMenu();
    if (first || RM || wasStory) {
      first = false; current = h || 'home'; intro.hidden = true; shop.hidden = false;
      document.body.classList.remove('is-loading');
      render(current); showHeader();
      return;
    }
    if (h === current) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    current = h;
    shop.classList.add('fade');
    setTimeout(function () {
      render(h);
      requestAnimationFrame(function () { requestAnimationFrame(function () { shop.classList.remove('fade'); }); });
    }, 300);
  }

  /* ---------- заставка ---------- */
  function showIntro() {
    first = false; document.title = 'MISTL'; intro.hidden = false; intro.className = 'intro'; shop.hidden = true; document.body.classList.add('is-loading');
    var bar = $('#bar'), cnt = $('#count'), t0 = performance.now(), dur = RM ? 1 : 650;
    var im = $('.in-pic img'), loaded = im.complete;
    if (!loaded) im.addEventListener('load', function () { loaded = true; }, { once: true });
    (function tick(t) {
      var p = Math.min(1, (t - t0) / dur); if (!loaded && p > .9) p = .9;
      var e = 1 - Math.pow(1 - p, 3);
      if (bar) bar.style.transform = 'scaleX(' + e + ')';
      if (cnt) cnt.textContent = ('00' + Math.round(e * 100)).slice(-3);
      if (p < 1) requestAnimationFrame(tick); else intro.classList.add('ready');
    })(t0);
  }
  $('#enter').addEventListener('click', function (e) {
    e.preventDefault();
    current = 'home'; prevRoute = 'intro'; history.pushState(null, '', '#home');
    shop.hidden = false; render('home'); showHeader(180);
    intro.classList.add('out');
    setTimeout(function () { intro.hidden = true; intro.className = 'intro'; document.body.classList.remove('is-loading'); }, RM ? 0 : 560);
  });
  var enterStory = $('#enter-story');
  if (enterStory) {
    enterStory.addEventListener('click', function (e) {
      e.preventDefault();
      prevRoute = 'intro';
      history.pushState(null, '', '#story');
      openStoryRoute();
    });
  }

  /* ---------- шапка ---------- */
  var hd = $('#hd'), lastY = 0;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    hd.classList.toggle('line', y > 10);
    hd.classList.toggle('hide', y > 300 && y > lastY && !mnav.classList.contains('open'));
    lastY = y;
  }, { passive: true });
  var burger = $('#burger'), mnav = $('#mnav');
  function closeMenu() { mnav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); document.body.classList.remove('lock'); }
  burger.addEventListener('click', function () { var o = !mnav.classList.contains('open'); mnav.classList.toggle('open', o); burger.setAttribute('aria-expanded', String(o)); document.body.classList.toggle('lock', o); });
  function showHeader(delay) { setTimeout(function () { requestAnimationFrame(function () { hd.classList.add('ready'); }); }, delay || 60); }

  /* ---------- підвал ---------- */
  $$('[data-info]').forEach(function (b) {
    b.addEventListener('click', function () { openModal(b.textContent, INFO[b.dataset.info]); });
  });

  /* ---------- паралакс ---------- */
  (function loop() {
    var el = $('[data-par] img');
    if (el && !RM) { var r = el.parentNode.getBoundingClientRect(); el.style.transform = 'translate3d(0,' + (-r.top * parseFloat(el.parentNode.dataset.par)) + 'px,0)'; }
    requestAnimationFrame(loop);
  })();

  window.addEventListener('hashchange', route);
  route();
})();
