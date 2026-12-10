/* Kitchen Pata — app logic (كل حاجة محلية، مفيش أي طلبات نت) */
(function () {
  'use strict';

  var AR = ['٠','١','٢','٣','٤','٥','٦','٧','٨','٩'];
  function ar(n) { return String(n).replace(/[0-9]/g, function (d) { return AR[+d]; }); }

  /* تنسيق البحث: يتجاهل الهمزات والتشكيل والتاء المربوطة */
  function norm(s) {
    return String(s)
      .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .trim();
  }

  function countWord(n) {
    if (n === 1) return 'مكوّن';
    if (n === 2) return 'مكوّنين';
    if (n === 0 || (n >= 3 && n <= 10)) return 'مكونات';
    return 'مكوّن';
  }

  var STORE_KEY = 'kp.selection.v1';
  var TOAST_KEY = 'kp.offline.toast.v1';

  function loadSelection() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function saveSelection() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(selected.slice())); } catch (e) {}
  }

  var selected = loadSelection();
  var activeCat = 'all';
  var searchTerm = '';
  var sortMode = 'match';
  var sortModeAll = 'az';
  var lastResults = [];

  var $ = function (id) { return document.getElementById(id); };

  /* ---------- header counters ---------- */
  function updateCounters() {
    var total = RECIPES.length;
    var ing = CATALOG.reduce(function (a, c) { return a + c.items.length; }, 0);
    $('libCount').textContent = ar(total) + ' أكلة بيتي جوّا الصفحة';
    $('footCount').textContent = 'مكتبة ' + ar(total) + ' أكلة بيتي';
    $('aboutRecipes').textContent = ar(total);
    $('aboutIngredients').textContent = ar(ing);
    $('libHint').textContent = 'كل الأكلات دي من مكتبة ' + ar(total) + ' أكلة بيتي جاهزة جوّا الصفحة — مفيش أي اقتراحات من النت.';
  }

  /* ---------- catalog ---------- */
  var GROUP_ICONS = {
    veg: '<circle cx="12" cy="13" r="7"/><path d="M12 6c0-1.5 1.5-2 1.5-3.5M8 6.2c0-1 .9-1.4.9-2.4"/>',
    protein: '<path d="M4 9c2-2 4-2 6 0s4 2 6 0 4-2 4 0"/><ellipse cx="12" cy="15" rx="6" ry="5"/>',
    starch: '<path d="M4 7h16M6 7v11a2 2 0 002 2h8a2 2 0 002-2V7"/><path d="M9 4h6"/>',
    spice: '<path d="M12 4c2 3 4 5 4 8a4 4 0 11-8 0c0-3 2-5 4-8z"/>'
  };

  function renderGroups() {
    var host = $('groups');
    host.innerHTML = '';
    var shown = 0;

    CATALOG.forEach(function (cat) {
      if (activeCat !== 'all' && activeCat !== cat.key) return;

      var q = norm(searchTerm);
      var items = cat.items.filter(function (name) {
        return !q || norm(name).indexOf(q) !== -1;
      });
      if (!items.length) return;
      shown += items.length;

      var card = document.createElement('div');
      card.className = 'group' + (cat.key === 'spice' ? ' wide' : '');

      var head = document.createElement('div');
      head.className = 'group-h';
      head.innerHTML =
        '<div class="gic"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round">' +
        GROUP_ICONS[cat.key] + '</svg></div>' +
        '<div class="gt">' + cat.title + '</div>' +
        '<div class="gc">' + ar(cat.items.length) + ' مكوّن</div>';
      card.appendChild(head);

      var wrap = document.createElement('div');
      wrap.className = 'chips';
      items.forEach(function (name) {
        var on = selected.indexOf(name) !== -1;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (on ? ' on' : '');
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        b.dataset.name = name;
        b.innerHTML = '<span class="bx"><svg viewBox="0 0 24 24" fill="none" stroke="#3A2A0C" stroke-width="3.6"><path d="M20 6L9 17l-5-5"/></svg></span>' + name;
        wrap.appendChild(b);
      });
      card.appendChild(wrap);
      host.appendChild(card);
    });

    $('noChips').hidden = shown > 0;
  }

  function toggleIngredient(name, btn) {
    var i = selected.indexOf(name);
    if (i === -1) selected.push(name); else selected.splice(i, 1);
    saveSelection();
    if (btn) {
      /* نغيّر الشيب اللي اتضغط بس، من غير ما نعيد رسم الشبكة كلها */
      var on = selected.indexOf(name) !== -1;
      btn.classList.toggle('on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    } else {
      renderGroups();
    }
    updateSelectionBar();
  }

  function updateSelectionBar() {
    $('selCount').textContent = ar(selected.length);
    var w = $('selWord');
    if (w) w.textContent = countWord(selected.length);
    $('suggestBtn').disabled = selected.length === 0;
  }

  /* ---------- matching ---------- */
  function score(recipe) {
    var have = 0;
    recipe.ing.forEach(function (i) { if (selected.indexOf(i) !== -1) have++; });
    var total = recipe.ing.length;
    return {
      recipe: recipe,
      have: have,
      total: total,
      missing: total - have,
      pct: total ? Math.round((have / total) * 100) : 0
    };
  }

  function missingList(recipe) {
    return recipe.ing.filter(function (i) { return selected.indexOf(i) === -1; });
  }

  var DIFF_RANK = { 'سهل': 1, 'متوسط': 2, 'صعب': 3 };

  function sortScores(list, mode) {
    var out = list.slice();
    if (mode === 'time') {
      out.sort(function (a, b) { return a.recipe.t - b.recipe.t; });
    } else if (mode === 'easy') {
      out.sort(function (a, b) { return (DIFF_RANK[a.recipe.d] - DIFF_RANK[b.recipe.d]) || (a.recipe.t - b.recipe.t); });
    } else if (mode === 'az') {
      out.sort(function (a, b) { return a.recipe.n.localeCompare(b.recipe.n, 'ar'); });
    } else {
      out.sort(function (a, b) {
        return (a.missing - b.missing) || (b.have - a.have) || (a.recipe.t - b.recipe.t);
      });
    }
    return out;
  }

  function tileClass(i) { return 't' + ((i % 6) + 1); }

  function cardHTML(s, idx, featured) {
    var r = s.recipe;
    var miss = missingList(r);
    var tile = '<div class="tile ' + tileClass(idx) + '"><svg><use href="#i-' + r.icon + '"/></svg></div>';
    var meta = '<div class="meta"><span>' + ar(r.t) + ' دقيقة</span><span class="dot"></span><span>' + r.d + '</span>' +
      (featured ? '<span class="dot"></span><span>' + ar(r.ing.length) + ' مكونات</span>' : '') + '</div>';
    var barCls = 'bar' + (miss.length ? ' part' : '');
    var bar = '<div class="' + barCls + '"><i style="width:' + s.pct + '%"></i></div>';
    var line;
    if (!miss.length) {
      line = '<div class="matchline">كل المكونات عندك</div>';
    } else {
      line = '<div class="matchline' + (s.pct < 70 ? ' warn' : '') + '">' + ar(s.have) + ' من ' + ar(s.total) + ' عندك' +
        ' <span class="miss">·</span> <span class="misschip">ناقص: ' + miss.slice(0, 2).join('، ') + '</span></div>';
    }

    if (featured) {
      return '<button type="button" class="card featured" data-idx="' + idx + '">' + tile +
        '<div class="fbody"><div class="tagrow"><span class="besttag">أحسن اختيار النهاردة</span>' +
        (miss.length ? '' : '<span class="oktag"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.6"><path d="M20 6L9 17l-5-5"/></svg>كل حاجة عندك</span>') +
        '</div><h3>' + r.n + '</h3>' +
        '<div class="sub">' + (miss.length
          ? 'ناقصك ' + (miss.length === 1 ? 'بس ' : 'بس ') + miss.slice(0, 2).join(' و') + '، وباقي مكونات الأكلة عندك.'
          : 'كل اللي فيها موجود عندك، وجاهزة في ' + ar(r.t) + ' دقيقة.') + '</div>' +
        '<div class="frow">' + meta + '<span class="cta">طريقة التحضير <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></span></div>' +
        '</div></button>';
    }
    return '<button type="button" class="card" data-idx="' + idx + '">' + tile +
      '<h3>' + r.n + '</h3>' + meta + bar + line + '</button>';
  }

  function renderResults() {
    var host = $('cards');
    $('selectedLine').innerHTML = '<span class="sl">مكوناتك:</span>' +
      selected.map(function (n) { return '<span class="minichip">' + n + '</span>'; }).join('');

    if (!selected.length) {
      lastResults = [];
      $('resTitle').textContent = 'لسه مختارتش مكونات';
      $('resSub').textContent = 'ارجع للرئيسية وعلّم على اللي عندك في البيت، وبعدين دوس «اقترح لي أكل».';
      host.innerHTML = '<p class="empty-state">علّم على مكوناتك الأول عشان نقولك تعمل إيه.</p>';
      return;
    }

    var scored = RECIPES.map(score);
    var withAny = scored.filter(function (s) { return s.have > 0; });
    var near = withAny.filter(function (s) { return s.missing <= 2 && s.pct >= 50; });
    if (near.length < 4) near = sortScores(withAny, 'match').slice(0, 8);
    var showAll = sortMode === 'all';
    var list = showAll ? sortScores(scored, 'time') : sortScores(near, sortMode);

    var full = scored.filter(function (s) { return s.missing === 0; }).length;
    if (showAll) {
      $('resTitle').innerHTML = 'المكتبة كلها <em>' + ar(RECIPES.length) + '</em> أكلة';
      $('resSub').textContent = 'دوس على أي أكلة تشوف مكوناتها وطريقتها، والشريط بيوريك إيه اللي عندك منها.';
    } else {
      $('resTitle').innerHTML = full > 0
        ? 'تقدر تعمل <em>' + ar(full) + '</em> أكلة'
        : 'أقرب <em>' + ar(list.length) + '</em> أكلة للي عندك';
      $('resSub').textContent = full > 0
        ? 'دول اللي كل مكوناتهم عندك — وتحتها أقرب أكلات ناقصها حاجة بسيطة'
        : 'مرتبة بالأكل اللي ناقصه أقل حاجة من مطبخك';
    }

    lastResults = list;
    if (!list.length) {
      host.innerHTML = '<p class="empty-state">مفيش أكلة قريبة من اللي اخترته. جرّب تعلّم على مكوّن أساسي زي الرز أو البيض أو المكرونة.</p>';
      return;
    }
    var html = '';
    var start = 0;
    if (!showAll && sortMode === 'match' && list[0] && list[0].missing <= 1) {
      html += cardHTML(list[0], 0, true);
      start = 1;
    }
    var shown = showAll ? list.length : Math.min(list.length, 24);
    for (var i = start; i < shown; i++) html += cardHTML(list[i], i, false);
    host.innerHTML = html;
    if (list.length > shown) {
      host.insertAdjacentHTML('beforeend',
        '<p class="empty-state" style="grid-column:1/-1">وفيه ' + ar(list.length - shown) + ' أكلة كمان قريبة من مكوناتك — دوس «كل الأكلات» تشوف المكتبة كلها.</p>');
    }
  }

  function renderAll() {
    var scored = RECIPES.map(function (r) {
      return { recipe: r, have: 0, total: r.ing.length, missing: 0, pct: 0 };
    });
    var list = sortScores(scored, sortModeAll === 'az' ? 'az' : sortModeAll);
    $('allSub').textContent = 'المكتبة كلها (' + ar(RECIPES.length) + ' أكلة) — دوس على أي أكلة تشوف مكوناتها وطريقتها.';
    var host = $('cardsAll');
    var html = '';
    list.forEach(function (s, i) {
      var r = s.recipe;
      html += '<button type="button" class="card" data-all="' + i + '">' +
        '<div class="tile ' + tileClass(i) + '"><svg><use href="#i-' + r.icon + '"/></svg></div>' +
        '<h3>' + r.n + '</h3>' +
        '<div class="meta"><span>' + ar(r.t) + ' دقيقة</span><span class="dot"></span><span>' + r.d + '</span><span class="dot"></span><span>' + ar(r.ing.length) + ' مكونات</span></div>' +
        '</button>';
    });
    host.innerHTML = html;
    host.dataset.list = JSON.stringify(list.map(function (s) { return s.recipe.n; }));
  }

  /* ---------- recipe sheet ---------- */
  function openRecipe(name) {
    var r = null;
    for (var i = 0; i < RECIPES.length; i++) if (RECIPES[i].n === name) { r = RECIPES[i]; break; }
    if (!r) return;

    $('sheetTitle').textContent = r.n;
    $('sheetTile').className = 'sheet-tile ' + tileClass(i % 6);
    $('sheetTile').innerHTML = '<svg><use href="#i-' + r.icon + '"/></svg>';
    $('sheetMeta').innerHTML = '<span>' + ar(r.t) + ' دقيقة</span><span class="dot"></span><span>' + r.d + '</span><span class="dot"></span><span>' + ar(r.ing.length) + ' مكونات</span>';

    var ing = '';
    r.ing.forEach(function (n) {
      var have = selected.indexOf(n) !== -1;
      ing += '<span class="misschip" style="' + (have ? 'background:#EAF0EA;border-color:#D9E3D9;color:#2A5C48' : '') + '">' +
        (have ? '✓ ' : '') + n + '</span>';
    });
    $('sheetIng').innerHTML = ing;

    var steps = '';
    r.steps.forEach(function (s) { steps += '<li>' + s + '</li>'; });
    $('sheetSteps').innerHTML = steps;

    $('sheet').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeSheet() {
    $('sheet').hidden = true;
    document.body.style.overflow = '';
  }

  /* ---------- routing ---------- */
  function setView(name) {
    ['home', 'results', 'all', 'about'].forEach(function (v) {
      $('view-' + v).hidden = v !== name;
    });
    document.querySelectorAll('#nav a').forEach(function (a) {
      a.classList.toggle('on', a.dataset.route === name);
    });
    $('actionbar').style.display = (name === 'home') ? '' : 'none';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function route() {
    if (!$('sheet').hidden) closeSheet();
    var h = location.hash || '#/';
    if (h.indexOf('#/results') === 0) { renderResults(); setView('results'); }
    else if (h.indexOf('#/all') === 0) { renderAll(); setView('all'); }
    else if (h.indexOf('#/about') === 0) { setView('about'); }
    else { setView('home'); }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', function (e) {
    var chip = e.target.closest('.chip');
    if (chip) { toggleIngredient(chip.dataset.name, chip); return; }

    var card = e.target.closest('.card');
    if (card && card.dataset.idx !== undefined) {
      var s = lastResults[+card.dataset.idx];
      if (s) openRecipe(s.recipe.n);
      return;
    }
    if (card && card.dataset.all !== undefined) {
      var names = JSON.parse($('cardsAll').dataset.list || '[]');
      var nm = names[+card.dataset.all];
      if (nm) openRecipe(nm);
      return;
    }

    if (e.target.closest('[data-close]')) { closeSheet(); return; }

    var tab = e.target.closest('.tab');
    if (tab) {
      activeCat = tab.dataset.cat;
      document.querySelectorAll('.tab').forEach(function (t) {
        var on = t === tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      renderGroups();
      return;
    }

    var sort = e.target.closest('.sort');
    if (sort) {
      var box = sort.parentElement;
      box.querySelectorAll('.sort').forEach(function (b) { b.classList.toggle('on', b === sort); });
      if (box.id === 'sortsAll') { sortModeAll = sort.dataset.sort; renderAll(); }
      else { sortMode = sort.dataset.sort; renderResults(); }
      return;
    }
  });

  $('ingSearch').addEventListener('input', function (e) {
    searchTerm = e.target.value.trim();
    renderGroups();
  });

  $('clearSel').addEventListener('click', function () {
    selected = [];
    saveSelection();
    renderGroups();
    updateSelectionBar();
  });

  $('suggestBtn').addEventListener('click', function () {
    if (!selected.length) return;
    sortMode = 'match';
    document.querySelectorAll('#sorts .sort').forEach(function (b) {
      b.classList.toggle('on', b.dataset.sort === 'match');
    });
    location.hash = '#/results';
    renderResults();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('sheet').hidden) closeSheet();
  });

  window.addEventListener('hashchange', route);

  /* ---------- toast ---------- */
  var toastTimer = null;
  function showToast(main, small) {
    $('toastText').innerHTML = main + (small ? '<small>' + small + '</small>' : '');
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { $('toast').hidden = true; }, 7000);
  }

  /* ---------- service worker ---------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      function maybeToast() {
        var shown = false;
        try { shown = localStorage.getItem(TOAST_KEY) === '1'; } catch (e) {}
        if (shown) return;
        showToast('بقت جاهزة على جهازك', 'تفتحها من غير نت في أي وقت');
        try { localStorage.setItem(TOAST_KEY, '1'); } catch (e) {}
      }
      if (navigator.serviceWorker.controller) { maybeToast(); return; }
      navigator.serviceWorker.addEventListener('controllerchange', maybeToast);
      if (reg.active) { maybeToast(); return; }
      var worker = reg.installing || reg.waiting;
      if (worker) {
        worker.addEventListener('statechange', function () {
          if (worker.state === 'activated') maybeToast();
        });
      }
    }).catch(function () {});
  }

  /* ---------- init ---------- */
  try {
    var pre = new URLSearchParams(location.search).get('sel');
    if (pre) {
      var all = CATALOG.reduce(function (a, c) { return a.concat(c.items); }, []);
      selected = pre.split(',').map(function (x) { return x.trim(); }).filter(function (x) { return all.indexOf(x) !== -1; });
    }
  } catch (e) {}

  updateCounters();
  renderGroups();
  updateSelectionBar();
  route();
  registerSW();

  window.addEventListener('online', function () { /* offline-first: no-op */ });
})();
