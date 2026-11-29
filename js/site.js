/* Snowfield public site runtime: surface switch, Snow pause, cached rAF-coalesced scroll engine,
   continuous OKLab atmosphere, scroll-triggered Light-Pass, collapsible/scrubbable honeycomb,
   and lazy snowfall + crystal-chamber explainer. */
(function () {
  const R = document.documentElement, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  R.classList.add('js');
  const wb = $('#wb') || R, pane = $('.pane') || document.body, veil = $('#tone-veil');
  const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
  const NAMES = { dark: 'Obsidian', paper: 'Paper', light: 'Light' }, ORDER = ['dark', 'paper', 'light'];
  const surf = $('#surface'), snowBtn = $('#snow'), meta = document.querySelector('meta[name=theme-color]');
  const dark = () => R.dataset.theme === 'dark';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let on = store('sf-snow') !== 'off';
  let wide = false;
  let snow = null, stops = null, raf = 0, clock = 0, last = 0, gap = 28, cost = 0;
  const snowActive = () => on && !reduce.matches;

  function syncBtn() {
    const active = snowActive();
    wb.dataset.snow = active ? 'on' : 'off';
    snowBtn.setAttribute('aria-pressed', String(active));
    snowBtn.disabled = reduce.matches;
    snowBtn.title = reduce.matches ? 'Snow is off because your device asks for reduced motion' : (on ? 'Pause snow' : 'Play snow');
  }

  /* Continuous OKLab scroll-gradient atmosphere. */
  const TONE_PALETTE = {
    dark: {
      opening:   { bg: [13, 11, 18], w1: [110, 58, 50, 0, 120, 188, 236, 0.07, 70], w2: [85, 62, 88, 100, 120, 188, 236, 0.00, 72] },
      night:     { bg: [10, 21, 37], w1: [115, 68, 18, 0,  58, 140, 224, 0.16, 68], w2: [85, 65, 88, 100,  38,  88, 168, 0.12, 72] },
      tension:   { bg: [28, 16, 40], w1: [115, 68, 22, 0, 158,  86, 214, 0.16, 68], w2: [85, 62, 86, 100, 206,  58, 136, 0.11, 72] },
      crest:     { bg: [37, 16, 31], w1: [115, 70, 50, 0, 214,  56, 138, 0.16, 68], w2: [88, 64, 82, 100, 150,  76, 204, 0.12, 72] },
      stillness: { bg: [13, 26, 30], w1: [115, 68, 50, 0, 104, 190, 202, 0.10, 68], w2: [85, 62, 18, 100, 148, 204, 218, 0.08, 72] }
    },
    paper: {
      opening:   { bg: [245, 242, 235], w1: [110, 58, 50, 0, 214, 198, 170, 0.10, 70], w2: [85, 62, 88, 100, 214, 198, 170, 0.00, 72] },
      night:     { bg: [227, 234, 244], w1: [115, 68, 18, 0,  52,  98, 168, 0.11, 68], w2: [85, 64, 88, 100,  42,  82, 148, 0.08, 72] },
      tension:   { bg: [237, 227, 243], w1: [115, 68, 22, 0, 118,  62, 164, 0.09, 68], w2: [85, 62, 86, 100, 158,   0,  89, 0.07, 72] },
      crest:     { bg: [245, 226, 234], w1: [115, 70, 50, 0, 172,  22,  98, 0.09, 68], w2: [88, 62, 82, 100, 118,  62, 164, 0.07, 72] },
      stillness: { bg: [229, 240, 236], w1: [115, 68, 50, 0,  42, 126, 118, 0.11, 68], w2: [85, 60, 18, 100,  42, 102, 138, 0.07, 72] }
    },
    light: {
      opening:   { bg: [250, 249, 252], w1: [110, 58, 50, 0, 190, 204, 232, 0.08, 70], w2: [85, 62, 88, 100, 190, 204, 232, 0.00, 72] },
      night:     { bg: [231, 240, 250], w1: [115, 68, 18, 0,  42,  96, 196, 0.11, 68], w2: [85, 64, 88, 100,  42,  84, 166, 0.08, 72] },
      tension:   { bg: [240, 233, 249], w1: [115, 68, 22, 0, 110,  60, 174, 0.10, 68], w2: [85, 62, 86, 100, 158,   0,  89, 0.07, 72] },
      crest:     { bg: [249, 231, 241], w1: [115, 70, 50, 0, 178,  18, 100, 0.10, 68], w2: [88, 62, 82, 100, 110,  60, 174, 0.07, 72] },
      stillness: { bg: [233, 244, 242], w1: [115, 68, 50, 0,  38, 132, 128, 0.10, 68], w2: [85, 60, 18, 100,  42, 110, 148, 0.07, 72] }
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
    const mk = w => `radial-gradient(${Math.round(w[0])}% ${Math.round(w[1])}% at ${Math.round(w[2])}% ${Math.round(w[3])}%,rgba(${Math.round(w[4])},${Math.round(w[5])},${Math.round(w[6])},${w[7].toFixed(2)}),transparent ${Math.round(w[8])}%)`;
    return w2[7] > .005 ? mk(w1) + ',' + mk(w2) : mk(w1);
  };

  /* Cached scroll geometry: zero getBoundingClientRect / scrollHeight reads inside hot scroll ticks. */
  const cache = { dirty: true, sh: 0, ih: 0, rawMax: 0, max: 1, tonePts: [], wxPts: [], secPts: [] };
  const toneMemo = { key: '', bg: '', wash: '', mood: '' };
  function invalidateCache() { cache.dirty = true; }
  function ensureCache() {
    const se = document.scrollingElement || R;
    const sh = se.scrollHeight, ih = innerHeight;
    if (!cache.dirty && cache.sh === sh && cache.ih === ih) return cache;
    const sy = scrollY, rawMax = Math.max(0, sh - ih), max = Math.max(1, rawMax), probe = ih * .34;
    const tEls = $$('[data-tone-beat]'), tonePts = [];
    for (let i = 0; i < tEls.length; i++) {
      const el = tEls[i], rawY = el.getBoundingClientRect().top + sy - probe;
      let y = i === 0 ? 0 : Math.max(tonePts[i - 1].y + 1, Math.min(max - (tEls.length - 1 - i), rawY));
      if (i === tEls.length - 1 && i > 0) y = Math.max(tonePts[i - 1].y + 1, Math.min(max, rawY));
      tonePts.push({ y, tone: el.dataset.toneBeat || 'opening' });
    }
    const wxPts = $$('[data-story-weather]').map(el => ({ triggerY: el.getBoundingClientRect().top + sy - probe, mood: el.dataset.storyWeather || 'calm' }));
    const secPts = $$('main section[data-name]').map(el => ({ top: el.getBoundingClientRect().top + sy, name: el.dataset.name }));
    Object.assign(cache, { dirty: false, sh, ih, rawMax, max, tonePts, wxPts, secPts });
    return cache;
  }

  function syncTone(force) {
    const sc = ensureCache();
    const th = TONE_PALETTE[R.dataset.theme] ? R.dataset.theme : 'dark';
    const pal = TONE_PALETTE[th], pts = sc.tonePts, sy = scrollY;
    let st = pal.opening, nearest = 'opening';
    if (pts.length >= 2) {
      let idx = 0, u = 0;
      if (sy <= pts[0].y) { idx = 0; u = 0; }
      else if (sy >= pts[pts.length - 1].y) { idx = pts.length - 2; u = 1; }
      else {
        for (let i = 0; i < pts.length - 1; i++) {
          if (sy >= pts[i].y && sy <= pts[i + 1].y) { idx = i; u = (sy - pts[i].y) / Math.max(1, pts[i + 1].y - pts[i].y); break; }
        }
      }
      const a = pal[pts[idx].tone] || pal.opening, b = pal[pts[idx + 1].tone] || pal.opening;
      st = u <= 0 ? a : u >= 1 ? b : { bg: lerpRgb(a.bg, b.bg, u), w1: lerpWash(a.w1, b.w1, u), w2: lerpWash(a.w2, b.w2, u) };
      nearest = u < .5 ? pts[idx].tone : pts[idx + 1].tone;
    }
    const bgCss = `rgb(${Math.round(st.bg[0])}, ${Math.round(st.bg[1])}, ${Math.round(st.bg[2])})`;
    const washCss = fmtWash(st.w1, st.w2);
    const key = th + '|' + bgCss + '|' + washCss;
    if (force || toneMemo.key !== key) {
      toneMemo.key = key;
      if (force || toneMemo.bg !== bgCss) {
        toneMemo.bg = bgCss;
        R.style.backgroundColor = bgCss;
        document.body.style.backgroundColor = bgCss;
        if (meta) meta.content = bgCss;
      }
      if (veil && (force || toneMemo.wash !== washCss)) {
        toneMemo.wash = washCss;
        veil.style.backgroundImage = washCss;
      }
      if (pane.dataset.tone !== nearest) pane.dataset.tone = nearest;
    }
    if (snow && sc.wxPts.length && typeof snow.setMood === 'function') {
      let mood = sc.wxPts[0].mood;
      for (let i = 0; i < sc.wxPts.length; i++) if (sc.wxPts[i].triggerY <= sy) mood = sc.wxPts[i].mood;
      if (toneMemo.mood !== mood) { toneMemo.mood = mood; snow.setMood(mood); }
    }
  }

  function label() {
    const n = NAMES[R.dataset.theme] || 'Obsidian';
    surf.querySelector('.lbl').textContent = n;
    surf.setAttribute('aria-label', 'Page surface: ' + n);
    toneMemo.key = ''; toneMemo.bg = ''; toneMemo.wash = '';
    syncTone(true);
  }
  label();
  syncBtn();

  surf.addEventListener('click', () => {
    R.dataset.theme = ORDER[(ORDER.indexOf(R.dataset.theme) + 1) % 3];
    store('sf-surface', R.dataset.theme);
    label();
    fit();
  });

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

  snowBtn.addEventListener('click', () => {
    on = !on;
    store('sf-snow', on ? 'on' : 'off');
    syncBtn();
    if (!on) clearLightPass();
    if (snow) { if (!on) { snow.clearFlash(); snow.wipe(); } }
    run();
  });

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
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(fit, 120); });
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
  reduce.addEventListener('change', () => { syncBtn(); if (reduce.matches) clearLightPass(); fit(); run(); });

  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  function start() {
    Promise.all([load('js/hexfield.min.js'), load('js/snowfall.min.js')]).then(() => {
      setupLatticeControls();
      snow = SnowfieldSnow(canvas, { color: '220,235,247', seed: 7 });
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
})();
