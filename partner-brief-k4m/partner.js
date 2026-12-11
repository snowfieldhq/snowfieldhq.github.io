/* Snowfield sales partnership page runtime.
   Canonical Snowfield snowfall.min.js + r1301.json + Snow popover + Light-Pass +
   desktop-only honeycomb (never rendered <= 899px) + closer calculator + fictional prospect CRM. */
(function () {
  const R = document.documentElement;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  R.classList.add('js');

  const wb = $('#wb') || R;
  const pane = $('.pane') || document.body;
  const canvas = $('#sky');
  const comb = $('#comb');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const store = (k, v) => {
    try {
      if (v === undefined) return localStorage.getItem(k);
      localStorage.setItem(k, v);
    } catch { return null; }
  };

  /* 1. Surface switcher (Light / Paper / Obsidian): static background default (Dec 7 ruling) */
  const NAMES = { dark: 'Obsidian', paper: 'Paper', light: 'Light' };
  const STATIC_BG = { dark: '#0D0B12', paper: '#F5F2EB', light: '#FAF9FC' };
  const surfBtn = $('#surface'), surfMenu = $('#surface-menu');
  const snowBtn = $('#snow'), snowMenu = $('#snow-menu');
  const navBtn = $('#nav-toggle'), navMenu = $('#nav-menu');
  const metaTheme = $('meta[name=theme-color]');
  const dark = () => R.dataset.theme === 'dark';

  /* Snowfall state: default ON at 25% Quiet on fresh visits (never treat null as 0!) */
  const LEVEL_PCT = { off: 0, quiet: 25, flurry: 50, heavy: 75, blizzard: 100 };
  const LEVEL_DESC = {
    off: 'Off: snow is hidden.',
    quiet: 'Quiet: light hexagonal snow.',
    flurry: 'Flurry: steady winter drift.',
    heavy: 'Heavy: dense Snowfield snowfall.',
    blizzard: 'Blizzard: full winter squall.'
  };
  const SKY_DESC = {
    calm: 'Calm snowfall.',
    gust: 'A brisk crosswind sweeps across the page.',
    storm: 'Storm squall active.',
    lightning: 'Lattice lightning flash triggered.',
    crystal: 'A crystal crosses the sky.',
    angel: 'Snow Angel gliding across the flakes.'
  };
  let snow = null;
  let raf = 0, clock = 0, last = 0, cost = 16, gap = 33;
  let on = store('sf-snow') !== 'off';
  const rawDensity = store('sf-snow-density');
  let density = rawDensity === null || rawDensity === '' ? (on ? 25 : 0) : Number(rawDensity);
  if (!Number.isFinite(density) || density < 0 || density > 100) density = on ? 25 : 0;
  if (density === 0) on = false;
  let lastDensity = density > 0 ? density : 25;
  let skyMode = 'calm';
  let stops = null;

  const snowActive = () => on && density > 0 && !reduce.matches;
  const pctToLevel = p => p <= 0 ? 'off' : p <= 35 ? 'quiet' : p <= 62 ? 'flurry' : p <= 87 ? 'heavy' : 'blizzard';
  const pctName = p => ({ off: 'Off', quiet: 'Quiet', flurry: 'Flurry', heavy: 'Heavy', blizzard: 'Blizzard' })[pctToLevel(p)];

  function closeMenus(refocusEl) {
    if (surfMenu && !surfMenu.hidden) { surfMenu.hidden = true; if (surfBtn) surfBtn.setAttribute('aria-expanded', 'false'); }
    if (snowMenu && !snowMenu.hidden) { snowMenu.hidden = true; if (snowBtn) snowBtn.setAttribute('aria-expanded', 'false'); }
    if (navMenu && !navMenu.hidden) { navMenu.hidden = true; if (navBtn) navBtn.setAttribute('aria-expanded', 'false'); }
    if (refocusEl) { try { refocusEl.focus({ preventScroll: true }); } catch {} }
  }

  function positionMenu(menu, btn) {
    if (!menu || !btn) return;
    const ar = btn.getBoundingClientRect();
    const rightGap = Math.max(10, Math.round(innerWidth - ar.right));
    menu.style.right = Math.min(rightGap, Math.max(10, innerWidth - 326)) + 'px';
  }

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
    if (snow) snow.set({ color: dark() ? '220,235,247' : '82,114,140' });
  }

  function syncSnowUI(customMsg) {
    const active = snowActive();
    const pct = active ? density : 0;
    const lvl = active ? pctToLevel(pct) : 'off';
    wb.dataset.snow = active ? 'on' : 'off';
    if (snowBtn) {
      snowBtn.setAttribute('aria-pressed', String(active));
      snowBtn.disabled = reduce.matches;
      snowBtn.title = reduce.matches ? 'Snow paused (reduced motion)' : (active ? `Snow & motion (${pct}%)` : 'Snow & motion (Off)');
    }
    const ro = $('[data-snow-readout]');
    if (ro) ro.textContent = reduce.matches ? 'Motion off' : (active ? `${pct}% · ${pctName(pct)}` : 'Off');
    const sl = $('[data-snow-slider]');
    if (sl) { sl.disabled = reduce.matches; sl.value = String(pct); sl.style.setProperty('--pct', pct + '%'); }
    $$('[data-snow-level]').forEach(b => {
      b.disabled = reduce.matches && b.dataset.snowLevel !== 'off';
      b.setAttribute('aria-pressed', String(b.dataset.snowLevel === lvl));
    });
    $$('[data-sky]').forEach(b => {
      b.disabled = reduce.matches;
      b.setAttribute('aria-pressed', String(active && b.dataset.sky === skyMode));
    });
    const sd = $('[data-snow-desc]');
    if (sd) sd.textContent = customMsg || (reduce.matches ? 'Reduced motion is active, so snow stays off.' : (LEVEL_DESC[lvl] || LEVEL_DESC.quiet));
  }

  function setSurface(next) {
    if (!NAMES[next]) return;
    R.dataset.theme = next;
    store('sf-surface', next);
    syncSurfaceUI();
    fit();
  }

  function setSnowDensity(val) {
    const p = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    density = p;
    if (p <= 0) {
      on = false; skyMode = 'calm';
      store('sf-snow', 'off'); store('sf-snow-density', '0');
      clearLightPass();
      if (snow) { snow.clearFlash(); snow.wipe(); }
    } else {
      on = true; lastDensity = p;
      store('sf-snow', 'on'); store('sf-snow-density', String(p));
      if (snow) { snow.setDensity(p); snow.draw(); }
    }
    syncSnowUI();
    run();
  }

  /* 2. Zero-blur Light-Pass (CSS Highlights API) */
  let lpTimer = 0;
  function clearLightPass() {
    clearTimeout(lpTimer);
    if (window.CSS && CSS.highlights) { try { CSS.highlights.delete('sf-light-pass'); } catch {} }
  }
  function lightPassElement(el, ms) {
    if (!el || reduce.matches || !snowActive() || !window.CSS || !CSS.highlights || typeof Highlight === 'undefined') return;
    try {
      const r = document.createRange();
      r.selectNodeContents(el);
      CSS.highlights.set('sf-light-pass', new Highlight(r));
      clearTimeout(lpTimer);
      lpTimer = setTimeout(clearLightPass, ms || 950);
    } catch {}
  }
  function initLightBeats() {
    const beats = $$('[data-living-beat="light-pass"]');
    if (!beats.length || !('IntersectionObserver' in window)) return;
    const seen = new WeakSet();
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        if (en.isIntersecting && !seen.has(en.target) && snowActive()) {
          seen.add(en.target);
          lightPassElement(en.target, 960);
        }
      });
    }, { threshold: 0.6 });
    beats.forEach(b => io.observe(b));
  }

  function triggerSky(kind) {
    if (reduce.matches) return false;
    if (!snowActive()) setSnowDensity(lastDensity > 0 ? lastDensity : 25);
    if (!snow) return false;
    skyMode = kind;
    if (kind === 'calm') { clearLightPass(); if (typeof snow.calm === 'function') snow.calm(); }
    else if (typeof snow[kind] === 'function') snow[kind]();
    if (kind === 'lightning') {
      const target = $$('[data-living-beat="light-pass"]')[0] || $('.hero h1');
      if (target) lightPassElement(target, 920);
    }
    snow.draw();
    syncSnowUI(SKY_DESC[kind]);
    run();
    return true;
  }

  if (surfBtn && surfMenu) {
    surfBtn.addEventListener('click', () => {
      const open = surfMenu.hidden;
      closeMenus();
      if (open) { surfMenu.hidden = false; surfBtn.setAttribute('aria-expanded', 'true'); positionMenu(surfMenu, surfBtn); syncSurfaceUI(); }
    });
    $$('[data-theme-pick]').forEach(b => b.addEventListener('click', () => setSurface(b.dataset.themePick)));
  }
  if (snowBtn && snowMenu) {
    snowBtn.addEventListener('click', () => {
      const open = snowMenu.hidden;
      closeMenus();
      if (open) { snowMenu.hidden = false; snowBtn.setAttribute('aria-expanded', 'true'); positionMenu(snowMenu, snowBtn); syncSnowUI(); }
    });
    const slider = $('[data-snow-slider]');
    if (slider) slider.addEventListener('input', e => setSnowDensity(e.target.value));
    $$('[data-snow-level]').forEach(b => b.addEventListener('click', () => {
      const pct = LEVEL_PCT[b.dataset.snowLevel];
      if (pct !== undefined) setSnowDensity(pct);
    }));
    $$('[data-sky]').forEach(b => b.addEventListener('click', () => triggerSky(b.dataset.sky)));
  }
  if (navBtn && navMenu) {
    navBtn.addEventListener('click', () => {
      const open = navMenu.hidden;
      closeMenus();
      if (open) {
        navMenu.hidden = false; navBtn.setAttribute('aria-expanded', 'true');
        const r = navBtn.getBoundingClientRect();
        navMenu.style.left = Math.max(10, Math.min(Math.round(r.left), Math.max(10, innerWidth - 350))) + 'px';
      }
    });
    navMenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => closeMenus()));
  }
  $$('[data-close]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.close;
    closeMenus(k === 'surface' ? surfBtn : k === 'snow' ? snowBtn : navBtn);
  }));
  document.addEventListener('click', e => {
    const t = e.target;
    if (surfMenu && !surfMenu.hidden && !surfMenu.contains(t) && (!surfBtn || !surfBtn.contains(t))) closeMenus();
    if (snowMenu && !snowMenu.hidden && !snowMenu.contains(t) && (!snowBtn || !snowBtn.contains(t))) closeMenus();
    if (navMenu && !navMenu.hidden && !navMenu.contains(t) && (!navBtn || !navBtn.contains(t))) closeMenus();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (surfMenu && !surfMenu.hidden) closeMenus(surfBtn);
    else if (snowMenu && !snowMenu.hidden) closeMenus(snowBtn);
    else if (navMenu && !navMenu.hidden) closeMenus(navBtn);
  });

  /* 3. Desktop-only honeycomb rail (strictly hidden & empty <= 899px per Dec 8 ruling) */
  function fit() {
    if (snow && canvas) {
      snow.size(innerWidth, innerHeight, window.devicePixelRatio || 1);
      if (snowActive()) snow.draw(); else snow.wipe();
    }
    if (!comb) return;
    if (innerWidth < 900 || !window.SnowfieldHex) {
      comb.innerHTML = '';
      stops = null;
      return;
    }
    const secs = $$('main section[data-name]');
    const col = $('#main');
    if (!secs.length || !col) return;
    const rect = col.getBoundingClientRect();
    if (innerWidth - rect.right < 54) { comb.innerHTML = ''; stops = null; return; }
    try {
      stops = SnowfieldHex.build(comb, {
        items: secs.map((s, idx) => ({ id: s.id || ('sec-' + idx), name: s.dataset.name, el: s })),
        pane,
        theme: dark() ? 'dark' : 'light',
        onJump: item => { if (item && item.el) item.el.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' }); }
      });
    } catch {}
  }

  function tick(now) {
    raf = 0;
    if (last) cost = cost * .9 + Math.min(200, now - last) * .1;
    last = 0;
    if (now - clock < gap) { raf = requestAnimationFrame(tick); return; }
    const dt = Math.min(.07, Math.max(0, (now - clock) / 1000));
    clock = now;
    snow.step(dt); snow.draw(); last = now;
    gap = cost > 30 ? 55 : cost < 20 ? 28 : gap;
    if (live()) raf = requestAnimationFrame(tick);
  }
  const live = () => snow && snowActive() && !document.hidden;
  function run() {
    if (raf && !live()) { cancelAnimationFrame(raf); raf = 0; }
    if (!raf && live()) { clock = performance.now(); last = 0; raf = requestAnimationFrame(tick); }
  }
  document.addEventListener('visibilitychange', () => { wb.dataset.tabHidden = document.hidden ? '1' : '0'; run(); });
  reduce.addEventListener('change', () => { if (reduce.matches) { closeMenus(); clearLightPass(); } syncSurfaceUI(); syncSnowUI(); if (typeof syncVideo === 'function') syncVideo(); fit(); run(); });

  const loadScript = src => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s);
  });
  function bootSnowfield() {
    if (window.SnowfieldSnow && window.SnowfieldHex) { mountSnow(); return; }
    Promise.all([loadScript('../js/hexfield.min.js'), loadScript('../js/snowfall.min.js')]).then(mountSnow).catch(() => {});
  }
  function mountSnow() {
    if (!canvas || !window.SnowfieldSnow) return;
    snow = SnowfieldSnow(canvas, { color: dark() ? '220,235,247' : '82,114,140', densityPct: density > 0 ? density : lastDensity, seed: 7 });
    fit(); syncSnowUI(); run();
    if (window.__SF_R1301) { snow.set({ r1301: window.__SF_R1301 }); }
    else { fetch('../js/r1301.json').then(r => r.ok ? r.json() : null).then(g => { if (g && snow) snow.set({ r1301: g }); }).catch(() => {}); }
  }

  let rz = 0;
  addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      fit();
      if (surfMenu && !surfMenu.hidden) positionMenu(surfMenu, surfBtn);
      if (snowMenu && !snowMenu.hidden) positionMenu(snowMenu, snowBtn);
    }, 120);
  });

  /* 4. Horizon video play/pause + prefers-reduced-motion respect */
  const hVid = $('#horizon-vid');
  const hBtn = $('#horizon-vid-ctl');
  function syncVideo() {
    if (!hVid) return;
    if (reduce.matches) { try { hVid.pause(); } catch {} }
    if (hBtn) hBtn.textContent = hVid.paused ? 'Play Motion' : 'Pause Motion';
  }
  if (hVid && hBtn) {
    hBtn.addEventListener('click', () => {
      if (hVid.paused) { hVid.play().catch(() => {}); } else { hVid.pause(); }
      syncVideo();
    });
    hVid.addEventListener('play', syncVideo);
    hVid.addEventListener('pause', syncVideo);
    syncVideo();
  }

  /* 5. Interactive High-Velocity Closer Calculator (realistic monthly compounding retention, exact cent math) */
  const TIERS = {
    starter: { label: 'Starter', setup: 297, monthly: 99 },
    core: { label: 'Core', setup: 1000, monthly: 249 },
    full: { label: 'Full', setup: 2000, monthly: 399 }
  };
  let tierKey = 'core';
  let shopsPerMonth = 20;
  let retentionPct = 88;

  const fmtMoney = cents => {
    const abs = Math.abs(cents);
    return (cents < 0 ? '-$' : '$') + Math.floor(abs / 100).toLocaleString('en-US') + '.' + String(abs % 100).padStart(2, '0');
  };
  const fmtClean = cents => cents % 100 === 0 ? '$' + Math.floor(cents / 100).toLocaleString('en-US') : fmtMoney(cents);

  function roundHalfUp(val) {
    return Math.floor(val + 0.5 + 1e-11);
  }
  function cohortCurve(shops, retPct) {
    const r = retPct / 100;
    const active = [];
    let cur = 0;
    for (let m = 1; m <= 12; m++) {
      cur = cur * r + shops;
      active.push(cur);
    }
    return active;
  }

  function renderCalc() {
    const t = TIERS[tierKey] || TIERS.core;
    const setupCut = t.setup * 30;
    const monthlyCut = t.monthly * 20;
    const curve = cohortCurve(shopsPerMonth, retentionPct);
    const allRows = [];
    for (let m = 1; m <= 12; m++) {
      const sC = shopsPerMonth * setupCut;
      const rC = roundHalfUp(curve[m - 1] * monthlyCut);
      allRows.push({ m, active: curve[m - 1], setup: sC, resid: rC, total: sC + rC });
    }
    const rows = [allRows[0], allRows[2], allRows[5], allRows[11]];
    const m1 = rows[0], m6 = rows[2], m12 = rows[3];
    const cumSetups = shopsPerMonth * 12;
    const cumClientMos = curve.reduce((a, b) => a + b, 0);
    const cum12Total = allRows.reduce((a, row) => a + row.total, 0);
    const wkRate = shopsPerMonth / 4;
    const wkLabel = Number.isInteger(wkRate) ? `${wkRate}/wk` : `${wkRate.toFixed(1)}/wk`;
    const churnPct = 100 - retentionPct;
    const set = (sel, txt) => { const el = $(sel); if (el) el.textContent = txt; };
    set('[data-out="calc-shops"]', `${shopsPerMonth}/mo (${wkLabel})`);
    set('[data-out="calc-m1"]', fmtMoney(m1.total));
    set('[data-out="calc-m1-sub"]', `${fmtClean(m1.setup)} setup + ${fmtMoney(m1.resid)} monthly`);
    set('[data-out="calc-m6"]', fmtMoney(m6.total));
    set('[data-out="calc-m6-sub"]', `${fmtClean(m6.setup)} setup + ${fmtMoney(m6.resid)} monthly`);
    set('[data-out="calc-m12"]', fmtMoney(m12.total));
    set('[data-out="calc-m12-sub"]', `${fmtMoney(m12.resid)}/mo monthly share (about ${Math.round(m12.active)} shops paying)`);
    set('[data-out="calc-cum12"]', fmtMoney(cum12Total));
    set('[data-out="calc-cum12-sub"]', `${cumSetups} setup payments + about ${Math.round(cumClientMos).toLocaleString('en-US')} monthly payments from painters`);
    set(
      '[data-out="calc-formula"]',
      `Month 12 (${t.label}, ${shopsPerMonth} new shops a month, ${retentionPct}% still paying each month, so ${churnPct} in 100 leave): ${shopsPerMonth} × ${fmtClean(setupCut)} setup share = ${fmtMoney(m12.setup)}, plus about ${m12.active.toFixed(1)} paying shops × ${fmtClean(monthlyCut)} monthly share = ${fmtMoney(m12.resid)}, which is ${fmtMoney(m12.total)} that month. First 12 months total: ${fmtMoney(cum12Total)}.`
    );
    const maxTotal = Math.max(m12.total, 1);
    rows.forEach(row => {
      const sEl = $(`[data-bar-setup="${row.m}"]`), rEl = $(`[data-bar-resid="${row.m}"]`), vEl = $(`[data-bar-val="${row.m}"]`);
      if (sEl) sEl.style.width = ((row.setup / maxTotal) * 100).toFixed(2) + '%';
      if (rEl) rEl.style.width = ((row.resid / maxTotal) * 100).toFixed(2) + '%';
      if (vEl) vEl.textContent = fmtMoney(row.total);
    });
    $$('[data-pace-shops]').forEach(btn => {
      const n = Number(btn.dataset.paceShops);
      btn.setAttribute('aria-pressed', String(n === shopsPerMonth));
      const pCurve = cohortCurve(n, retentionPct);
      const pM12 = n * setupCut + roundHalfUp(pCurve[11] * monthlyCut);
      let pCum12 = 0;
      for (let m = 0; m < 12; m++) pCum12 += n * setupCut + roundHalfUp(pCurve[m] * monthlyCut);
      const numEl = btn.querySelector('.pace-num'), subEl = btn.querySelector('.pace-sub');
      if (numEl) numEl.textContent = fmtMoney(pM12) + '/mo';
      if (subEl) subEl.textContent = `Month 12 pay · ${fmtMoney(pCum12)} over 12 months`;
    });
    $$('[data-calc-tier]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.calcTier === tierKey)));
    $$('[data-calc-ret]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.calcRet) === retentionPct)));
    const minus = $('[data-calc-step="-1"]'), plus = $('[data-calc-step="1"]');
    if (minus) minus.disabled = shopsPerMonth <= 1;
    if (plus) plus.disabled = shopsPerMonth >= 30;
  }

  $$('[data-calc-tier]').forEach(b => b.addEventListener('click', () => { tierKey = b.dataset.calcTier; renderCalc(); }));
  $$('[data-calc-ret]').forEach(b => b.addEventListener('click', () => { retentionPct = Number(b.dataset.calcRet) || 88; renderCalc(); }));
  $$('[data-pace-shops]').forEach(b => b.addEventListener('click', () => { shopsPerMonth = Number(b.dataset.paceShops) || 20; renderCalc(); }));
  $$('[data-calc-step]').forEach(b => b.addEventListener('click', () => {
    shopsPerMonth = Math.max(1, Math.min(30, shopsPerMonth + (Number(b.dataset.calcStep) || 0)));
    renderCalc();
  }));

  /* 6. Closer Prospect CRM (working sample, 3 fictional accounts). Every highlighted control is a real button with a visible state change. */
  const crmRoot = $('[data-crm-demo]');
  if (crmRoot) {
    const PROSPECTS = {
      summit: {
        name: 'Summit Ridge Painting',
        city: 'Carmel, north of Indianapolis (fictional sample)',
        owner: 'Dave Morales (owner)',
        phone: '(317) 555-0194',
        rating: '4.8 ★ · 34 reviews',
        crew: '2 exterior crews · 1 sprayer rig',
        services: 'Exteriors, Interiors, Cabinets, Deck Staining',
        site: 'summitridge-demo.example (2019 template, slow on a phone)',
        gaps: ['No instant Estimate Writer', 'Midday calls go to voicemail', 'Weak suburb service pages', 'No follow-up on unsigned bids'],
        fit: 'Core Multi-Service ($1,000 + $249/mo)',
        payback: 'One extra $8,000 exterior job leaves about $4,160 after paint and crew pay. The Core package costs $3,988 in year one.'
      },
      ripple: {
        name: 'Broad Ripple Fine Finishes',
        city: 'Indianapolis, Broad Ripple (fictional sample)',
        owner: 'Sarah Chen (co-owner)',
        phone: '(317) 555-0148',
        rating: '4.9 ★ · 61 reviews',
        crew: '3 interior and cabinet crews · spray shop',
        services: 'Cabinet Refinishing, High-End Interiors, Trim and Millwork',
        site: 'broadripplefinishes-demo.example (strong photos, no quote tool)',
        gaps: ['No cabinet quote form', 'Quotes followed up by hand', 'No neighborhood ads'],
        fit: 'Full package, all 6 services ($2,000 + $399/mo)',
        payback: 'The Full package costs $6,788 in year one ($2,000 + 12 × $399), not counting ad spend. Whether it pays back depends on what the extra jobs leave after job costs.'
      },
      whiteriver: {
        name: 'White River Commercial Coatings',
        city: 'Fishers and Noblesville (fictional sample)',
        owner: 'Marcus Holt (estimator and general manager)',
        phone: '(317) 555-0172',
        rating: '4.6 ★ · 19 reviews',
        crew: '4 crews · 2 scissor lifts · airless rigs',
        services: 'Commercial, Homeowner Association Exteriors, Warehouse Epoxy, Repaints',
        site: 'whiterivercoatings-demo.example (mobile form is broken, no review requests)',
        gaps: ['Mobile contact form is broken', 'After-hours homeowner association calls missed', 'Few reviews for their volume', 'Spreadsheets only, no CRM'],
        fit: 'Core with the customer tracker, or the Full package, which includes all six services',
        payback: 'A $15,000 commercial job is revenue, not profit. First-year fees are $3,988 for Core or $6,788 for Full. Compare what the job leaves after costs with those fees.'
      }
    };
    const STAGES = ['New Lead', 'Contacted', 'Demo Sent', 'Discussing the quote', 'Closed'];
    const CRM_KEY = 'sf-crm-demo-r4';
    let activeId = 'summit';
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(CRM_KEY) || '{}'); } catch {}
    const saveState = () => { try { localStorage.setItem(CRM_KEY, JSON.stringify(saved)); } catch {} };
    const acct = id => (saved[id] = Object.assign({ stage: 'New Lead', note: '', gaps: [], sent: [], log: [] }, saved[id]));
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const nowStamp = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const addLog = (a, text) => { a.log.push(nowStamp() + ' · ' + text); if (a.log.length > 40) a.log.shift(); };

    function renderCrm() {
      const p = PROSPECTS[activeId] || PROSPECTS.summit;
      const a = acct(activeId);
      const set = (sel, txt) => { const el = $(sel, crmRoot); if (el) el.textContent = txt; };
      ['name', 'city', 'owner', 'phone', 'rating', 'crew', 'services', 'site', 'fit', 'payback'].forEach(k => set('[data-crm="' + k + '"]', p[k]));
      const gapsEl = $('[data-crm="gaps"]', crmRoot);
      if (gapsEl) gapsEl.innerHTML = p.gaps.map((g, i) => `<button type="button" class="crm-gap" data-crm-gap="${i}" aria-pressed="${a.gaps.includes(i)}">${esc(g)}</button>`).join('');
      set('[data-crm="gapcount"]', `${a.gaps.length} of ${p.gaps.length} raised on the call.`);
      $$('[data-crm-pick]', crmRoot).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.crmPick === activeId)));
      $$('[data-crm-stage]', crmRoot).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.crmStage === a.stage)));
      $$('[data-crm-send]', crmRoot).forEach(b => b.setAttribute('aria-pressed', String(a.sent.includes(b.dataset.crmSend))));
      const noteEl = $('[data-crm="note"]', crmRoot);
      if (noteEl && noteEl.value !== a.note) noteEl.value = a.note;
      const logEl = $('[data-crm="log"]', crmRoot);
      if (logEl) logEl.innerHTML = a.log.length ? a.log.map(t => `<li>${esc(t)}</li>`).join('') : '<li class="crm-log-empty">Nothing logged yet. Tap a stage, a gap, or a demo above.</li>';
    }

    $$('[data-crm-pick]', crmRoot).forEach(b => b.addEventListener('click', () => { activeId = b.dataset.crmPick; renderCrm(); }));
    $$('[data-crm-stage]', crmRoot).forEach(b => b.addEventListener('click', () => {
      const a = acct(activeId);
      if (a.stage !== b.dataset.crmStage) { a.stage = b.dataset.crmStage; addLog(a, 'Stage moved to ' + a.stage); }
      saveState(); renderCrm();
    }));
    $$('[data-crm-send]', crmRoot).forEach(b => b.addEventListener('click', () => {
      const a = acct(activeId), k = b.dataset.crmSend, i = a.sent.indexOf(k);
      if (i >= 0) { a.sent.splice(i, 1); addLog(a, 'Unmarked demo: ' + k); }
      else {
        a.sent.push(k); addLog(a, 'Demo texted: ' + k);
        if (a.stage === 'New Lead' || a.stage === 'Contacted') { a.stage = 'Demo Sent'; addLog(a, 'Stage moved to Demo Sent'); }
      }
      saveState(); renderCrm();
    }));
    crmRoot.addEventListener('click', e => {
      const g = e.target.closest('[data-crm-gap]');
      if (!g || !crmRoot.contains(g)) return;
      const a = acct(activeId), i = Number(g.dataset.crmGap), j = a.gaps.indexOf(i), p = PROSPECTS[activeId];
      if (j >= 0) { a.gaps.splice(j, 1); addLog(a, 'Unmarked gap: ' + p.gaps[i]); }
      else { a.gaps.push(i); addLog(a, 'Raised on the call: ' + p.gaps[i]); }
      saveState(); renderCrm();
    });
    const resetBtn = $('[data-crm-reset]', crmRoot);
    if (resetBtn) resetBtn.addEventListener('click', () => { saved = {}; saveState(); renderCrm(); });
    const noteEl = $('[data-crm="note"]', crmRoot);
    if (noteEl) noteEl.addEventListener('input', () => { acct(activeId).note = noteEl.value; saveState(); });
    renderCrm();
  }

  syncSurfaceUI();
  syncSnowUI();
  if ($('[data-calc]')) renderCalc();
  const after = () => {
    const idle = window.requestIdleCallback || (f => setTimeout(f, 40));
    idle(bootSnowfield, { timeout: 120 });
    initLightBeats();
  };
  if (document.readyState === 'complete') after(); else addEventListener('load', after);

  window.SnowfieldSky = {
    setSurface,
    setSnowDensity,
    trigger: triggerSky,
    get state() { return { theme: R.dataset.theme, gradOn: false, snowOn: snowActive(), density, skyMode, snow: snow ? snow.state : null }; }
  };
})();
