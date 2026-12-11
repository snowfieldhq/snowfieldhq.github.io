/* Scoped runtime for Snowfield Sales Partner Brief: surface switcher, mobile nav drawer,
   desktop-only collapsible honeycomb (never rendered <= 899px), Copy Opener, and 10-hr/wk calculator. */
(function () {
  const R = document.documentElement;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  R.classList.add('js');

  const wb = $('#wb') || R;
  const pane = $('.pane') || document.body;
  const store = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch { return null; }
  };

  /* 1. Surface switcher (Light / Paper / Obsidian) */
  const NAMES = { dark: 'Obsidian', paper: 'Paper', light: 'Light' };
  const STATIC_BG = { dark: '#0D0B12', paper: '#F5F2EB', light: '#FAF9FC' };
  const surfBtn = $('#surface');
  const surfMenu = $('#surface-menu');
  const metaTheme = $('meta[name=theme-color]');

  function syncSurfaceUI() {
    const th = NAMES[R.dataset.theme] ? R.dataset.theme : 'light';
    if (surfBtn) {
      const lbl = surfBtn.querySelector('.lbl');
      if (lbl) lbl.textContent = NAMES[th];
      surfBtn.setAttribute('aria-label', 'Page color: ' + NAMES[th]);
    }
    $$('[data-theme-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themePick === th)));
    const bg = STATIC_BG[th] || '#FAF9FC';
    R.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    if (metaTheme) metaTheme.content = bg;
  }

  function closeSurface(refocus) {
    if (!surfMenu || surfMenu.hidden) return;
    surfMenu.hidden = true;
    if (surfBtn) surfBtn.setAttribute('aria-expanded', 'false');
    if (refocus && surfBtn) { try { surfBtn.focus({ preventScroll: true }); } catch {} }
  }

  if (surfBtn && surfMenu) {
    surfBtn.addEventListener('click', () => {
      const open = surfMenu.hidden;
      closeNav(false);
      surfMenu.hidden = !open;
      surfBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        const ar = surfBtn.getBoundingClientRect();
        const rightGap = Math.max(10, Math.round(innerWidth - ar.right));
        surfMenu.style.right = Math.min(rightGap, Math.max(10, innerWidth - 326)) + 'px';
        syncSurfaceUI();
      }
    });
    const closeBtn = $('[data-close="surface"]');
    if (closeBtn) closeBtn.addEventListener('click', () => closeSurface(true));
    $$('[data-theme-pick]').forEach(b => b.addEventListener('click', () => {
      const next = b.dataset.themePick;
      if (!NAMES[next]) return;
      R.dataset.theme = next;
      store('sf-surface', next);
      syncSurfaceUI();
      fitHex();
    }));
  }

  /* 2. Mobile nav drawer (hidden on load, closes cleanly on outside click / Escape / anchor click) */
  const navBtn = $('#nav-toggle');
  const navMenu = $('#nav-menu');
  function closeNav(refocus) {
    if (!navMenu || navMenu.hidden) return;
    navMenu.hidden = true;
    if (navBtn) navBtn.setAttribute('aria-expanded', 'false');
    if (refocus && navBtn) { try { navBtn.focus({ preventScroll: true }); } catch {} }
  }
  if (navBtn && navMenu) {
    navBtn.addEventListener('click', () => {
      const open = navMenu.hidden;
      closeSurface(false);
      navMenu.hidden = !open;
      navBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        const r = navBtn.getBoundingClientRect();
        navMenu.style.left = Math.max(10, Math.min(Math.round(r.left), Math.max(10, innerWidth - 350))) + 'px';
      }
    });
    const navClose = $('[data-close="nav"]');
    if (navClose) navClose.addEventListener('click', () => closeNav(true));
    navMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => closeNav(false)));
  }

  document.addEventListener('click', e => {
    const t = e.target;
    if (surfMenu && !surfMenu.hidden && !surfMenu.contains(t) && (!surfBtn || !surfBtn.contains(t))) closeSurface(false);
    if (navMenu && !navMenu.hidden && !navMenu.contains(t) && (!navBtn || !navBtn.contains(t))) closeNav(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (surfMenu && !surfMenu.hidden) closeSurface(true);
    else if (navMenu && !navMenu.hidden) closeNav(true);
  });

  /* 3. Interactive 10-hour commission calculator (exact integer-cent arithmetic, half-up rounding) */
  const TIERS = {
    starter: { label: 'Starter', setup: 297, monthly: 99 },
    core: { label: 'Core Multi-Service', setup: 1000, monthly: 249 },
    full: { label: 'Full 6-Service Stack', setup: 2000, monthly: 399 },
  };
  let tierKey = 'core';
  let shopsPerMonth = 2;
  let hoursPerWeek = 10;

  const fmtMoney = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtClean = n => Number.isInteger(n) ? '$' + n.toLocaleString('en-US') : fmtMoney(n);

  function renderCalc() {
    const t = TIERS[tierKey] || TIERS.core;
    const setupCutCents = Math.round(t.setup * 40);
    const monthlyCutCents = Math.round(t.monthly * 20);
    const setupCut = setupCutCents / 100;
    const monthlyCut = monthlyCutCents / 100;

    const m1Cents = shopsPerMonth * setupCutCents + shopsPerMonth * monthlyCutCents;
    const m3Cents = shopsPerMonth * setupCutCents + (shopsPerMonth * 3) * monthlyCutCents;
    const m6Cents = shopsPerMonth * setupCutCents + (shopsPerMonth * 6) * monthlyCutCents;
    const cumSetups = shopsPerMonth * 6;
    const cumActiveMonths = shopsPerMonth * 21; // 1+2+3+4+5+6 = 21
    const cum6Cents = cumSetups * setupCutCents + cumActiveMonths * monthlyCutCents;
    const hrsPerMonth = hoursPerWeek * 4;
    // Exact integer half-up rounding to cents: floor((2 * m6Cents + hrsPerMonth) / (2 * hrsPerMonth)) / 100
    const impliedHr = Math.floor((m6Cents * 2 + hrsPerMonth) / (2 * hrsPerMonth)) / 100;

    const m1 = m1Cents / 100;
    const m3 = m3Cents / 100;
    const m6 = m6Cents / 100;
    const cum6 = cum6Cents / 100;

    const set = (sel, txt) => { const el = $(sel); if (el) el.textContent = txt; };
    set('[data-out="calc-shops"]', String(shopsPerMonth));
    set('[data-out="calc-hours"]', `${hoursPerWeek} hrs/wk (${hrsPerMonth} hrs/mo)`);
    set('[data-out="calc-m1"]', fmtMoney(m1));
    set('[data-out="calc-m1-sub"]', `${shopsPerMonth} setups + ${shopsPerMonth} active`);
    set('[data-out="calc-m3"]', fmtMoney(m3));
    set('[data-out="calc-m3-sub"]', `${shopsPerMonth} new + ${shopsPerMonth * 3} active`);
    set('[data-out="calc-m6"]', fmtMoney(m6));
    set('[data-out="calc-m6-sub"]', `${shopsPerMonth} new + ${shopsPerMonth * 6} active`);
    set('[data-out="calc-cum6"]', fmtMoney(cum6));
    set('[data-out="calc-cum6-sub"]', `${cumSetups} setups + ${cumActiveMonths} client-mos`);
    set('[data-out="calc-hr"]', `${fmtMoney(impliedHr)}/hr`);
    set(
      '[data-out="calc-formula"]',
      `Month 6 payout: (${shopsPerMonth} × ${fmtClean(setupCut)} setup) + (${shopsPerMonth * 6} active × ${fmtClean(monthlyCut)}/mo) = ${fmtMoney(m6)}. Implied rate: ${fmtMoney(m6)} ÷ ${hrsPerMonth} hrs = ${fmtMoney(impliedHr)}/hr.`
    );

    $$('[data-calc-tier]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.calcTier === tierKey)));
    const minus = $('[data-calc-step="-1"]');
    const plus = $('[data-calc-step="1"]');
    if (minus) minus.disabled = shopsPerMonth <= 1;
    if (plus) plus.disabled = shopsPerMonth >= 6;
    const slider = $('[data-calc-hours]');
    if (slider) {
      slider.value = String(hoursPerWeek);
      const pct = Math.round(((hoursPerWeek - 5) / 15) * 100);
      slider.style.setProperty('--pct', pct + '%');
    }
  }

  $$('[data-calc-tier]').forEach(b => b.addEventListener('click', () => {
    tierKey = b.dataset.calcTier;
    renderCalc();
  }));
  $$('[data-calc-step]').forEach(b => b.addEventListener('click', () => {
    const delta = Number(b.dataset.calcStep) || 0;
    shopsPerMonth = Math.max(1, Math.min(6, shopsPerMonth + delta));
    renderCalc();
  }));
  const hrSlider = $('[data-calc-hours]');
  if (hrSlider) {
    hrSlider.addEventListener('input', () => {
      hoursPerWeek = Math.max(5, Math.min(20, Math.round(Number(hrSlider.value) || 10)));
      renderCalc();
    });
  }
  renderCalc();

  /* 4. Copy 19-word opener (only reports Copied after clipboard write actually succeeds) */
  const copyBtn = $('[data-copy-opener]');
  const openerEl = $('#opener-text');
  if (copyBtn && openerEl) {
    copyBtn.addEventListener('click', () => {
      const txt = openerEl.textContent.trim().replace(/^[“"]|[”"]$/g, '');
      const done = () => {
        copyBtn.textContent = 'Copied to Clipboard';
        setTimeout(() => { copyBtn.textContent = 'Copy Opener'; }, 2000);
      };
      const manualHint = () => {
        copyBtn.textContent = 'Select the opener to copy';
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done).catch(manualHint);
      } else {
        manualHint();
      }
    });
  }

  /* 5. Desktop-only interactive right-edge honeycomb (>= 900px only; never loaded on phones <= 899px) */
  const comb = $('#comb');
  const phoneNoHex = matchMedia('(max-width: 899px)');
  let wide = false;
  let stops = [];
  let hit = null, res = null, scrubPill = null;

  function activeSecName() {
    const secs = $$('main section[data-name]');
    const sy = scrollY + 120;
    let name = secs.length ? secs[0].dataset.name : '';
    for (const s of secs) {
      if (s.getBoundingClientRect().top + scrollY <= sy) name = s.dataset.name;
    }
    return name;
  }

  function setWide(next, moveFocus) {
    wide = Boolean(next);
    if (wide) wb.dataset.wide = '1'; else delete wb.dataset.wide;
    fitHex();
    if (moveFocus) {
      const target = wide ? res : hit;
      if (target && !target.hidden) { try { target.focus({ preventScroll: true }); } catch {} }
    }
  }

  function setupHexControls() {
    if (phoneNoHex.matches || hit || !comb) return;
    hit = document.createElement('button');
    hit.type = 'button';
    hit.className = 'hex-hit';
    hit.setAttribute('aria-label', 'Drag up or down to scroll, or tap to hide the honeycomb column');
    hit.title = 'Drag to scroll · Tap to hide and widen the text';
    hit.innerHTML = '<span class="hex-cue" aria-hidden="true">Drag to scroll · Tap to hide</span>';

    res = document.createElement('button');
    res.type = 'button';
    res.className = 'hex-restore';
    res.hidden = true;
    res.setAttribute('aria-label', 'Show the honeycomb column');
    res.title = 'Tap to bring the honeycomb back';
    res.innerHTML = '<svg viewBox="0 0 10 12" aria-hidden="true"><polygon points="5,0.8 9.2,3.2 9.2,8.8 5,11.2 0.8,8.8 0.8,3.2" fill="none" stroke="currentColor" stroke-width="1.2"/></svg><span class="hr-lbl">Honeycomb</span>';

    scrubPill = document.createElement('div');
    scrubPill.className = 'hex-scrub';
    scrubPill.hidden = true;
    scrubPill.setAttribute('aria-hidden', 'true');
    pane.append(hit, res, scrubPill);

    const THRESH = 6;
    const sc = { active: false, dragging: false, moved: false, id: null, sx: 0, sy: 0, ignoreClick: false };

    function applyPos(clientY) {
      if (!hit || hit.hidden) return;
      const hr = hit.getBoundingClientRect();
      if (hr.height <= 4) return;
      const minY = stops && Number.isFinite(stops.minY) ? stops.minY : 12;
      const maxY = stops && Number.isFinite(stops.maxY) ? stops.maxY : Math.max(24, hr.height - 12);
      const topY = hr.top + minY;
      const botY = hr.top + maxY;
      const u = Math.max(0, Math.min(1, (clientY - topY) / Math.max(1, botY - topY)));
      const se = document.scrollingElement || R;
      const max = Math.max(0, se.scrollHeight - innerHeight);
      window.scrollTo(0, Math.round(u * max));
      paintHex();
      const pct = Math.round(u * 100);
      const secName = activeSecName();
      scrubPill.replaceChildren(
        Object.assign(document.createElement('i'), { className: 'hs-dot' }),
        Object.assign(document.createElement('b'), { textContent: pct + '%' }),
        ...(secName ? [Object.assign(document.createElement('span'), { textContent: secName })] : [])
      );
      scrubPill.style.top = Math.max(52, Math.min(innerHeight - 40, Math.round(clientY - 14))) + 'px';
      scrubPill.style.right = Math.round(hr.width + 10) + 'px';
    }

    hit.addEventListener('pointerdown', e => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || e.isPrimary === false || sc.active) return;
      sc.active = true; sc.dragging = false; sc.moved = false; sc.id = e.pointerId; sc.sx = e.clientX; sc.sy = e.clientY;
      try { hit.setPointerCapture(e.pointerId); } catch {}
    });
    hit.addEventListener('pointermove', e => {
      if (!sc.active || (sc.id !== null && e.pointerId !== sc.id)) return;
      const dy = Math.abs(e.clientY - sc.sy), dx = Math.abs(e.clientX - sc.sx);
      if (dy > THRESH || dx > THRESH) sc.moved = true;
      if (!sc.dragging) {
        if (dy > THRESH && dy >= dx * 0.65) {
          sc.dragging = true;
          pane.classList.add('scrubbing');
          scrubPill.hidden = false;
          applyPos(e.clientY);
        }
      } else {
        applyPos(e.clientY);
      }
      if (e.cancelable) e.preventDefault();
    });
    const finish = (cancel, y) => {
      if (!sc.active) return;
      const wasDrag = sc.dragging, wasMoved = sc.moved;
      if (wasDrag && !cancel && Number.isFinite(y)) applyPos(y);
      pane.classList.remove('scrubbing');
      scrubPill.hidden = true;
      if (!cancel && (wasDrag || wasMoved)) { sc.ignoreClick = true; setTimeout(() => { sc.ignoreClick = false; }, 120); }
      if (sc.id !== null) { try { if (hit.hasPointerCapture(sc.id)) hit.releasePointerCapture(sc.id); } catch {} }
      sc.active = false; sc.dragging = false; sc.moved = false; sc.id = null;
    };
    hit.addEventListener('pointerup', e => finish(false, e.clientY));
    hit.addEventListener('pointercancel', () => finish(true));
    hit.addEventListener('lostpointercapture', () => finish(true));
    hit.addEventListener('click', e => {
      if (sc.ignoreClick || sc.dragging) { sc.ignoreClick = false; return; }
      setWide(true, document.activeElement === hit && (e.detail === 0 || hit.matches(':focus-visible')));
    });
    res.addEventListener('click', e => {
      setWide(false, document.activeElement === res && (e.detail === 0 || res.matches(':focus-visible')));
    });
  }

  function paintHex() {
    if (!stops || !stops.cells || !stops.cells.length || typeof window.SnowfieldHex === 'undefined') return;
    const se = document.scrollingElement || R;
    const max = Math.max(0, se.scrollHeight - innerHeight);
    const u = max > 0 ? Math.max(0, Math.min(1, scrollY / max)) : 0;
    window.SnowfieldHex.paintGradient(stops, u, R.dataset.theme === 'dark' ? 'dark' : 'light');
  }

  function fitHex() {
    if (!comb) return;
    const isPhone = phoneNoHex.matches;
    if (isPhone) {
      comb.innerHTML = '';
      comb.style.display = 'none';
      if (hit) { hit.remove(); hit = null; }
      if (res) { res.remove(); res = null; }
      if (scrubPill) { scrubPill.remove(); scrubPill = null; }
      stops = [];
      return;
    }
    if (typeof window.SnowfieldHex === 'undefined') return;
    comb.style.display = '';
    setupHexControls();
    const W = innerWidth;
    const H = Math.max(80, innerHeight - 44);
    const band = wide ? 0 : Math.round(comb.getBoundingClientRect().width || Math.min(212, Math.max(42, W * 0.125)));
    const slim = band < 54;
    comb.classList.toggle('slim', slim);
    const Rhex = slim ? Math.max(8, Math.min(15.5, (band - 2) / Math.sqrt(3))) : Math.max(21, Math.min(27.84, band / 4.8));
    stops = !wide && band >= 16 ? window.SnowfieldHex.band(comb, { width: band, height: H, R: Rhex, edge: slim ? 1 : 2, slim }) : [];
    if (hit && res) {
      const showHit = !wide && band >= 16;
      hit.hidden = !showHit;
      if (showHit) { hit.style.width = band + 'px'; hit.style.height = H + 'px'; }
      res.hidden = !wide;
    }
    paintHex();
  }

  addEventListener('scroll', () => paintHex(), { passive: true });
  let rz = 0;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fitHex, 120); });

  function loadHexDesktop() {
    if (phoneNoHex.matches) { fitHex(); return; }
    const s = document.createElement('script');
    s.src = '../js/hexfield.min.js';
    s.onload = () => fitHex();
    document.head.append(s);
  }

  syncSurfaceUI();
  if (document.readyState === 'complete') loadHexDesktop();
  else addEventListener('load', loadHexDesktop);
})();
