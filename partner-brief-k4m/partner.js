/* Snowfield Sales Partner Brief runtime - row1770
   Canonical Snowfield snowfall.min.js + r1301.json + Snow popover + Light-Pass +
   desktop-only honeycomb (never rendered <= 899px) + high-velocity closer calculator + Copy opener + video toggle. */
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
    crystal: 'Prism R1301 crystal crossing the sky.',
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
  reduce.addEventListener('change', () => { if (reduce.matches) { closeMenus(); clearLightPass(); } syncSurfaceUI(); syncSnowUI(); syncVideo(); fit(); run(); });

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

  /* 5. Interactive High-Velocity Closer Calculator (exact integer-cent half-up math) */
  const TIERS = {
    starter: { label: 'Starter', setup: 297, monthly: 99 },
    core: { label: 'Core Multi-Service', setup: 1000, monthly: 249 },
    full: { label: 'Full 6-Service Stack', setup: 2000, monthly: 399 }
  };
  let tierKey = 'core';
  let shopsPerMonth = 20;
  let retentionPct = 100;

  const fmtMoney = cents => {
    const abs = Math.abs(cents);
    return (cents < 0 ? '-$' : '$') + Math.floor(abs / 100).toLocaleString('en-US') + '.' + String(abs % 100).padStart(2, '0');
  };
  const fmtClean = cents => cents % 100 === 0 ? '$' + Math.floor(cents / 100).toLocaleString('en-US') : fmtMoney(cents);
  const scaleRet = (rawCents, retPct) => Math.floor((rawCents * retPct * 2 + 100) / 200);

  function renderCalc() {
    const t = TIERS[tierKey] || TIERS.core;
    const setupCut = t.setup * 40;
    const monthlyCut = t.monthly * 20;
    const rows = [1, 3, 6, 12].map(m => {
      const sC = shopsPerMonth * setupCut;
      const rC = scaleRet(shopsPerMonth * m * monthlyCut, retentionPct);
      return { m, setup: sC, resid: rC, total: sC + rC };
    });
    const m1 = rows[0], m6 = rows[2], m12 = rows[3];
    const cumSetups = shopsPerMonth * 12;
    const cumClientMos = shopsPerMonth * 78;
    const cum12Total = cumSetups * setupCut + scaleRet(cumClientMos * monthlyCut, retentionPct);
    const wkRate = shopsPerMonth / 4;
    const wkLabel = Number.isInteger(wkRate) ? `${wkRate}/wk` : `${wkRate.toFixed(1)}/wk`;
    const set = (sel, txt) => { const el = $(sel); if (el) el.textContent = txt; };
    set('[data-out="calc-shops"]', `${shopsPerMonth}/mo (${wkLabel})`);
    set('[data-out="calc-m1"]', fmtMoney(m1.total));
    set('[data-out="calc-m1-sub"]', `${fmtClean(m1.setup)} setup + ${fmtMoney(m1.resid)} residual`);
    set('[data-out="calc-m6"]', fmtMoney(m6.total));
    set('[data-out="calc-m6-sub"]', `${fmtClean(m6.setup)} setup + ${fmtMoney(m6.resid)} residual`);
    set('[data-out="calc-m12"]', fmtMoney(m12.total));
    set('[data-out="calc-m12-sub"]', `${fmtMoney(m12.resid)}/mo residual alone`);
    set('[data-out="calc-cum12"]', fmtMoney(cum12Total));
    set('[data-out="calc-cum12-sub"]', `${cumSetups} setups + ${cumClientMos} client-mos (${retentionPct}% active)`);
    const retTxt = retentionPct === 100 ? '100% active-paying share' : `${retentionPct}% active-paying share`;
    set(
      '[data-out="calc-formula"]',
      `Month 12 (${t.label}, ${shopsPerMonth}/mo, ${retTxt}): (${shopsPerMonth} × ${fmtClean(setupCut)} setup = ${fmtMoney(m12.setup)}) + (${shopsPerMonth * 12} cumulative accounts × ${retentionPct}% active-paying share × ${fmtClean(monthlyCut)}/mo = ${fmtMoney(m12.resid)}) = ${fmtMoney(m12.total)}/mo. 12-mo gross = ${fmtMoney(cum12Total)}.`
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
      const pM12 = n * setupCut + scaleRet(n * 12 * monthlyCut, retentionPct);
      const pCum12 = n * 12 * setupCut + scaleRet(n * 78 * monthlyCut, retentionPct);
      const numEl = btn.querySelector('.pace-num'), subEl = btn.querySelector('.pace-sub');
      if (numEl) numEl.textContent = fmtMoney(pM12) + '/mo';
      if (subEl) subEl.textContent = `Mo 12 run rate · ${fmtMoney(pCum12)} 12-mo`;
    });
    $$('[data-calc-tier]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.calcTier === tierKey)));
    $$('[data-calc-ret]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.calcRet) === retentionPct)));
    const minus = $('[data-calc-step="-1"]'), plus = $('[data-calc-step="1"]');
    if (minus) minus.disabled = shopsPerMonth <= 1;
    if (plus) plus.disabled = shopsPerMonth >= 30;
  }

  $$('[data-calc-tier]').forEach(b => b.addEventListener('click', () => { tierKey = b.dataset.calcTier; renderCalc(); }));
  $$('[data-calc-ret]').forEach(b => b.addEventListener('click', () => { retentionPct = Number(b.dataset.calcRet) || 100; renderCalc(); }));
  $$('[data-pace-shops]').forEach(b => b.addEventListener('click', () => { shopsPerMonth = Number(b.dataset.paceShops) || 20; renderCalc(); }));
  $$('[data-calc-step]').forEach(b => b.addEventListener('click', () => {
    shopsPerMonth = Math.max(1, Math.min(30, shopsPerMonth + (Number(b.dataset.calcStep) || 0)));
    renderCalc();
  }));

  /* 6. Copy 19-word fit-finding opener (confirm ONLY after clipboard Promise resolves) */
  const copyBtn = $('[data-copy-opener]');
  const openerEl = $('#opener-text');
  if (copyBtn && openerEl) {
    copyBtn.addEventListener('click', () => {
      const txt = openerEl.textContent.trim();
      const showFail = () => {
        copyBtn.textContent = 'Copy unavailable: select the opener text.';
        setTimeout(() => { copyBtn.textContent = 'Copy Opener'; }, 2800);
      };
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(txt).then(() => {
          copyBtn.textContent = 'Copied';
          setTimeout(() => { copyBtn.textContent = 'Copy Opener'; }, 1800);
        }).catch(showFail);
      } else {
        showFail();
      }
    });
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
