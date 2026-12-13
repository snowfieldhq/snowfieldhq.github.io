/* Snowfield public site runtime: reader-style surface & snow controls, static canonical grounds,
   cached rAF-coalesced scroll engine, GPU-only reveal engine, scroll-triggered Light-Pass,
   collapsible/scrubbable honeycomb, and lazy snowfall + crystal-chamber explainer. */
(function () {
  const R = document.documentElement, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  R.classList.add('js');
  const wb = $('#wb') || R, pane = $('.pane') || document.body;
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
  const NAMES = { dark: 'Obsidian', paper: 'Paper', light: 'Light' };
  const STATIC_BG = { dark: '#0D0B12', paper: '#F5F2EB', light: '#FAF9FC' };
  const LEVEL_PCT = { off: 0, quiet: 25, flurry: 50, heavy: 75, blizzard: 100 };
  const pctToLevel = p => p <= 0 ? 'off' : p < 38 ? 'quiet' : p < 63 ? 'flurry' : p < 88 ? 'heavy' : 'blizzard';
  const pctName = p => p <= 0 ? 'Off' : p < 38 ? 'Quiet' : p < 63 ? 'Flurry' : p < 88 ? 'Heavy' : 'Blizzard';
  const LEVEL_DESC = {
    off: 'Snow and motion are off.',
    quiet: 'Quiet: a little light snow.',
    flurry: 'Flurry: soft snow that stays behind the words.',
    heavy: 'Heavy: fuller snow with a gentle drift.',
    blizzard: 'Blizzard: lots of snow, still kept behind the words.'
  };
  const SKY_DESC = {
    calm: 'Back to calm.',
    gust: 'A gust of wind blows across.',
    storm: 'A short snow squall with a flash of light.',
    lightning: 'A quick flash of lightning.',
    crystal: 'A snow crystal drifts across the page.',
    angel: 'A snow angel drifts across the page.'
  };

  const surfBtn = $('#surface'), snowBtn = $('#snow'), meta = document.querySelector('meta[name=theme-color]');
  const surfMenu = $('#surface-menu'), snowMenu = $('#snow-menu');
  const dark = () => R.dataset.theme === 'dark';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  let gradOn = false;
  const savedDens = Number(store('sf-snow-density'));
  let density = Number.isFinite(savedDens) && store('sf-snow-density') !== null ? Math.max(0, Math.min(100, Math.round(savedDens))) : (store('sf-snow') === 'off' ? 0 : 25);
  let lastDensity = density > 0 ? density : 25;
  let on = store('sf-snow') !== 'off' && density > 0;
  let skyMode = 'calm';
  let wide = false;
  let snow = null, stops = null, raf = 0, clock = 0, last = 0, gap = 28, cost = 0;
  const snowActive = () => on && density > 0 && !reduce.matches;

  /* Cached scroll geometry: zero getBoundingClientRect / scrollHeight reads inside hot scroll ticks. */
  const cache = { dirty: true, sh: 0, ih: 0, rawMax: 0, max: 1, wxPts: [], secPts: [] };
  const toneMemo = { key: '', bg: '', mood: '' };
  function invalidateCache() { cache.dirty = true; }
  function ensureCache() {
    const se = document.scrollingElement || R;
    const sh = se.scrollHeight, ih = innerHeight;
    if (!cache.dirty && cache.sh === sh && cache.ih === ih) return cache;
    const sy = scrollY, rawMax = Math.max(0, sh - ih), max = Math.max(1, rawMax), probe = ih * .34;
    const wxPts = $$('[data-story-weather]').map(el => ({ triggerY: el.getBoundingClientRect().top + sy - probe, mood: el.dataset.storyWeather || 'calm' }));
    const secPts = $$('main section[data-name]').map(el => ({ top: el.getBoundingClientRect().top + sy, name: el.dataset.name }));
    Object.assign(cache, { dirty: false, sh, ih, rawMax, max, wxPts, secPts });
    return cache;
  }

  /* Fixed canonical grounds (Obsidian #0D0B12, Paper #F5F2EB, Light #FAF9FC) - zero scroll shade shifts, even under reduced motion. */
  function syncTone(force) {
    const sc = ensureCache();
    const th = STATIC_BG[R.dataset.theme] ? R.dataset.theme : 'light';
    const bgCss = STATIC_BG[th] || '#FAF9FC';
    const key = th + '|s|' + bgCss;
    if (force || toneMemo.key !== key) {
      toneMemo.key = key;
      if (force || toneMemo.bg !== bgCss) {
        toneMemo.bg = bgCss;
        R.style.backgroundColor = bgCss;
        document.body.style.backgroundColor = bgCss;
        if (wb && wb !== R) wb.style.backgroundColor = bgCss;
        if (pane && pane !== document.body) pane.style.backgroundColor = bgCss;
        if (meta) meta.content = bgCss;
      }
      if (pane.dataset.tone !== 'static') pane.dataset.tone = 'static';
    }
    pane.dataset.gradU = '0.000';
    if (snow && sc.wxPts.length && typeof snow.setMood === 'function' && skyMode === 'calm') {
      const sy = scrollY;
      let mood = sc.wxPts[0].mood;
      for (let i = 0; i < sc.wxPts.length; i++) if (sc.wxPts[i].triggerY <= sy) mood = sc.wxPts[i].mood;
      if (toneMemo.mood !== mood) { toneMemo.mood = mood; snow.setMood(mood); }
    }
  }

  /* Popover management (strictly closed on load; Escape/outside click closes cleanly). */
  function positionMenu(menu, anchor) {
    if (!menu || !anchor) return;
    const ar = anchor.getBoundingClientRect();
    const rightGap = Math.max(10, Math.round(innerWidth - ar.right));
    menu.style.right = Math.min(rightGap, Math.max(10, innerWidth - 326)) + 'px';
  }
  function closeMenus(refocusBtn) {
    if (surfMenu && !surfMenu.hidden) { surfMenu.classList.remove('is-open'); surfMenu.hidden = true; surfBtn.setAttribute('aria-expanded', 'false'); }
    if (snowMenu && !snowMenu.hidden) { snowMenu.classList.remove('is-open'); snowMenu.hidden = true; snowBtn.setAttribute('aria-expanded', 'false'); }
    if (refocusBtn) { try { refocusBtn.focus({ preventScroll: true }); } catch {} }
  }
  function toggleMenu(kind) {
    const isSurf = kind === 'surface';
    const menu = isSurf ? surfMenu : snowMenu, btn = isSurf ? surfBtn : snowBtn;
    const otherMenu = isSurf ? snowMenu : surfMenu, otherBtn = isSurf ? snowBtn : surfBtn;
    if (!menu || !btn || btn.disabled) return;
    const open = menu.hidden;
    if (otherMenu && !otherMenu.hidden) { otherMenu.classList.remove('is-open'); otherMenu.hidden = true; otherBtn.setAttribute('aria-expanded', 'false'); }
    if (open) {
      menu.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      positionMenu(menu, btn); syncSurfaceUI(); syncSnowUI();
      requestAnimationFrame(() => menu.classList.add('is-open'));
    } else {
      menu.classList.remove('is-open');
      menu.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    }
  }

  function syncSurfaceUI() {
    const th = NAMES[R.dataset.theme] ? R.dataset.theme : 'light';
    const n = NAMES[th];
    surfBtn.querySelector('.lbl').textContent = n;
    surfBtn.setAttribute('aria-label', 'Page color: ' + n);
    $$('[data-theme-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themePick === th)));
  }

  function syncSnowUI(customMsg) {
    const active = snowActive();
    const pct = active ? density : 0;
    const lvl = active ? pctToLevel(pct) : 'off';
    wb.dataset.snow = active ? 'on' : 'off';
    snowBtn.setAttribute('aria-pressed', String(active));
    snowBtn.disabled = reduce.matches;
    snowBtn.title = reduce.matches ? 'Snow is paused because your device is set to reduce motion' : (active ? `Snow & motion (${pct}%)` : 'Snow & motion (Off)');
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
    if (sd) sd.textContent = customMsg || (reduce.matches ? 'Your device is set to reduce motion, so snow and motion stay off.' : (LEVEL_DESC[lvl] || LEVEL_DESC.quiet));
  }

  function setSurface(next) {
    if (!NAMES[next]) return;
    R.dataset.theme = next;
    store('sf-surface', next);
    toneMemo.key = ''; toneMemo.bg = '';
    syncSurfaceUI();
    syncTone(true);
    fit();
  }

  function setGradientMode() {
    gradOn = false;
    syncTone(true);
    return false;
  }

  function setSnowDensity(val) {
    const p = Math.max(0, Math.min(100, Math.round(Number(val) || 0)));
    density = p;
    if (p <= 0) {
      on = false;
      skyMode = 'calm';
      store('sf-snow', 'off');
      store('sf-snow-density', '0');
      clearLightPass();
      if (snow) { snow.clearFlash(); snow.wipe(); }
    } else {
      on = true;
      lastDensity = p;
      store('sf-snow', 'on');
      store('sf-snow-density', String(p));
      if (snow) { snow.setDensity(p); snow.draw(); }
    }
    syncSnowUI();
    run();
  }

  function triggerSky(kind) {
    if (reduce.matches) return false;
    if (!snowActive()) setSnowDensity(lastDensity > 0 ? lastDensity : 25);
    if (!snow) return false;
    skyMode = kind;
    if (kind === 'calm') { clearLightPass(); if (typeof snow.calm === 'function') snow.calm(); }
    else if (typeof snow[kind] === 'function') snow[kind]();
    if (kind === 'lightning') {
      const target = $$('[data-living-beat="light-pass"]').find(el => { const r = el.getBoundingClientRect(); return r.bottom > 60 && r.top < innerHeight - 40; }) || $('.hero h1');
      if (target) lightPassElement(target, 920);
    }
    snow.draw();
    syncSnowUI(SKY_DESC[kind]);
    run();
    return true;
  }

  surfBtn.addEventListener('click', () => toggleMenu('surface'));
  snowBtn.addEventListener('click', () => toggleMenu('snow'));
  $$('[data-close]').forEach(b => b.addEventListener('click', () => closeMenus(b.dataset.close === 'surface' ? surfBtn : snowBtn)));
  $$('[data-theme-pick]').forEach(b => b.addEventListener('click', () => setSurface(b.dataset.themePick)));
  $$('[data-grad-pick]').forEach(b => b.addEventListener('click', () => setGradientMode(b.dataset.gradPick === 'on')));
  const slider = $('[data-snow-slider]');
  if (slider) slider.addEventListener('input', e => setSnowDensity(e.target.value));
  $$('[data-snow-level]').forEach(b => b.addEventListener('click', () => {
    const pct = LEVEL_PCT[b.dataset.snowLevel];
    if (pct !== undefined) setSnowDensity(pct);
  }));
  $$('[data-sky]').forEach(b => b.addEventListener('click', () => triggerSky(b.dataset.sky)));
  document.addEventListener('click', e => {
    const t = e.target;
    if (surfMenu && !surfMenu.hidden && !surfMenu.contains(t) && !surfBtn.contains(t)) { surfMenu.hidden = true; surfBtn.setAttribute('aria-expanded', 'false'); }
    if (snowMenu && !snowMenu.hidden && !snowMenu.contains(t) && !snowBtn.contains(t)) { snowMenu.hidden = true; snowBtn.setAttribute('aria-expanded', 'false'); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (surfMenu && !surfMenu.hidden) closeMenus(surfBtn);
    else if (snowMenu && !snowMenu.hidden) closeMenus(snowBtn);
  });

  
  /* Multi-page nav drawer / All Pages dropdown (closed by default on load) */
  const navMenu = $('#nav-menu');
  const navBtns = [$('#services-drop'), $('#nav-toggle')].filter(Boolean);
  function closeNav(refocus) {
    if (!navMenu || navMenu.hidden) return;
    navMenu.classList.remove('is-open');
    navMenu.hidden = true;
    navBtns.forEach(b => b.setAttribute('aria-expanded', 'false'));
    if (refocus) { try { refocus.focus({ preventScroll: true }); } catch {} }
  }
  navBtns.forEach(btn => btn.addEventListener('click', () => {
    if (!navMenu) return;
    const open = navMenu.hidden;
    closeMenus();
    if (open) {
      navMenu.hidden = false;
      navBtns.forEach(b => b.setAttribute('aria-expanded', 'true'));
      const r = btn.getBoundingClientRect();
      navMenu.style.left = Math.max(10, Math.min(Math.round(r.left), Math.max(10, innerWidth - 350))) + 'px';
      requestAnimationFrame(() => navMenu.classList.add('is-open'));
    } else {
      closeNav();
    }
  }));
  const navCloseBtn = $('[data-close="nav"]');
  if (navCloseBtn) navCloseBtn.addEventListener('click', () => closeNav(navBtns.find(b => b.offsetParent !== null)));
  document.addEventListener('click', e => {
    if (navMenu && !navMenu.hidden && !navMenu.contains(e.target) && !navBtns.some(b => b.contains(e.target))) closeNav();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && navMenu && !navMenu.hidden) closeNav(navBtns.find(b => b.offsetParent !== null)); });


  /* Shared demo state connecting the lead brief, the Estimate Writer and the Painting CRM */
  const DEMO_STATE_KEY = 'sf_painting_demo_state_v2';
  const CRM_RECORDS = { delgado: {}, henderson: {}, 'dental-office': {}, whitfield: {} };
  let crmActiveKey = 'delgado';
  const crmRefreshers = new Set();
  function loadDemoState() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(DEMO_STATE_KEY) || 'null');
      if (raw && raw.records) {
        Object.keys(CRM_RECORDS).forEach(k => { if (raw.records[k]) Object.assign(CRM_RECORDS[k], raw.records[k]); });
        if (raw.activeKey && CRM_RECORDS[raw.activeKey]) crmActiveKey = raw.activeKey;
      }
    } catch {}
  }
  function saveDemoState() {
    try { sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify({ records: CRM_RECORDS, activeKey: crmActiveKey })); } catch {}
  }
  function syncAllCrmWidgets(focusKey) {
    if (focusKey && CRM_RECORDS[focusKey]) crmActiveKey = focusKey;
    saveDemoState();
    crmRefreshers.forEach(fn => { try { fn(crmActiveKey); } catch {} });
  }
  function applyEstimateToRecord(k, price, hrs) {
    const r = CRM_RECORDS[k];
    if (!r) return;
    r.est = price + ' · written by the Estimate Writer · ' + hrs + ' crew hours';
    if (k === 'henderson') {
      r.tabSub = 'Estimate ready · ' + price;
      r.badge = 'Estimate ready · ' + price + (r.slot ? ' · Walkthrough ' + r.slot : '');
    }
  }
  loadDemoState();


  /* Estimate Writer: written walkthrough notes -> worked estimate (3 recorded runs, Option A Show it on load) */
  const EW_JOBS = {"ext": {"notes": "4812 N Wrenfield, the Hendersons. 2-story cedar siding, about 2,850 sq ft. Heavy peeling on the south and west sides, the rest is solid. 2 south window sills feel soft, need to check them. 18 wood windows, frames and sills only, the sashes were done last year. Soffits, fascia, front porch columns &amp; trim, and gutters, about 310 ft. They want Alabaster on the body, Duration satin, 2 coats. Shutters and brick porch steps stay as they are. Flat yard, easy ladder access all the way around. They want it done in May.", "steps": [["Hours, crew and gear match", "<span class=\"ew-rows\"><span class=\"ew-row\"><i>Wash, mask and set up<\/i><b>8 hrs<\/b><\/span><span class=\"ew-row\"><i>Scrape, sand and spot-prime<small>conservative full-house allowance across 2,850 sq ft (heaviest peeling south and west) at 130 sq ft/hr<\/small><\/i><b>22 hrs<\/b><\/span><span class=\"ew-row\"><i>Caulk and fill<\/i><b>6 hrs<\/b><\/span><span class=\"ew-row\"><i>Siding, 2 coats, sprayed and back-brushed<small>2,850 &times; 2 &divide; 220 sq ft an hour<\/small><\/i><b>26 hrs<\/b><\/span><span class=\"ew-row\"><i>Soffits, fascia, porch columns &amp; gutters<small>310 ft &divide; 31 ft an hour<\/small><\/i><b>10 hrs<\/b><\/span><span class=\"ew-row\"><i>18 window frames and sound sills<small>avg. 45 min across included frames &amp; sound sills (2 soft sills priced as option)<\/small><\/i><b>14 hrs<\/b><\/span><span class=\"ew-row\"><i>Cleanup and final walk<\/i><b>4 hrs<\/b><\/span><span class=\"ew-row ew-sum\"><i>Total painter-hours &middot; 3 painters, about 4 days<\/i><b>90 hrs<\/b><\/span><\/span><span class=\"ew-gear\"><b>Gear needed:<\/b> 24 ft and 32 ft extension ladders, Graco 495 airless sprayer, moisture meter (no lift needed)<\/span>"], ["Paint", "<span class=\"ew-line\">Body: 2,850 &times; 2 &divide; 300 sq ft a gallon on dry cedar = 19 gal. Trim, soffits, porch columns, gutters and window frames: 4 gal. Oil primer for bare wood: 3 gal.<\/span><span class=\"ew-rows\"><span class=\"ew-row\"><i>23 gal finish<\/i><b>$1,564<\/b><\/span><span class=\"ew-row\"><i>3 gal oil primer<\/i><b>$144<\/b><\/span><span class=\"ew-row\"><i>caulk, tape, plastic, blades<\/i><b>$138<\/b><\/span><span class=\"ew-row ew-sum\"><i>Paint and supplies<\/i><b>$1,846<\/b><\/span><\/span>"], ["Cost and price, by your rules", "<span class=\"ew-rows\"><span class=\"ew-row\"><i>Labor, 90 hrs &times; $42<\/i><b>$3,780<\/b><\/span><span class=\"ew-row\"><i>Paint and supplies<\/i><b>$1,846<\/b><\/span><span class=\"ew-row\"><i>Direct cost<\/i><b>$5,626<\/b><\/span><span class=\"ew-row\"><i>You keep before overhead<\/i><b>$6,074<\/b><\/span><span class=\"ew-row ew-sum\"><i>Price at your 52% target margin, to the nearest&nbsp;$50<\/i><b>$11,700<\/b><\/span><\/span>"]], "result": "<div class=\"ew-result\"><div class=\"ew-est-head\"><span class=\"ew-cust-badge\">Customer copy &middot; no rates or margin shown<\/span><b>David &amp; Sarah Henderson<\/b><small>4812 N Wrenfield St, Indianapolis<\/small><\/div><ul class=\"est-spec-list\"><li>Wash, scrape, and sand peeling areas, then spot-prime exposed bare wood with oil-based primer (south and west sides are the heaviest)<\/li><li>2 coats Sherwin-Williams Duration Exterior Satin, SW 7008 Alabaster, on 2,850 sq ft of cedar siding<\/li><li>Soffits, fascia, front porch columns &amp; trim, gutters, and 18 window frames and sound sills (2 soft south sills inspected separately)<\/li><\/ul><p class=\"ew-opt\"><b>Not included:<\/b> Shutters, window sashes, and unpainted porch steps/masonry<\/p><p class=\"ew-opt\"><b>Option:<\/b> Replace soft window sills: $185 each<\/p><div class=\"ew-total\"><span>Customer Price<\/span><b>$11,700<\/b><\/div><\/div><div class=\"ew-own-wrap\"><p class=\"ew-own-lbl\">Owner-only margin check (hidden from customer)<\/p><div class=\"ew-own\" aria-label=\"Owner-only job numbers\"><span><b>90<\/b> total painter-hours<\/span><span><b>$5,626<\/b> direct cost<\/span><span><b>$6,074<\/b> kept (51.9%)<\/span><\/div><p class=\"ew-own-lbl\" style=\"margin-top:6px\">Before you send it<\/p><div class=\"ew-flags\"><span>The 2 soft south sills are not in the price. Added as an option at $185 each if probing says replace.<\/span><span>Your notes don&rsquo;t list the year the house was built. If it&rsquo;s before 1978, lead-safe prep adds hours. Ask the Hendersons before this goes out.<\/span><span>Shutters, sashes, and unpainted porch steps are out. The quote says so in writing, so nobody expects them on the last day.<\/span><\/div><\/div>", "crm": "henderson", "who": "David & Sarah Henderson", "price": "$11,700", "hrs": 90}, "com": {"notes": "Keystone Dental, 8820 Pellridge Crossing, Suite 210. Walked it with Greg Ortiz, the building manager. About 8,400 sq ft of wall: hallways, lobby, 9 exam rooms, offices. 9 ft ceilings, no lift needed. Walls only, 2 coats of scuff-resistant eggshell. Repose Gray in hallways and offices, Extra White in the exam rooms, navy accent wall in the lobby. 22 metal door frames in direct-to-metal semi-gloss. Has to happen Friday 6 PM to Sunday 4 PM. Patients are back Monday at 7 AM and there can&rsquo;t be any paint smell. Dental chairs and wall gear stay put, we mask around them. The building wants our insurance certificate before they hand over keys.", "steps": [["Hours, crew and gear match", "<span class=\"ew-rows\"><span class=\"ew-row\"><i>Protect floors, mask chairs and wall gear<\/i><b>12 hrs<\/b><\/span><span class=\"ew-row\"><i>Patch and spot-prime<\/i><b>10 hrs<\/b><\/span><span class=\"ew-row\"><i>Walls, 2 coats<small>8,400 &times; 2 &divide; 175 sq ft an hour, your furnished-office rate<\/small><\/i><b>96 hrs<\/b><\/span><span class=\"ew-row\"><i>22 metal door frames<small>22 &times; 30 min<\/small><\/i><b>11 hrs<\/b><\/span><span class=\"ew-row\"><i>Reset rooms and clean<\/i><b>9 hrs<\/b><\/span><span class=\"ew-row ew-sum\"><i>Total painter-hours &middot; 6 painters, 23 hours each: Friday 5, Saturday 11, Sunday 7<\/i><b>138 hrs<\/b><\/span><\/span><span class=\"ew-gear\"><b>Gear needed:<\/b> 6-painter weekend crew, step ladders, floor runners, plastic containment (9 ft ceilings, no lift)<\/span>"], ["Paint", "<span class=\"ew-line\">Walls: 8,400 &times; 2 &divide; 400 sq ft a gallon = 42 gal Scuff Tuff eggshell. Door frames: 2 gal direct-to-metal semi-gloss.<\/span><span class=\"ew-rows\"><span class=\"ew-row\"><i>42 gal wall finish<\/i><b>$1,932<\/b><\/span><span class=\"ew-row\"><i>2 gal direct-to-metal semi-gloss<\/i><b>$116<\/b><\/span><span class=\"ew-row\"><i>floor protection, plastic, tape<\/i><b>$160<\/b><\/span><span class=\"ew-row ew-sum\"><i>Paint and supplies<\/i><b>$2,208<\/b><\/span><\/span>"], ["Cost and price, by your rules", "<span class=\"ew-rows\"><span class=\"ew-row\"><i>Labor, 138 hrs &times; $48 at your night and weekend rate<\/i><b>$6,624<\/b><\/span><span class=\"ew-row\"><i>Paint and supplies<\/i><b>$2,208<\/b><\/span><span class=\"ew-row\"><i>Direct cost<\/i><b>$8,832<\/b><\/span><span class=\"ew-row\"><i>You keep before overhead<\/i><b>$9,568<\/b><\/span><span class=\"ew-row ew-sum\"><i>Price at your 52% target margin, to the nearest&nbsp;$50<\/i><b>$18,400<\/b><\/span><\/span>"]], "result": "<div class=\"ew-result\"><div class=\"ew-est-head\"><span class=\"ew-cust-badge\">Customer copy &middot; no rates or margin shown<\/span><b>Keystone Dental Group<\/b><small>8820 Pellridge Crossing, Suite 210, Indianapolis<\/small><\/div><ul class=\"est-spec-list\"><li>Protect floors and mask around dental chairs and wall gear in 9 exam rooms<\/li><li>2 coats Sherwin-Williams Scuff Tuff eggshell on 8,400 sq ft of wall: SW 7015 Repose Gray, SW 7006 Extra White, navy lobby accent<\/li><li>22 metal door frames in Pro Industrial direct-to-metal semi-gloss<\/li><li>Work runs Friday 6 PM to Sunday 4 PM. Office is reset and odor-free for Monday 7 AM<\/li><\/ul><p class=\"ew-opt\"><b>Not included:<\/b> Ceilings, doors, and cabinets<\/p><div class=\"ew-total\"><span>Customer Price<\/span><b>$18,400<\/b><\/div><\/div><div class=\"ew-own-wrap\"><p class=\"ew-own-lbl\">Owner-only margin check (hidden from customer)<\/p><div class=\"ew-own\" aria-label=\"Owner-only job numbers\"><span><b>138<\/b> total painter-hours<\/span><span><b>$8,832<\/b> direct cost<\/span><span><b>$9,568<\/b> kept (52.0%)<\/span><\/div><p class=\"ew-own-lbl\" style=\"margin-top:6px\">Before you send it<\/p><div class=\"ew-flags\"><span>138 hours will not fit in a weekend with 4 painters (4 &times; 23 = 92). This job takes 6 painters.<\/span><span>Final coat has to be on by Sunday noon, with rooms reset and clean by 2 PM, so the office airs out before Monday 7 AM. Ask the building to leave the fans running all weekend.<\/span><span>Send the insurance certificate to Greg Ortiz with the quote. No certificate, no keys.<\/span><\/div><\/div>", "crm": "dental-office", "who": "Keystone Dental Group", "price": "$18,400", "hrs": 138}, "int": {"notes": "The Whitfields, 318 W Hollin St, Zionsville. We painted their exterior in June 2025. Main floor: living room, dining room, hallway and the 2-story entryway, about 1,600 sq ft of wall. Walls only, a warm white, matte, 2 coats. Baseboards about 210 ft and 6 door frames in semi-gloss white. A few nail pops in the dining room. Entryway is 18 ft high, need the plank and the tall ladder. They want it done in January, family is visiting on the 24th.", "steps": [["Hours, crew and gear match", "<span class=\"ew-rows\"><span class=\"ew-row\"><i>Move furniture, mask and cover floors<\/i><b>5 hrs<\/b><\/span><span class=\"ew-row\"><i>Patch nail pops and sand<\/i><b>4 hrs<\/b><\/span><span class=\"ew-row\"><i>Walls, 2 coats<small>1,600 &times; 2 &divide; 160 sq ft an hour<\/small><\/i><b>20 hrs<\/b><\/span><span class=\"ew-row\"><i>High entryway work, plank and tall ladder<\/i><b>6 hrs<\/b><\/span><span class=\"ew-row\"><i>210 ft of baseboard and 6 door frames<\/i><b>8 hrs<\/b><\/span><span class=\"ew-row\"><i>Cleanup and walkthrough<\/i><b>3 hrs<\/b><\/span><span class=\"ew-row ew-sum\"><i>Total painter-hours &middot; 2 painters, 3 days<\/i><b>46 hrs<\/b><\/span><\/span><span class=\"ew-gear\"><b>Gear needed:<\/b> 18 ft entryway plank, tall extension ladder, canvas drop cloths, fine-finish trim setup<\/span>"], ["Paint", "<span class=\"ew-line\">Walls: 1,600 &times; 2 &divide; 400 sq ft a gallon = 8 gal matte. Trim: 1 gal semi-gloss.<\/span><span class=\"ew-rows\"><span class=\"ew-row\"><i>8 gal wall finish<\/i><b>$416<\/b><\/span><span class=\"ew-row\"><i>1 gal semi-gloss<\/i><b>$62<\/b><\/span><span class=\"ew-row\"><i>patch, tape, plastic<\/i><b>$86<\/b><\/span><span class=\"ew-row ew-sum\"><i>Paint and supplies<\/i><b>$564<\/b><\/span><\/span>"], ["Cost and price, by your rules", "<span class=\"ew-rows\"><span class=\"ew-row\"><i>Labor, 46 hrs &times; $42<\/i><b>$1,932<\/b><\/span><span class=\"ew-row\"><i>Paint and supplies<\/i><b>$564<\/b><\/span><span class=\"ew-row\"><i>Direct cost<\/i><b>$2,496<\/b><\/span><span class=\"ew-row\"><i>You keep before overhead<\/i><b>$2,704<\/b><\/span><span class=\"ew-row ew-sum\"><i>Price at your 52% target margin, to the nearest&nbsp;$50<\/i><b>$5,200<\/b><\/span><\/span>"]], "result": "<div class=\"ew-result\"><div class=\"ew-est-head\"><span class=\"ew-cust-badge\">Customer copy &middot; no rates or margin shown<\/span><b>Laura &amp; Ben Whitfield<\/b><small>318 W Hollin St, Zionsville<\/small><\/div><ul class=\"est-spec-list\"><li>Move and cover furniture, mask floors, patch nail pops in the dining room<\/li><li>2 coats matte warm white on 1,600 sq ft of wall: living room, dining room, hallway, and the 18 ft entryway<\/li><li>210 ft of baseboard and 6 door frames in semi-gloss white<\/li><\/ul><p class=\"ew-opt\"><b>Not included:<\/b> Ceilings<\/p><div class=\"ew-total\"><span>Customer Price<\/span><b>$5,200<\/b><\/div><\/div><div class=\"ew-own-wrap\"><p class=\"ew-own-lbl\">Owner-only margin check (hidden from customer)<\/p><div class=\"ew-own\" aria-label=\"Owner-only job numbers\"><span><b>46<\/b> total painter-hours<\/span><span><b>$2,496<\/b> direct cost<\/span><span><b>$2,704<\/b> kept (52.0%)<\/span><\/div><p class=\"ew-own-lbl\" style=\"margin-top:6px\">Before you send it<\/p><div class=\"ew-flags\"><span>Starting by Tuesday, January 19 finishes before family arrives on the 24th.<\/span><span>Your notes say walls only. The quote lists ceilings as not included.<\/span><span>Past customer from June 2025. Their exterior colors and crew lead are already on file.<\/span><\/div><\/div>", "crm": "whitfield", "who": "Laura & Ben Whitfield", "price": "$5,200", "hrs": 46}};
  function bindEstWriters(root) {
    (root || document).querySelectorAll('[data-est-writer]').forEach(box => {
      if (box.dataset.ewBound === '1') return;
      box.dataset.ewBound = '1';
      const q = s => box.querySelector(s);
      const notesEl = q('[data-out="ew-notes"]'), stepsEl = q('[data-out="ew-steps"]'), resEl = q('[data-out="ew-result"]');
      const runBtn = q('[data-ew-run]'), stat = q('[data-out="ew-status"]'), saveBtn = q('[data-ew-save]'), saveStat = q('[data-out="ew-save-status"]');
      const progBar = q('.ew-progress-bar');
      let key = 'ext', timers = [], initDone = false;
      const clear = () => { timers.forEach(clearTimeout); timers = []; };
      const setProg = u => { if (progBar) progBar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, u)).toFixed(3) + ')'; };
      function load(k, animateSwap) {
        clear();
        key = EW_JOBS[k] ? k : 'ext';
        const j = EW_JOBS[key];
        box.querySelectorAll('[data-ew-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.ewPick === key)));
        notesEl.innerHTML = j.notes;
        if (animateSwap && snowActive()) {
          notesEl.classList.remove('is-swap');
          void notesEl.offsetWidth;
          notesEl.classList.add('is-swap');
        }
        stepsEl.innerHTML = j.steps.map(s => '<li class="on"><b>' + s[0] + '</b> ' + s[1] + '</li>').join('');
        resEl.innerHTML = j.result;
        if (saveStat) saveStat.textContent = '';
        if (saveBtn) saveBtn.hidden = !(j.crm && CRM_RECORDS[j.crm]);
      }
      function run() {
        clear();
        const items = [...stepsEl.children];
        if (reduce.matches || !snowActive()) {
          box.dataset.state = 'done';
          items.forEach(li => { li.classList.add('on'); li.classList.remove('is-cur'); });
          setProg(1);
          if (stat) stat.textContent = '';
          return;
        }
        box.dataset.state = 'run';
        items.forEach(li => { li.classList.remove('on'); li.classList.remove('is-cur'); });
        setProg(0.12);
        if (stat) stat.textContent = 'Reading the notes…';
        items.forEach((li, i) => timers.push(setTimeout(() => {
          items.forEach(x => x.classList.remove('is-cur'));
          li.classList.add('on', 'is-cur');
          setProg(0.24 + ((i + 1) / items.length) * 0.68);
          if (stat) stat.textContent = i < items.length - 1 ? 'Checking crews, gear and rates…' : 'Checking what is missing…';
        }, 250 + i * 420)));
        timers.push(setTimeout(() => {
          items.forEach(x => x.classList.remove('is-cur'));
          setProg(1);
          box.dataset.state = 'done';
          if (stat) stat.textContent = '';
          if (runBtn) runBtn.textContent = 'Run it again';
          const tot = resEl.querySelector('.ew-total b');
          if (tot && snowActive()) {
            tot.classList.remove('is-tick');
            void tot.offsetWidth;
            tot.classList.add('is-tick');
          }
        }, 250 + items.length * 420 + 220));
      }
      box.querySelectorAll('[data-ew-pick]').forEach(b => b.addEventListener('click', () => { load(b.dataset.ewPick, initDone); run(); }));
      if (runBtn) runBtn.addEventListener('click', () => {
        run();
        const w = q('.ew-work');
        if (w && innerWidth <= 760) w.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
      });
      if (saveBtn) saveBtn.addEventListener('click', () => {
        const j = EW_JOBS[key], rec = CRM_RECORDS[j.crm];
        if (!rec) return;
        applyEstimateToRecord(j.crm, j.price, j.hrs);
        syncAllCrmWidgets(j.crm);
        if (saveStat) saveStat.textContent = j.price + ' estimate saved under ' + j.who + ' in the Contractor CRM' + (document.querySelector('[data-crm-demo]') ? ' below.' : '.');
      });
      load('ext', false);
      box.dataset.state = 'done';
      initDone = true;
    });
  }


  /* 4812 N Wrenfield St lead brief: photo notes + walkthrough time that updates the Henderson CRM record */
  function bindLeadDemos(root) {
    (root || document).querySelectorAll('[data-lead-demo]').forEach(box => {
      if (box.dataset.leadBound === '1') return;
      box.dataset.leadBound = '1';
      const noteEl = box.querySelector('[data-out="photo-note"]');
      const slotEl = box.querySelector('[data-out="slot-status"]');
      const walkEl = box.querySelector('[data-out="lead-walkthrough"]');
      const where = () => document.querySelector('[data-crm-demo]') ? ' below.' : '.';
      box.querySelectorAll('[data-lead-photo]').forEach(btn => {
        btn.addEventListener('click', () => {
          box.querySelectorAll('[data-lead-photo]').forEach(o => o.setAttribute('aria-pressed', String(o === btn)));
          if (noteEl) noteEl.innerHTML = '<span><strong>Prep Note:</strong> ' + btn.dataset.note + '</span>';
        });
      });
      box.querySelectorAll('[data-lead-slot]').forEach(btn => {
        btn.addEventListener('click', () => {
          box.querySelectorAll('[data-lead-slot]').forEach(o => o.setAttribute('aria-pressed', String(o === btn)));
          const s = btn.dataset.leadSlot, h = CRM_RECORDS.henderson;
          if (s === 'CRM') {
            h.logged = true;
            if (!h.badge) h.badge = 'New lead · Logged with 3 photos';
            syncAllCrmWidgets('henderson');
            if (slotEl) slotEl.textContent = '4812 N Wrenfield St and its 3 photos are saved under David & Sarah Henderson in the Contractor CRM' + where();
          } else {
            h.slot = s;
            h.walk = 'Confirmed ' + s;
            h.tabSub = 'Walkthrough ' + s.split(' ')[0] + ' · $10,000 to $11,700';
            h.badge = 'Walkthrough ' + s;
            if (walkEl) walkEl.textContent = 'Confirmed ' + s + ' · Saved to the Henderson record';
            syncAllCrmWidgets('henderson');
            if (slotEl) slotEl.textContent = 'David & Sarah Henderson now show Walkthrough ' + s + ' in the Contractor CRM' + where();
          }
        });
      });
    });
  }

  /* Painting CRM: 4 rich records, each with Overview, Photos, Paints, Money and Activity */
  function bindCrmDemos(root) {
    (root || document).querySelectorAll('[data-crm-demo]').forEach(box => {
      if (box.dataset.crmBound === '1') return;
      box.dataset.crmBound = '1';
      let view = 'summary';
      const render = key => {
        const k = CRM_RECORDS[key] ? key : 'delgado';
        box.querySelectorAll('[data-crm-pick]').forEach(b => {
          const pk = b.dataset.crmPick, st = CRM_RECORDS[pk] || {};
          b.setAttribute('aria-pressed', String(pk === k));
          const sub = b.querySelector('[data-crm-sub]');
          if (sub && st.tabSub) sub.textContent = st.tabSub.replace(/\bto (?=\$)/g, 'to\u00a0');
        });
        box.querySelectorAll('[data-crm-tile]').forEach(t => t.setAttribute('aria-pressed', String(t.dataset.crmTile === k)));
        box.querySelectorAll('[data-rec]').forEach(rec => {
          const on = rec.dataset.rec === k, st = CRM_RECORDS[rec.dataset.rec] || {};
          rec.toggleAttribute('data-off', !on);
          const badge = rec.querySelector('[data-crm-badge]');
          if (badge && st.badge) badge.textContent = st.badge;
          const est = rec.querySelector('[data-out="crm-' + rec.dataset.rec + '-est"]');
          if (est && st.est) est.textContent = st.est;
          const walk = rec.querySelector('[data-out="crm-h-walk"]');
          if (walk && st.walk) walk.textContent = st.walk;
          if (!on) return;
          rec.querySelectorAll('[data-crm-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.crmView === view)));
          rec.querySelectorAll('[data-crm-panel]').forEach(p => p.toggleAttribute('data-off', p.dataset.crmPanel !== view));
        });
      };
      crmRefreshers.add(render);
      box.querySelectorAll('[data-crm-pick]').forEach(b => b.addEventListener('click', () => {
        crmActiveKey = b.dataset.crmPick;
        saveDemoState();
        render(crmActiveKey);
      }));
      box.querySelectorAll('[data-crm-view]').forEach(b => b.addEventListener('click', () => { view = b.dataset.crmView; render(crmActiveKey); }));
      box.querySelectorAll('[data-crm-tile]').forEach(b => b.addEventListener('click', () => {
        crmActiveKey = b.dataset.crmTile;
        saveDemoState();
        render(crmActiveKey);
      }));
      box.querySelectorAll('.crm-task-btn').forEach(b => b.addEventListener('click', () => {
        const done = b.getAttribute('aria-pressed') !== 'true';
        b.setAttribute('aria-pressed', String(done));
        b.parentElement.classList.toggle('is-done', done);
        b.parentElement.classList.toggle('is-open', !done);
      }));
      render(crmActiveKey);
    });
  }

  /* Example exchange: each message fades in as it scrolls into view */
  function bindExchange(root) {
    (root || document).querySelectorAll('[data-xc]').forEach(fig => {
      if (fig.dataset.xcBound === '1') return;
      fig.dataset.xcBound = '1';
      const items = [...fig.querySelectorAll('.xc-b, .xc-brief')];
      if (reduce.matches || !('IntersectionObserver' in window)) return;
      fig.dataset.anim = '1';
      const io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) { e.target.classList.add('on'); io.unobserve(e.target); }
      }), { threshold: .4 });
      items.forEach(el => io.observe(el));
    });
  }

  /* Leak math: the painter's own numbers */
  function bindLeak(root) {
    (root || document).querySelectorAll('[data-leak]').forEach(box => {
      if (box.dataset.leakBound === '1') return;
      box.dataset.leakBound = '1';
      const num = n => { const v = parseFloat(String((box.querySelector('[data-leak-in="' + n + '"]') || {}).value || '').replace(/[^0-9.]/g, '')); return isFinite(v) ? v : 0; };
      const money = n => '$' + Math.round(n).toLocaleString('en-US');
      const calc = () => {
        const job = num('job'), keep = Math.min(100, num('keep')), lost = num('lost');
        const per = job * keep / 100, year = per * lost * 12;
        const set = (o, t) => { const el = box.querySelector('[data-out="' + o + '"]'); if (el) el.textContent = t; };
        set('leak-per', money(per));
        set('leak-year', money(year));
        set('leak-jobs', String(Math.round(lost * 12)));
      };
      box.querySelectorAll('[data-leak-in]').forEach(i => i.addEventListener('input', calc));
      box.querySelectorAll('[data-leak-step]').forEach(b => b.addEventListener('click', () => {
        const i = box.querySelector('[data-leak-in="lost"]');
        i.value = String(Math.max(1, Math.min(20, (parseInt(i.value, 10) || 1) + Number(b.dataset.leakStep))));
        calc();
      }));
      calc();
    });
  }


  /* Client account: sign in, see the setup, pay. Supabase Auth with row-level security; Stripe-hosted payment pages.
     Only publishable values live here. Account text from the database is written with textContent, never as HTML. */
  const SF_ACCT = {"url": "https://iwjlrxljabezxkzvpmcx.supabase.co", "key": "sb_publishable_YIueUT9XkzIwNeiq44_qsA_eOIHpNdw"};
  const ACCT_STORE = 'sf_client_session_v1';
  function bindAccount(root) {
    (root || document).querySelectorAll('[data-acct-login]').forEach(card => {
      if (card.dataset.acctBound === '1') return;
      card.dataset.acctBound = '1';
      const page = card.closest('main') || document;
      const q = s => page.querySelector(s);
      const statusEl = q('[data-out="acct-status"]'), billStat = q('[data-out="acct-bill-status"]');
      const dash = q('[data-acct-dash]'), grid = q('.acct-grid'), recover = q('[data-acct-recover]'), fields = q('[data-acct-fields]');
      const sampleHtml = dash ? dash.innerHTML : '';
      const sampleH2 = (q('[data-out="acct-h2"]') || {}).textContent || '';
      const say = (t, ok) => { if (statusEl) { statusEl.textContent = t; statusEl.dataset.ok = ok ? '1' : '0'; } };
      const set = (o, t) => { const el = q('[data-out="' + o + '"]'); if (el) el.textContent = t; };
      const money = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 });
      const day = iso => { try { return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch { return ''; } };
      const live = Boolean(SF_ACCT.url && SF_ACCT.key);
      let session = null, busy = false;
      const store = {
        get() { try { return JSON.parse(sessionStorage.getItem(ACCT_STORE) || 'null'); } catch { return null; } },
        set(v) { try { if (v) sessionStorage.setItem(ACCT_STORE, JSON.stringify(v)); else sessionStorage.removeItem(ACCT_STORE); } catch {} }
      };
      async function api(path, o) {
        o = o || {};
        const h = { apikey: SF_ACCT.key, 'Content-Type': 'application/json' };
        if (session && !o.noAuth) h.Authorization = 'Bearer ' + session.access_token;
        const res = await fetch(SF_ACCT.url + path, { method: o.method || 'GET', headers: h, body: o.body ? JSON.stringify(o.body) : undefined });
        let data = null;
        try { data = await res.json(); } catch {}
        return { ok: res.ok, status: res.status, data };
      }
      function keep(tok) {
        session = { access_token: tok.access_token, refresh_token: tok.refresh_token, expires_at: Date.now() + (Number(tok.expires_in) || 3600) * 1000,
          email: (tok.user && tok.user.email) || (session && session.email) || '' };
        store.set(session);
      }
      function drop() { session = null; store.set(null); }
      async function fresh() {
        if (!session) return false;
        if (Date.now() < session.expires_at - 60000) return true;
        const r = await api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token }, noAuth: true });
        if (!r.ok || !r.data || !r.data.access_token) { drop(); return false; }
        keep(r.data);
        return true;
      }
      function bindBilling() {
        page.querySelectorAll('[data-acct-pay], [data-acct-card], [data-acct-portal]').forEach(b => {
          if (b.dataset.billBound === '1') return;
          b.dataset.billBound = '1';
          b.addEventListener('click', e => {
            e.preventDefault();
            if (document.body.classList.contains('pv-note-mode')) return;
            const action = b.hasAttribute('data-acct-pay') ? 'invoice' : b.hasAttribute('data-acct-card') ? 'setup' : 'portal';
            if (!session) {
              if (billStat) billStat.textContent = 'In a real account this opens Stripe’s secure page. Your card or bank number goes straight to Stripe.';
              return;
            }
            openBilling(action);
          });
        });
        const out = q('[data-acct-signout]');
        if (out && out.dataset.outBound !== '1') {
          out.dataset.outBound = '1';
          out.addEventListener('click', async () => {
            try { if (await fresh()) await api('/auth/v1/logout', { method: 'POST' }); } catch {}
            drop();
            signedOut('You are signed out.', true);
          });
        }
      }
      async function openBilling(action) {
        if (busy) return;
        busy = true;
        if (billStat) billStat.textContent = 'Opening Stripe’s secure page…';
        try {
          if (!(await fresh())) { signedOut('Your session ended. Sign in again.'); return; }
          const r = await api('/functions/v1/billing', { method: 'POST', body: { action } });
          if (r.ok && r.data && /^https:\/\/[a-z0-9.-]+\.stripe\.com\//.test(r.data.url || '')) { location.assign(r.data.url); return; }
          if (billStat) billStat.textContent = r.data && r.data.error === 'no_open_invoice' ? 'There is no open invoice on your account right now.' : 'Billing is not available right now. Try again in a minute, or email us.';
        } catch {
          if (billStat) billStat.textContent = 'Billing is not available right now. Try again in a minute, or email us.';
        } finally { busy = false; }
      }
      function signedOut(msg, ok) {
        if (dash) dash.innerHTML = sampleHtml;
        set('acct-h2', sampleH2);
        if (grid) grid.hidden = false;
        if (recover) recover.hidden = true;
        if (fields) fields.hidden = false;
        bindBilling();
        say(msg || '', ok);
      }
      function showDash(row) {
        if (grid) grid.hidden = true;
        set('acct-h2', 'Your account');
        set('acct-kicker', 'Signed in');
        set('acct-biz', row.business_name || '');
        set('acct-owner', [row.owner_name, session && session.email ? 'Signed in as ' + session.email : ''].filter(Boolean).join(' · '));
        const out = q('[data-acct-signout]');
        if (out) out.hidden = false;
        const ul = q('[data-out="acct-setup"]');
        if (ul) {
          ul.textContent = '';
          (Array.isArray(row.setup) ? row.setup : []).forEach(it => {
            const li = document.createElement('li');
            li.className = 'acct-item';
            li.dataset.st = /^(live|you|review|build|wait)$/.test(it.st) ? it.st : 'build';
            const top = document.createElement('div');
            top.className = 'acct-item-top';
            const b = document.createElement('b');
            b.textContent = it.name || '';
            const pill = document.createElement('span');
            pill.className = 'acct-pill';
            pill.textContent = it.label || '';
            top.append(b, pill);
            const p = document.createElement('p');
            p.textContent = it.body || '';
            li.append(top, p);
            ul.append(li);
          });
        }
        const paid = row.setup_invoice_status === 'paid';
        set('acct-setup-amt', row.setup_amount_cents != null ? money(row.setup_amount_cents) : 'Matches your written quote');
        set('acct-setup-note', paid ? 'Paid' + (row.setup_paid_at ? ' ' + day(row.setup_paid_at) : '') + '. Thank you.' : row.setup_invoice_status === 'open' ? 'Due when you approve the setup' : 'No invoice yet');
        const payBtn = q('[data-acct-pay]');
        if (payBtn) payBtn.hidden = row.setup_invoice_status !== 'open';
        set('acct-month-amt', row.monthly_amount_cents != null ? money(row.monthly_amount_cents) + ' a month' : 'Month to month');
        set('acct-month-note', (row.monthly_status === 'active' ? 'Active. Cancel any time.' : 'Starts after go-live. Cancel any time.') + (row.payment_method ? ' On file: ' + row.payment_method + '.' : ''));
        const cardBtn = q('[data-acct-card]');
        if (cardBtn) cardBtn.textContent = row.payment_method ? 'Change Card or Bank Account' : 'Add a Card or Bank Account';
        const portal = q('[data-acct-portal]');
        if (portal) portal.hidden = false;
        bindBilling();
      }
      async function load(scroll) {
        try {
          if (!(await fresh())) { signedOut(''); return; }
          const r = await api('/rest/v1/painter_accounts?select=business_name,owner_name,setup,setup_amount_cents,setup_invoice_status,setup_paid_at,monthly_amount_cents,monthly_status,payment_method&limit=1');
          if (r.status === 401) { drop(); signedOut('Your session ended. Sign in again.'); return; }
          if (!r.ok || !Array.isArray(r.data) || !r.data.length) { say('You are signed in, but your account is not set up yet. Email us and we will fix it.'); return; }
          say('', true);
          showDash(r.data[0]);
          if (scroll && dash) dash.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
        } catch { say('Could not reach your account. Check your connection and try again.'); }
      }

      bindBilling();
      const sample = q('[data-acct-sample]');
      if (sample) sample.addEventListener('click', e => {
        if (document.body.classList.contains('pv-note-mode')) return;
        e.preventDefault();
        const t = q('#acct-sample');
        if (t) t.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth', block: 'start' });
      });
      const emailEl = q('#acct-email'), passEl = q('#acct-pass');
      const showBtn = q('[data-acct-show]');
      if (showBtn && passEl) showBtn.addEventListener('click', () => {
        const on = passEl.type === 'password';
        passEl.type = on ? 'text' : 'password';
        showBtn.textContent = on ? 'Hide' : 'Show';
        showBtn.setAttribute('aria-pressed', String(on));
      });
      async function signIn() {
        const email = ((emailEl || {}).value || '').trim(), pass = (passEl || {}).value || '';
        if (!email || !pass) { say('Enter your email and password.'); return; }
        if (!live) { say('Sign-in is not connected yet.'); return; }
        if (busy) return;
        busy = true;
        say('Signing in…', true);
        try {
          const r = await api('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password: pass }, noAuth: true });
          if (!r.ok || !r.data || !r.data.access_token) {
            say(r.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'That email and password do not match an account.');
            return;
          }
          if (passEl) passEl.value = '';
          keep(r.data);
          busy = false;
          await load(true);
        } catch { say('Could not reach your account. Check your connection and try again.'); }
        finally { busy = false; }
      }
      const signinBtn = q('[data-acct-signin]');
      if (signinBtn) signinBtn.addEventListener('click', signIn);
      if (passEl) passEl.addEventListener('keydown', e => { if (e.key === 'Enter') signIn(); });
      const forgot = q('[data-acct-forgot]');
      if (forgot) forgot.addEventListener('click', async () => {
        const email = ((emailEl || {}).value || '').trim();
        if (!email) { say('Type your email above, then tap “Forgot your password?” again.'); return; }
        if (!live) { say('Password reset is not connected yet.'); return; }
        if (busy) return;
        busy = true;
        try {
          const back = encodeURIComponent(location.origin + location.pathname);
          await api('/auth/v1/recover?redirect_to=' + back, { method: 'POST', body: { email }, noAuth: true });
        } catch {}
        busy = false;
        say('If that email has an account, a reset link is on its way. It works for 1 hour.', true);
      });
      const newPass = q('#acct-newpass'), saveBtn = q('[data-acct-savepass]');
      if (saveBtn) saveBtn.addEventListener('click', async () => {
        const pw = (newPass || {}).value || '';
        if (pw.length < 12) { say('Use at least 12 characters.'); return; }
        if (busy || !session) return;
        busy = true;
        try {
          const r = await api('/auth/v1/user', { method: 'PUT', body: { password: pw } });
          if (!r.ok) { say('That password was not accepted. Try a longer one.'); return; }
          try { await api('/auth/v1/logout?scope=others', { method: 'POST' }); } catch {}
          if (newPass) newPass.value = '';
          if (recover) recover.hidden = true;
          if (fields) fields.hidden = false;
          busy = false;
          say('Password changed.', true);
          await load(true);
        } catch { say('Could not reach your account. Check your connection and try again.'); }
        finally { busy = false; }
      });

      /* Arriving from a reset email, from Stripe, or with a session already open in this tab */
      if (!live) return;
      const hash = new URLSearchParams((location.hash || '').replace(/^#/, ''));
      const qs = new URLSearchParams(location.search || '');
      const clean = () => { try { history.replaceState(null, '', location.pathname); } catch {} };
      if (hash.get('error') || hash.get('error_code')) {
        clean();
        say('That reset link has expired or was already used. Tap “Forgot your password?” to get a new one.');
      } else if (hash.get('access_token') && hash.get('type') === 'recovery') {
        keep({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token'), expires_in: hash.get('expires_in') });
        clean();
        if (fields) fields.hidden = true;
        if (recover) { recover.hidden = false; if (newPass) newPass.focus(); }
        say('Choose a new password.', true);
        api('/auth/v1/user').then(r => {
          if (r.ok && r.data && r.data.email) { session.email = r.data.email; store.set(session); say('Choose a new password for ' + r.data.email + '.', true); }
        }).catch(() => {});
      } else if (hash.get('access_token')) {
        clean();
      } else {
        session = store.get();
        if (session) {
          load(false).then(() => {
            if (qs.get('billing') === 'saved' && billStat) billStat.textContent = 'Your payment method is saved. It can take a few seconds to show here.';
            if (qs.get('billing') === 'canceled' && billStat) billStat.textContent = 'Nothing was changed.';
            if (qs.get('billing')) clean();
          });
        }
      }
    });
  }

  function syncMotionVideos(root) {
    const r = root || document;
    const red = (typeof reduce !== 'undefined' && reduce.matches) || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    r.querySelectorAll('video[data-sf-motion]').forEach(v => {
      try {
        if (!v.dataset.rmGuard) {
          v.dataset.rmGuard = '1';
          v.addEventListener('timeupdate', () => {
            if (reduce.matches) { v.removeAttribute('autoplay'); v.pause(); }
          });
        }
        if (red) { v.removeAttribute('autoplay'); v.pause(); }
      } catch {}
    });
  }
  function bindAllWidgets(root) {
    bindEstWriters(root);
    bindAccount(root);
    bindLeadDemos(root);
    bindCrmDemos(root);
    bindExchange(root);
    bindLeak(root);
    syncMotionVideos(root);
  }
  window.__sfBindAllWidgets = bindAllWidgets;
  bindAllWidgets(document);

  syncSurfaceUI();
  syncSnowUI();
  syncTone(true);

  /* Scroll-triggered zero-blur Light-Pass highlight sweep. */
  let lpRaf = 0, lpTimer = 0, lpTarget = null, lpEl = null;
  function clearLightPass() {
    if (lpRaf) { cancelAnimationFrame(lpRaf); lpRaf = 0; }
    clearTimeout(lpTimer); lpTimer = 0;
    if (lpTarget) { lpTarget.classList.remove('sf-lp-running'); lpTarget = null; }
    if (lpEl) { lpEl.classList.remove('passing'); lpEl = null; }
    if (window.CSS && CSS.highlights) { try { CSS.highlights.delete('sf-light-core'); CSS.highlights.delete('sf-light-trail'); } catch {} }
  }
  function collectLightSlices(root) {
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (!n.data || !/\S/.test(n.data) || !n.parentElement || n.parentElement.closest('svg,.vh,button')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    const nodes = []; let total = 0;
    for (let tn; (tn = tw.nextNode());) { nodes.push(tn); total += tn.data.length; }
    if (!nodes.length) return [];
    const step = Math.max(2, Math.min(4, Math.ceil(total / 140))), probe = document.createRange(), raw = [];
    let ord = 0;
    const push = (tn, s0, s1) => {
      if (s1 <= s0 || !/\S/.test(tn.data.slice(s0, s1))) return;
      probe.setStart(tn, s0); probe.setEnd(tn, s1);
      const rects = [...probe.getClientRects()].filter(r => r.width >= .5 && r.height >= 1);
      if (!rects.length) return;
      if (rects.length > 1 && s1 - s0 > 1) {
        const minT = Math.min(...rects.map(r => r.top)), maxT = Math.max(...rects.map(r => r.top));
        if (maxT - minT >= 5) { for (let c = s0; c < s1; c++) push(tn, c, c + 1); return; }
      }
      let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
      for (const q of rects) { if (q.left < l) l = q.left; if (q.right > r) r = q.right; if (q.top < t) t = q.top; if (q.bottom > b) b = q.bottom; }
      const range = document.createRange(); range.setStart(tn, s0); range.setEnd(tn, s1);
      raw.push({ range, left: l, right: r, midX: (l + r) * .5, midY: (t + b) * .5, h: Math.max(1, b - t), ord: ord++ });
    };
    for (const tn of nodes) for (let i = 0; i < tn.data.length; i += step) push(tn, i, Math.min(tn.data.length, i + step));
    if (!raw.length) return [];
    const lines = [], byY = raw.slice().sort((a, b) => a.midY - b.midY || a.left - b.left || a.ord - b.ord);
    for (const sl of byY) {
      let best = null, bestD = Infinity;
      for (const ln of lines) {
        const tol = Math.max(6, Math.min(sl.h, ln.h) * .58), d = Math.abs(sl.midY - ln.midY);
        if (d <= tol && d < bestD) { bestD = d; best = ln; }
      }
      if (!best) lines.push({ midY: sl.midY, sumY: sl.midY, n: 1, h: sl.h, minL: sl.left, maxR: sl.right, items: [sl] });
      else {
        best.items.push(sl); best.sumY += sl.midY; best.n++; best.midY = best.sumY / best.n;
        if (sl.h > best.h) best.h = sl.h; if (sl.left < best.minL) best.minL = sl.left; if (sl.right > best.maxR) best.maxR = sl.right;
      }
    }
    lines.sort((a, b) => a.midY - b.midY);
    let totalLen = 0;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      ln.items.sort((a, b) => a.left - b.left || a.ord - b.ord);
      ln.offset = totalLen;
      totalLen += Math.max(1, ln.maxR - ln.minL) + (i < lines.length - 1 ? 10 : 0);
    }
    const denom = Math.max(1, totalLen), out = [];
    for (const ln of lines) for (const sl of ln.items) out.push({ range: sl.range, pos: Math.max(0, Math.min(1, (ln.offset + Math.max(0, sl.midX - ln.minL)) / denom)) });
    return out;
  }
  function lightPassElement(el, dur = 920) {
    if (!el || !snowActive()) return false;
    clearLightPass();
    const slices = collectLightSlices(el);
    if (!slices.length) return false;
    lpTarget = el; el.classList.add('sf-lp-running');
    const hasHl = Boolean(window.Highlight && window.CSS && CSS.highlights);
    if (!hasHl) {
      el.classList.remove('passing'); void el.offsetWidth; el.classList.add('passing'); lpEl = el;
      lpTimer = setTimeout(clearLightPass, dur + 120);
      return true;
    }
    const apply = u => {
      const head = -.14 + u * 1.38, core = [], trail = [];
      for (let i = 0; i < slices.length; i++) {
        const d = head - slices[i].pos;
        if (Math.abs(d) <= .115) core.push(slices[i].range);
        else if (d > .115 && d <= .38) trail.push(slices[i].range);
      }
      try {
        if (core.length) CSS.highlights.set('sf-light-core', new Highlight(...core)); else CSS.highlights.delete('sf-light-core');
        if (trail.length) CSS.highlights.set('sf-light-trail', new Highlight(...trail)); else CSS.highlights.delete('sf-light-trail');
      } catch {}
    };
    const t0 = performance.now(); apply(.08);
    const step = now => {
      if (!snowActive()) { clearLightPass(); return; }
      const u = Math.min(1, (now - t0) / dur); apply(u);
      if (u < 1) lpRaf = requestAnimationFrame(step);
      else { lpRaf = 0; lpTimer = setTimeout(clearLightPass, 180); }
    };
    lpRaf = requestAnimationFrame(step);
    return true;
  }
  function initLightBeats() {
    if (!('IntersectionObserver' in window)) return;
    const beats = $$('[data-living-beat="light-pass"]');
    if (!beats.length) return;
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting || e.intersectionRatio < .25) continue;
        const el = e.target;
        if (el.dataset.livingFired === '1' || !snowActive()) continue;
        if (lightPassElement(el, 920)) { el.dataset.livingFired = '1'; io.unobserve(el); }
      }
    }, { threshold: .2, rootMargin: '-46px 0px -8% 0px' });
    beats.forEach(el => io.observe(el));
  }

  /* Unified GPU-only below-the-fold reveal engine (never hides above-fold LCP, fail-safe on reduced-motion/snow-off). */
  function initRevealEngine() {
    if (reduce.matches || !snowActive() || !('IntersectionObserver' in window)) return;
    const targets = $$('[data-reveal]');
    if (!targets.length) return;
    const cutoff = innerHeight * 0.94;
    const armed = [];
    for (const el of targets) {
      const r = el.getBoundingClientRect();
      if (r.top < cutoff) continue;
      el.dataset.revealArm = '1';
      armed.push(el);
    }
    if (!armed.length) return;
    const reveal = el => {
      if (el.classList.contains('is-in')) return;
      el.classList.add('is-anim');
      requestAnimationFrame(() => el.classList.add('is-in'));
      const done = () => { el.classList.remove('is-anim'); el.removeEventListener('transitionend', done); };
      el.addEventListener('transitionend', done, { once: true });
      setTimeout(done, 650);
    };
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        reveal(e.target);
        io.unobserve(e.target);
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    armed.forEach(el => io.observe(el));
  }

  /* Weather + connected interactive right-hand honeycomb (collapse & vertical scrub). */
  const canvas = $('#sky'), comb = $('#comb'), col = $('#main');
  let lastScrollTop = scrollY, lastGradU = NaN, lastGradTheme = '', scrollEndT = 0;
  let hit = null, res = null, scrubPill = null;
  let textRects = [], textRectsAt = 0;

  /* Fix F2: only walk DOM text rects when Prism Crystal or Snow Angel is actively traversing text. */
  function getTextRects() {
    if (!snow || !snow.state || !(snow.state.angel || snow.state.crystal)) return [];
    const now = performance.now();
    if (textRectsAt && now - textRectsAt < 160) return textRects;
    const cr = canvas.getBoundingClientRect();
    if (!col || cr.width <= 0 || cr.height <= 0) { textRects = []; textRectsAt = now; return textRects; }
    const out = [], rng = document.createRange();
    const tw = document.createTreeWalker(col, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (!n.data || !n.data.trim() || !n.parentElement || n.parentElement.closest('[hidden],.vh,svg')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    for (let n; (n = tw.nextNode());) {
      const er = n.parentElement.getBoundingClientRect();
      if (er.width < 1 || er.height < 1 || er.bottom <= cr.top || er.top >= cr.bottom) continue;
      rng.selectNodeContents(n);
      for (const q of rng.getClientRects()) {
        if (q.width < 1 || q.height < 1 || q.bottom <= cr.top || q.top >= cr.bottom) continue;
        out.push({ x: q.left - cr.left - 2, y: q.top - cr.top - 1, w: q.width + 4, h: q.height + 2 });
      }
    }
    textRects = out; textRectsAt = now;
    return out;
  }

  function activeSecName() {
    const sc = ensureCache(), sy = scrollY + 120;
    let name = sc.secPts.length ? sc.secPts[0].name : '';
    for (let i = 0; i < sc.secPts.length; i++) if (sc.secPts[i].top <= sy) name = sc.secPts[i].name;
    return name;
  }

  function setWide(next, moveFocus) {
    wide = Boolean(next);
    if (wide) wb.dataset.wide = '1'; else delete wb.dataset.wide;
    invalidateCache();
    fit();
    if (moveFocus) {
      const target = wide ? res : hit;
      if (target && !target.hidden) { try { target.focus({ preventScroll: true }); } catch {} }
    }
  }

  const phoneNoHex = matchMedia('(max-width: 899px)');
  function setupLatticeControls() {
    if (phoneNoHex.matches || hit) return;
    hit = document.createElement('button'); hit.type = 'button'; hit.className = 'hex-hit';
    hit.setAttribute('aria-label', 'Drag up or down to scroll, or tap to hide the honeycomb column');
    hit.title = 'Drag to scroll · Tap to hide and widen the text';
    hit.innerHTML = '<span class="hex-cue" aria-hidden="true">Drag to scroll · Tap to hide</span>';
    res = document.createElement('button'); res.type = 'button'; res.className = 'hex-restore'; res.hidden = true;
    res.setAttribute('aria-label', 'Show the honeycomb column');
    res.title = 'Tap to bring the honeycomb back';
    res.innerHTML = '<svg viewBox="0 0 10 12" aria-hidden="true"><polygon points="5,0.8 9.2,3.2 9.2,8.8 5,11.2 0.8,8.8 0.8,3.2" fill="none" stroke="currentColor" stroke-width="1.2"/></svg><span class="hr-lbl">Honeycomb</span>';
    scrubPill = document.createElement('div'); scrubPill.className = 'hex-scrub'; scrubPill.hidden = true; scrubPill.setAttribute('aria-hidden', 'true');
    pane.append(hit, res, scrubPill);

    const SCRUB_THRESHOLD = 6;
    const sc = { active: false, kind: '', ptype: '', dragging: false, moved: false, id: null, startX: 0, startY: 0, ignoreNextClick: false, raf: 0, pendingY: 0, appliedY: NaN, lastAt: 0 };
    function applyScrub(clientY) {
      if (!hit || hit.hidden) return;
      const hr = hit.getBoundingClientRect();
      if (hr.height <= 4) return;
      const minY = stops && Number.isFinite(stops.minY) ? stops.minY : 12;
      const maxY = stops && Number.isFinite(stops.maxY) ? stops.maxY : Math.max(24, hr.height - 12);
      const topY = hr.top + minY, botY = hr.top + maxY;
      const u = Math.max(0, Math.min(1, (clientY - topY) / Math.max(1, botY - topY)));
      const se = document.scrollingElement || R;
      const max = Math.max(0, se.scrollHeight - innerHeight);
      window.scrollTo(0, Math.round(u * max));
      flushScroll(true);
      const pct = Math.round(u * 100), secName = activeSecName();
      scrubPill.replaceChildren(
        Object.assign(document.createElement('i'), { className: 'hs-dot' }),
        Object.assign(document.createElement('b'), { textContent: pct + '%' }),
        ...(secName ? [Object.assign(document.createElement('span'), { textContent: secName })] : [])
      );
      scrubPill.style.top = Math.max(52, Math.min(innerHeight - 40, Math.round(clientY - 14))) + 'px';
      scrubPill.style.right = Math.round(hr.width + 10) + 'px';
    }
    const scheduleScrub = y => {
      sc.pendingY = y;
      const now = performance.now();
      if (now - sc.lastAt >= 16) {
        if (sc.raf) { cancelAnimationFrame(sc.raf); sc.raf = 0; }
        sc.lastAt = now; sc.appliedY = y; applyScrub(y); return;
      }
      if (!sc.raf) sc.raf = requestAnimationFrame(() => { sc.raf = 0; sc.lastAt = performance.now(); if (sc.dragging) { sc.appliedY = sc.pendingY; applyScrub(sc.pendingY); } });
    };
    const startDrag = y => {
      sc.dragging = true; sc.moved = true; sc.pendingY = y; sc.appliedY = y; sc.lastAt = performance.now();
      pane.classList.add('scrubbing'); scrubPill.hidden = false; applyScrub(y);
    };
    const finishScrub = (isCancel, finalY) => {
      if (!sc.active) return;
      const wasDrag = sc.dragging, wasMoved = sc.moved;
      if (sc.raf) { cancelAnimationFrame(sc.raf); sc.raf = 0; }
      if (wasDrag && !isCancel) {
        const y = Number.isFinite(finalY) ? finalY : sc.pendingY;
        if (!Number.isFinite(sc.appliedY) || Math.abs(y - sc.appliedY) >= .5) { sc.appliedY = y; applyScrub(y); }
      }
      pane.classList.remove('scrubbing'); scrubPill.hidden = true;
      if (!isCancel && (wasDrag || wasMoved)) { sc.ignoreNextClick = true; setTimeout(() => { sc.ignoreNextClick = false; }, 120); }
      if (sc.kind === 'pointer' && sc.id !== null) { try { if (hit.hasPointerCapture(sc.id)) hit.releasePointerCapture(sc.id); } catch {} }
      sc.active = false; sc.kind = ''; sc.ptype = ''; sc.dragging = false; sc.moved = false; sc.id = null; sc.appliedY = NaN;
    };
    hit.addEventListener('pointerdown', e => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || e.isPrimary === false || sc.active) return;
      sc.ignoreNextClick = false; sc.active = true; sc.kind = 'pointer'; sc.ptype = e.pointerType || '';
      sc.dragging = false; sc.moved = false; sc.id = e.pointerId; sc.startX = e.clientX; sc.startY = e.clientY; sc.pendingY = e.clientY;
      try { hit.setPointerCapture(e.pointerId); } catch {}
    });
    hit.addEventListener('pointermove', e => {
      if (!sc.active || sc.kind !== 'pointer' || (sc.id !== null && e.pointerId !== sc.id) || (sc.ptype && e.pointerType !== sc.ptype)) return;
      const dy = Math.abs(e.clientY - sc.startY), dx = Math.abs(e.clientX - sc.startX);
      if (dy > SCRUB_THRESHOLD || dx > SCRUB_THRESHOLD) sc.moved = true;
      if (!sc.dragging) { if (dy > SCRUB_THRESHOLD && dy >= dx * .65) startDrag(e.clientY); else return; }
      else scheduleScrub(e.clientY);
      if (e.cancelable) e.preventDefault();
    });
    hit.addEventListener('pointerup', e => { if (sc.active && sc.kind === 'pointer' && (sc.id === null || e.pointerId === sc.id)) finishScrub(false, e.clientY); });
    for (const ev of ['pointercancel', 'lostpointercapture']) hit.addEventListener(ev, e => { if (sc.active && sc.kind === 'pointer' && (sc.id === null || e.pointerId === sc.id)) finishScrub(true); });
    hit.addEventListener('touchstart', e => {
      if (sc.active || !e.changedTouches.length) return;
      const t = e.changedTouches[0]; sc.ignoreNextClick = false; sc.active = true; sc.kind = 'touch'; sc.dragging = false; sc.moved = false;
      sc.id = t.identifier; sc.startX = t.clientX; sc.startY = t.clientY; sc.pendingY = t.clientY;
    }, { passive: true });
    hit.addEventListener('touchmove', e => {
      if (!sc.active) return;
      const t = sc.kind === 'touch' ? [...e.touches].find(x => x.identifier === sc.id) : e.touches[0];
      if (!t) return;
      if (sc.kind === 'pointer') { if (sc.dragging || Math.abs(t.clientY - sc.startY) > SCRUB_THRESHOLD) { if (e.cancelable) e.preventDefault(); } return; }
      const dy = Math.abs(t.clientY - sc.startY), dx = Math.abs(t.clientX - sc.startX);
      if (dy > SCRUB_THRESHOLD || dx > SCRUB_THRESHOLD) sc.moved = true;
      if (!sc.dragging) { if (dy > SCRUB_THRESHOLD && dy >= dx * .65) startDrag(t.clientY); else return; }
      else scheduleScrub(t.clientY);
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    hit.addEventListener('touchend', e => {
      if (!sc.active || sc.kind !== 'touch') return;
      const ended = [...e.changedTouches].find(t => t.identifier === sc.id);
      if (ended || !e.touches.length) finishScrub(false, ended ? ended.clientY : undefined);
    }, { passive: true });
    hit.addEventListener('touchcancel', e => {
      if (!sc.active || sc.kind !== 'touch') return;
      if ([...e.changedTouches].some(t => t.identifier === sc.id) || !e.touches.length) finishScrub(true);
    }, { passive: true });
    hit.addEventListener('click', e => {
      if (sc.ignoreNextClick || sc.dragging) { sc.ignoreNextClick = false; return; }
      const moveFocus = document.activeElement === hit && (e.detail === 0 || hit.matches(':focus-visible'));
      setWide(true, moveFocus);
    });
    res.addEventListener('click', e => {
      const moveFocus = document.activeElement === res && (e.detail === 0 || res.matches(':focus-visible'));
      setWide(false, moveFocus);
    });
  }

  function fit() {
    invalidateCache();
    textRectsAt = 0;
    if (!snow) { syncTone(true); return; }
    const W = innerWidth, H = Math.max(80, innerHeight - 44);
    const isPhone = phoneNoHex.matches;
    if (isPhone) {
      if (comb) { comb.innerHTML = ''; comb.style.display = 'none'; }
      if (hit) { hit.remove(); hit = null; }
      if (res) { res.remove(); res = null; }
      if (scrubPill) { scrubPill.remove(); scrubPill = null; }
      stops = [];
    } else {
      if (comb) comb.style.display = '';
      setupLatticeControls();
    }
    const band = (wide || isPhone) ? 0 : Math.round(comb.getBoundingClientRect().width || Math.min(212, Math.max(42, W * .125)));
    const box = col.getBoundingClientRect(), slim = band < 54;
    comb.classList.toggle('slim', slim);
    const Rhex = slim ? Math.max(8, Math.min(15.5, (band - 2) / Math.sqrt(3))) : Math.max(21, Math.min(27.84, band / 4.8));
    stops = !wide && band >= 16 ? SnowfieldHex.band(comb, { width: band, height: H, R: Rhex, edge: slim ? 1 : 2, slim }) : [];
    if (hit && res) {
      const showHit = !wide && band >= 16;
      hit.hidden = !showHit;
      if (showHit) { hit.style.width = band + 'px'; hit.style.height = H + 'px'; }
      res.hidden = !wide;
    }
    snow.set({
      color: dark() ? '220,235,247' : '82,114,140',
      stormColor: dark() ? '162,222,255' : (R.dataset.theme === 'paper' ? '29,94,134' : '31,102,146'),
      clear: [Math.max(0, box.left - 6), Math.min(W - band, box.right + 2)],
      dim: dark() ? .19 : .14,
      lane: !wide && band >= 16 ? [W - band, W] : [W, W],
      bandLeft: !wide && band >= 16 ? W - band : W,
      graph: !wide && stops && stops.graph || null,
      densityPct: density > 0 ? density : lastDensity,
      getTextRects
    });
    snow.size(W, H, devicePixelRatio);
    lastGradU = NaN; lastGradTheme = '';
    flushScroll(true);
    if (!snowActive()) snow.wipe(); else snow.draw();
  }

  function flushScroll(force) {
    const sc = ensureCache(), top = scrollY;
    const moved = !Number.isFinite(lastScrollTop) || Math.abs(top - lastScrollTop) >= .5;
    if (moved) {
      clearTimeout(scrollEndT);
      scrollEndT = setTimeout(() => { textRectsAt = 0; }, 150);
      if (snow && snowActive() && typeof snow.onScroll === 'function') snow.onScroll(top - lastScrollTop);
      lastScrollTop = top;
    }
    syncTone(Boolean(force));
    if (!stops || !stops.cells || !stops.cells.length) return;
    const u = sc.rawMax > 0 ? Math.max(0, Math.min(1, top / sc.rawMax)) : 0;
    const th = dark() ? 'dark' : 'light';
    if (!force && Number.isFinite(lastGradU) && Math.abs(u - lastGradU) < .002 && lastGradTheme === th) return;
    lastGradU = u; lastGradTheme = th;
    SnowfieldHex.paintGradient(stops, u, th);
  }

  let scrollRaf = 0;
  function scheduleScroll() {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; flushScroll(false); });
  }
  addEventListener('scroll', e => { if (e && e.isTrusted) scheduleScroll(); else flushScroll(false); }, { passive: true });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { fit(); if (surfMenu && !surfMenu.hidden) positionMenu(surfMenu, surfBtn); if (snowMenu && !snowMenu.hidden) positionMenu(snowMenu, snowBtn); }, 120); });
  if (typeof ResizeObserver !== 'undefined' && col) new ResizeObserver(() => invalidateCache()).observe(col);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { invalidateCache(); syncTone(false); }).catch(() => {});

  function tick(now) {
    raf = 0; if (last) cost = cost * .9 + Math.min(200, now - last) * .1; last = 0;
    if (now - clock < gap) { raf = requestAnimationFrame(tick); return; }
    const dt = Math.min(.07, Math.max(0, (now - clock) / 1000)); clock = now;
    snow.step(dt); snow.draw(); last = now;
    gap = cost > 30 ? 55 : cost < 20 ? 28 : gap;
    if (live()) raf = requestAnimationFrame(tick);
  }
  const live = () => snow && snowActive() && !document.hidden;
  function run() { if (raf && !live()) { cancelAnimationFrame(raf); raf = 0; } if (!raf && live()) { clock = performance.now(); last = 0; raf = requestAnimationFrame(tick); } }
  document.addEventListener('visibilitychange', () => { wb.dataset.tabHidden = document.hidden ? '1' : '0'; run(); });
  reduce.addEventListener('change', () => { if (reduce.matches) { closeMenus(); clearLightPass(); syncMotionVideos(document); } syncSurfaceUI(); syncSnowUI(); fit(); run(); });

  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  function start() {
    Promise.all([load('js/hexfield.min.js'), load('js/snowfall.min.js')]).then(() => {
      setupLatticeControls();
      snow = SnowfieldSnow(canvas, { color: dark() ? '220,235,247' : '82,114,140', densityPct: density > 0 ? density : lastDensity, seed: 7 });
      fit(); run();
      fetch('js/r1301.json').then(r => r.ok ? r.json() : null).then(g => { if (g && snow) snow.set({ r1301: g }); }).catch(() => {});
    }).catch(() => {});
  }
  const idle = window.requestIdleCallback || (f => setTimeout(f, 40));
  function explainer() {
    const fig = $('#intake'); if (!fig) return;
    const go = () => load('js/intake.js').catch(() => {});
    if (!('IntersectionObserver' in window)) return go();
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '300px 0px' });
    io.observe(fig);
  }
  /* Desktop cursor-reactive satin specular tracking (rAF-coalesced, compositor-only). */
  function initSpecularRims() {
    if (reduce.matches || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const els = $$('.home-sleek .hs-card, .swatch-chip, .sf-spec');
    els.forEach(el => {
      if (el.dataset.specBound === '1') return;
      el.dataset.specBound = '1';
      let spRaf = 0, lx = 0, ly = 0;
      el.addEventListener('pointermove', e => {
        if (!snowActive()) return;
        lx = e.clientX; ly = e.clientY;
        if (spRaf) return;
        spRaf = requestAnimationFrame(() => {
          spRaf = 0;
          const r = el.getBoundingClientRect();
          el.style.setProperty('--mx', (lx - r.left).toFixed(1) + 'px');
          el.style.setProperty('--my', (ly - r.top).toFixed(1) + 'px');
        });
      }, { passive: true });
    });
  }

  const after = () => { idle(start, { timeout: 150 }); explainer(); initRevealEngine(); initLightBeats(); initSpecularRims(); syncTone(true); };
  if (document.readyState === 'complete') after(); else addEventListener('load', after);

  window.SnowfieldSky = {
    getToneGradient: () => null,
    setSurface,
    setGradientMode,
    setSnowDensity,
    trigger: triggerSky,
    get state() { return { theme: R.dataset.theme, gradOn: false, snowOn: snowActive(), density, skyMode, snow: snow ? snow.state : null }; }
  };
})();
