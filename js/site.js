/* Snowfield public site runtime: reader-style surface & snow controls, whisper-subtle OKLab scroll gradient,
   cached rAF-coalesced scroll engine, scroll-triggered Light-Pass, collapsible/scrubbable honeycomb,
   and lazy snowfall + crystal-chamber explainer. */
(function () {
  const R = document.documentElement, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  R.classList.add('js');
  const wb = $('#wb') || R, pane = $('.pane') || document.body, veil = $('#tone-veil');
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
  const NAMES = { dark: 'Obsidian', paper: 'Paper', light: 'Light' };
  const STATIC_BG = { dark: '#0D0B12', paper: '#F5F2EB', light: '#FAF9FC' };
  const LEVEL_PCT = { off: 0, quiet: 25, flurry: 50, heavy: 75, blizzard: 100 };
  const pctToLevel = p => p <= 0 ? 'off' : p < 38 ? 'quiet' : p < 63 ? 'flurry' : p < 88 ? 'heavy' : 'blizzard';
  const pctName = p => p <= 0 ? 'Off' : p < 38 ? 'Quiet' : p < 63 ? 'Flurry' : p < 88 ? 'Heavy' : 'Blizzard';
  const LEVEL_DESC = {
    off: 'Snow and ambient motion are paused.',
    quiet: 'Quiet: light, sparse hexagonal snowfall.',
    flurry: 'Soft Flurry: subtle hexagonal snowfall, masked behind text for contrast.',
    heavy: 'Heavy: fuller multi-depth hexagonal snow with gentle alpine drift.',
    blizzard: 'Blizzard: dense three-depth snowfall, contrast-masked behind reading text.'
  };
  const SKY_DESC = {
    calm: 'Calm drift restored.',
    gust: 'Alpine wind gust sweeping across the sky.',
    storm: 'Brief winter squall with edge mist and lattice lightning.',
    lightning: 'Lattice lightning flash and crisp light-pass sweep.',
    crystal: 'Prism crystal gliding across the canvas.',
    angel: 'R1301 Snow Angel gliding across the canvas.'
  };

  const surfBtn = $('#surface'), snowBtn = $('#snow'), meta = document.querySelector('meta[name=theme-color]');
  const surfMenu = $('#surface-menu'), snowMenu = $('#snow-menu');
  const dark = () => R.dataset.theme === 'dark';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  let gradOn = store('sf-grad') !== 'off';
  const savedDens = Number(store('sf-snow-density'));
  let density = Number.isFinite(savedDens) && store('sf-snow-density') !== null ? Math.max(0, Math.min(100, Math.round(savedDens))) : (store('sf-snow') === 'off' ? 0 : 50);
  let lastDensity = density > 0 ? density : 50;
  let on = store('sf-snow') !== 'off' && density > 0;
  let skyMode = 'calm';
  let wide = false;
  let snow = null, stops = null, raf = 0, clock = 0, last = 0, gap = 28, cost = 0;
  const snowActive = () => on && density > 0 && !reduce.matches;

  /* Whisper-subtle two-anchor OKLab scroll gradient (Obsidian stays true Obsidian black #0B0C11->#110B10,
     span 6.16 <= 8; Warm Paper #F3F3EE->#F7F1ED, span 4.58; Light #F7F9FC->#FBF7FA, span 4.90;
     stationary horizon washes with 4-decimal alpha precision; static u=0 under prefers-reduced-motion). */
  const TONE_GRADIENT = {
    dark: {
      start: { bg: [11, 12, 17],    w1: [120, 62, 50, 0, 108, 184, 232, 0.032, 72], w2: [92, 54, 88, 100,  84, 144, 206, 0.016, 74] },
      end:   { bg: [17, 11, 16],    w1: [120, 62, 50, 0, 216,  46, 140, 0.040, 72], w2: [92, 54, 88, 100, 186,  58, 144, 0.022, 74] }
    },
    paper: {
      start: { bg: [243, 243, 238], w1: [120, 62, 50, 0,  29,  94, 134, 0.022, 72], w2: [92, 54, 88, 100,  56, 108, 154, 0.010, 74] },
      end:   { bg: [247, 241, 237], w1: [120, 62, 50, 0, 196,  18, 114, 0.028, 72], w2: [92, 54, 88, 100, 164,  34, 104, 0.014, 74] }
    },
    light: {
      start: { bg: [247, 249, 252], w1: [120, 62, 50, 0,  29,  94, 134, 0.022, 72], w2: [92, 54, 88, 100,  56, 108, 154, 0.010, 74] },
      end:   { bg: [251, 247, 250], w1: [120, 62, 50, 0, 196,  18, 114, 0.028, 72], w2: [92, 54, 88, 100, 164,  34, 104, 0.014, 74] }
    }
  };
  const s2l = v => { const c = v / 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };
  const l2s = c => Math.max(0, Math.min(255, Math.round((c <= .0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(0, c), 1 / 2.4) - .055) * 255)));
  const rgb2lab = ([r8, g8, b8]) => {
    const r = s2l(r8), g = s2l(g8), b = s2l(b8);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b);
    const m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b);
    const s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .7936177850 * m - .0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .8086757660 * s];
  };
  const lab2rgb = ([L, a, b]) => {
    const l_ = L + .3963377774 * a + .2158037573 * b, m_ = L - .1055613458 * a - .0638541728 * b, s_ = L - .0894841775 * a - 1.2914855480 * b;
    const l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
    return [l2s(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s), l2s(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s), l2s(-.0041960863 * l - .7034186147 * m + 1.7076147010 * s)];
  };
  const lerpN = (a, b, t) => a + (b - a) * t;
  const lerpRgb = (c0, c1, t) => {
    if (t <= 0) return c0.slice();
    if (t >= 1) return c1.slice();
    const a = rgb2lab(c0), b = rgb2lab(c1);
    return lab2rgb([lerpN(a[0], b[0], t), lerpN(a[1], b[1], t), lerpN(a[2], b[2], t)]);
  };
  const lerpWash = (a, b, t) => {
    const c = lerpRgb([a[4], a[5], a[6]], [b[4], b[5], b[6]], t);
    return [lerpN(a[0], b[0], t), lerpN(a[1], b[1], t), lerpN(a[2], b[2], t), lerpN(a[3], b[3], t), c[0], c[1], c[2], lerpN(a[7], b[7], t), lerpN(a[8], b[8], t)];
  };
  const fmtWash = (w1, w2) => {
    const mk = w => `radial-gradient(${Math.round(w[0])}% ${Math.round(w[1])}% at ${Math.round(w[2])}% ${Math.round(w[3])}%,rgba(${Math.round(w[4])},${Math.round(w[5])},${Math.round(w[6])},${Number(w[7].toFixed(4))}),transparent ${Math.round(w[8])}%)`;
    return w2[7] > .005 ? mk(w1) + ',' + mk(w2) : mk(w1);
  };

  /* Cached scroll geometry: zero getBoundingClientRect / scrollHeight reads inside hot scroll ticks. */
  const cache = { dirty: true, sh: 0, ih: 0, rawMax: 0, max: 1, wxPts: [], secPts: [] };
  const toneMemo = { key: '', bg: '', wash: '', mood: '' };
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

  function syncTone(force) {
    const sc = ensureCache();
    const th = TONE_GRADIENT[R.dataset.theme] ? R.dataset.theme : 'dark';
    const arc = TONE_GRADIENT[th], sy = scrollY;
    let u = 0, bgCss = '', washCss = 'none';
    if (!gradOn && !reduce.matches) {
      bgCss = STATIC_BG[th] || '#0D0B12';
      washCss = 'none';
    } else {
      u = reduce.matches ? 0 : (sc.rawMax > 0 ? Math.max(0, Math.min(1, sy / sc.rawMax)) : 0);
      const st = u <= 0 ? arc.start : u >= 1 ? arc.end : {
        bg: lerpRgb(arc.start.bg, arc.end.bg, u),
        w1: lerpWash(arc.start.w1, arc.end.w1, u),
        w2: lerpWash(arc.start.w2, arc.end.w2, u)
      };
      bgCss = `rgb(${Math.round(st.bg[0])}, ${Math.round(st.bg[1])}, ${Math.round(st.bg[2])})`;
      washCss = fmtWash(st.w1, st.w2);
    }
    const key = th + '|' + (gradOn ? 'g' : 's') + '|' + bgCss + '|' + washCss;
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
      if (veil && (force || toneMemo.wash !== washCss)) {
        toneMemo.wash = washCss;
        veil.style.backgroundImage = washCss;
      }
      const phase = u < .5 ? 'dawn' : 'dusk';
      if (pane.dataset.tone !== phase) pane.dataset.tone = phase;
    }
    pane.dataset.gradU = u.toFixed(3);
    if (snow && sc.wxPts.length && typeof snow.setMood === 'function' && skyMode === 'calm') {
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
    if (surfMenu && !surfMenu.hidden) { surfMenu.hidden = true; surfBtn.setAttribute('aria-expanded', 'false'); }
    if (snowMenu && !snowMenu.hidden) { snowMenu.hidden = true; snowBtn.setAttribute('aria-expanded', 'false'); }
    if (refocusBtn) { try { refocusBtn.focus({ preventScroll: true }); } catch {} }
  }
  function toggleMenu(kind) {
    const isSurf = kind === 'surface';
    const menu = isSurf ? surfMenu : snowMenu, btn = isSurf ? surfBtn : snowBtn;
    const otherMenu = isSurf ? snowMenu : surfMenu, otherBtn = isSurf ? snowBtn : surfBtn;
    if (!menu || !btn || btn.disabled) return;
    const open = menu.hidden;
    if (otherMenu && !otherMenu.hidden) { otherMenu.hidden = true; otherBtn.setAttribute('aria-expanded', 'false'); }
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) { positionMenu(menu, btn); syncSurfaceUI(); syncSnowUI(); }
  }

  function syncSurfaceUI() {
    const th = NAMES[R.dataset.theme] ? R.dataset.theme : 'dark';
    const n = NAMES[th];
    surfBtn.querySelector('.lbl').textContent = n;
    surfBtn.setAttribute('aria-label', 'Surface: ' + n);
    $$('[data-theme-pick]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themePick === th)));
    const effectiveGrad = gradOn && !reduce.matches;
    $$('[data-grad-pick]').forEach(b => {
      b.disabled = reduce.matches && b.dataset.gradPick === 'on';
      b.setAttribute('aria-pressed', String((b.dataset.gradPick === 'on') === effectiveGrad));
    });
    const gd = $('[data-grad-desc]');
    if (gd) gd.textContent = reduce.matches
      ? 'Reduced motion is active, so the backdrop stays calm and static.'
      : (gradOn ? 'Whisper glide shifts gently with scroll depth while keeping Obsidian true black.' : 'Static locks the surface ground with no scroll color shift.');
  }

  function syncSnowUI(customMsg) {
    const active = snowActive();
    const pct = active ? density : 0;
    const lvl = active ? pctToLevel(pct) : 'off';
    wb.dataset.snow = active ? 'on' : 'off';
    snowBtn.setAttribute('aria-pressed', String(active));
    snowBtn.disabled = reduce.matches;
    snowBtn.title = reduce.matches ? 'Snow is paused because reduced motion is enabled' : (active ? `Snow & motion (${pct}%)` : 'Snow & motion (Off)');
    const ro = $('[data-snow-readout]');
    if (ro) ro.textContent = reduce.matches ? 'Reduced motion' : (active ? `${pct}% · ${pctName(pct)}` : 'Off');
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
    if (sd) sd.textContent = customMsg || (reduce.matches ? 'System reduced motion is active, so snow and ambient motion stay paused.' : (LEVEL_DESC[lvl] || LEVEL_DESC.flurry));
  }

  function setSurface(next) {
    if (!NAMES[next]) return;
    R.dataset.theme = next;
    store('sf-surface', next);
    toneMemo.key = ''; toneMemo.bg = ''; toneMemo.wash = '';
    syncSurfaceUI();
    syncTone(true);
    fit();
  }

  function setGradientMode(enabled) {
    gradOn = Boolean(enabled);
    store('sf-grad', gradOn ? 'on' : 'off');
    toneMemo.key = ''; toneMemo.bg = ''; toneMemo.wash = '';
    syncSurfaceUI();
    syncTone(true);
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
    if (!snowActive()) setSnowDensity(lastDensity > 0 ? lastDensity : 50);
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

  /* Weather + connected interactive right-hand honeycomb (collapse & vertical scrub). */
  const canvas = $('#sky'), comb = $('#comb'), col = $('#main');
  let lastScrollTop = scrollY, lastGradU = NaN, lastGradTheme = '';
  let hit = null, res = null, scrubPill = null;
  let textRects = [], textRectsAt = 0;

  function getTextRects() {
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

  function setupLatticeControls() {
    if (hit) return;
    hit = document.createElement('button'); hit.type = 'button'; hit.className = 'hex-hit';
    hit.setAttribute('aria-label', 'Scrub page vertically or tap to hide right honeycomb column');
    hit.title = 'Drag vertically to scrub · Tap to hide and widen text';
    hit.innerHTML = '<span class="hex-cue" aria-hidden="true">Drag to scrub · Tap to hide</span>';
    res = document.createElement('button'); res.type = 'button'; res.className = 'hex-restore'; res.hidden = true;
    res.setAttribute('aria-label', 'Show right honeycomb column');
    res.title = 'Tap to bring the honeycomb back';
    res.innerHTML = '<svg viewBox="0 0 10 12" aria-hidden="true"><polygon points="5,0.8 9.2,3.2 9.2,8.8 5,11.2 0.8,8.8 0.8,3.2" fill="none" stroke="currentColor" stroke-width="1.2"/></svg><span class="hr-lbl">Lattice</span>';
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
    const band = wide ? 0 : Math.round(comb.getBoundingClientRect().width || Math.min(212, Math.max(42, W * .125)));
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
      textRectsAt = 0;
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
  reduce.addEventListener('change', () => { if (reduce.matches) { closeMenus(); clearLightPass(); } syncSurfaceUI(); syncSnowUI(); fit(); run(); });

  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  function start() {
    Promise.all([load('js/hexfield.min.js'), load('js/snowfall.min.js')]).then(() => {
      setupLatticeControls();
      snow = SnowfieldSnow(canvas, { color: '220,235,247', densityPct: density > 0 ? density : lastDensity, seed: 7 });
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
  const after = () => { idle(start, { timeout: 150 }); explainer(); initLightBeats(); syncTone(true); };
  if (document.readyState === 'complete') after(); else addEventListener('load', after);

  window.SnowfieldSky = {
    getToneGradient: () => TONE_GRADIENT,
    setSurface,
    setGradientMode,
    setSnowDensity,
    trigger: triggerSky,
    get state() { return { theme: R.dataset.theme, gradOn, snowOn: snowActive(), density, skyMode, snow: snow ? snow.state : null }; }
  };
})();
