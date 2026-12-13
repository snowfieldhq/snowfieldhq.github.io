/* Snowfield Zero-CDN Interactive Studio Specimens (WebGL2/GLSL + WebGL1 + CSS/Canvas Fallback)
   1. websites.html: Paint-Sheen & Raking-Daylight Specimen (Flat / Eggshell / Satin / Semi-Gloss)
   2. neighborhood-ads.html: Wet-Coat Displacement Before/After Exterior Reveal Slider
   3. how-it-works.html: Elevated WebGL2 Specular Hex-Field Depth Chamber (4-step launch chamber)
   Strictly respects prefers-reduced-motion, snow=off, theme switching (Light/Paper/Obsidian),
   IntersectionObserver off-screen pause, pagehide context disposal, and ?t=N static seek. */
(function () {
  const R = document.documentElement;
  const wb = document.getElementById('wb') || R;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const params = new URLSearchParams(location.search);
  const forcedT = params.has('t') ? parseFloat(params.get('t')) : null;
  const isReduced = () => reduce.matches || wb.dataset.snow === 'off';
  const themeIdx = () => R.dataset.theme === 'dark' ? 2.0 : R.dataset.theme === 'paper' ? 1.0 : 0.0;

  const instances = [];

  function initGL(canvas, vs300, fs300) {
    const opts = { alpha: true, antialias: true, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'low-power', preserveDrawingBuffer: true };
    let gl = null, isGl2 = false;
    try {
      gl = canvas.getContext('webgl2', opts);
      if (gl) isGl2 = true;
      else gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    } catch { gl = null; }
    if (!gl) return null;

    const vs100 = vs300
      .replace('#version 300 es\n', '')
      .replace(/\bin\s+vec2/g, 'attribute vec2')
      .replace(/\bout\s+vec2/g, 'varying vec2');
    const fs100 = fs300
      .replace('#version 300 es\n', '')
      .replace(/\bin\s+vec2/g, 'varying vec2')
      .replace(/out\s+vec4\s+fragColor;\n?/g, '')
      .replace(/\btexture\(/g, 'texture2D(')
      .replace(/fragColor\s*=/g, 'gl_FragColor =');

    const compile = (type, src) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
      return s;
    };
    const vs = compile(gl.VERTEX_SHADER, isGl2 ? vs300 : vs100);
    const fs = compile(gl.FRAGMENT_SHADER, isGl2 ? fs300 : fs100);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl.deleteProgram(prog); return null; }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.useProgram(prog);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return {
      gl, prog, isGl2,
      backend: isGl2 ? 'webgl2' : 'webgl1',
      dispose() {
        try {
          gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
          const ext = gl.getExtension('WEBGL_lose_context');
          if (ext) ext.loseContext();
        } catch {}
      }
    };
  }

  const VS_FULL = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  /* =========================================================================
     SPECIMEN 1: PAINT-SHEEN & RAKING-DAYLIGHT SPECIMEN (websites.html)
     ========================================================================= */
  const FS_SHEEN = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2  u_res;
uniform float u_time;
uniform float u_roughness;  // 0.88 Flat, 0.58 Eggshell, 0.34 Satin, 0.14 Semi-Gloss
uniform float u_angle;      // 0..1 raking daylight position
uniform vec3  u_paint;      // base architectural paint RGB

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.04; a *= 0.5; }
  return v;
}

float shakerHeight(vec2 uv) {
  // Architectural shaker cabinet door stile & rail bevel relief
  vec2 d = abs(uv - 0.5);
  float innerX = smoothstep(0.30, 0.335, d.x);
  float innerY = smoothstep(0.27, 0.315, d.y);
  float frame = max(innerX, innerY);
  // Subtle miter bead groove
  float bead = smoothstep(0.014, 0.0, abs(max(d.x - 0.312, d.y - 0.288)));
  return frame * 0.14 - bead * 0.03;
}

void main() {
  vec2 uv = v_uv;
  vec2 eps = vec2(2.0 / max(1.0, u_res.x), 2.0 / max(1.0, u_res.y));

  // Fine HVLP sprayed micro-texture + cabinet door relief gradient
  float h0 = shakerHeight(uv) + (fbm(uv * 28.0) - 0.5) * mix(0.008, 0.022, u_roughness);
  float hx = shakerHeight(uv + vec2(eps.x, 0.0)) + (fbm((uv + vec2(eps.x, 0.0)) * 28.0) - 0.5) * mix(0.008, 0.022, u_roughness);
  float hy = shakerHeight(uv + vec2(0.0, eps.y)) + (fbm((uv + vec2(0.0, eps.y)) * 28.0) - 0.5) * mix(0.008, 0.022, u_roughness);

  vec3 N = normalize(vec3((h0 - hx) * 14.0, (h0 - hy) * 14.0, 1.0));
  vec3 V = normalize(vec3(0.0, -0.08, 1.0));

  // Raking studio window light sweeping across panel
  float lx = mix(-0.95, 0.95, u_angle) + sin(u_time * 0.45) * 0.03;
  float ly = mix(0.65, 0.25, abs(u_angle - 0.5) * 1.4);
  vec3 L = normalize(vec3(lx - (uv.x - 0.5) * 0.9, ly - (uv.y - 0.5) * 0.7, mix(0.55, 0.36, abs(u_angle - 0.5))));
  vec3 H = normalize(L + V);

  float NdotL = max(dot(N, L), 0.0);
  float NdotH = max(dot(N, H), 0.0);

  // GGX-inspired sheen lobe controlled by roughness (Flat diffuses broadly, Semi-Gloss pops sharp)
  float specPow = mix(118.0, 7.0, clamp(u_roughness, 0.1, 0.95));
  float specGain = mix(0.82, 0.04, clamp(u_roughness, 0.1, 0.95));
  float spec = pow(NdotH, specPow) * specGain;

  // Grazing Fresnel sheen boost along cabinet rails
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0) * mix(0.32, 0.05, u_roughness);

  // Soft architectural window reflection band for Satin & Semi-Gloss
  float winBand = smoothstep(0.18, 0.0, abs((uv.x - mix(0.18, 0.82, u_angle)) + (uv.y - 0.5) * 0.35));
  float winSpec = winBand * mix(0.36, 0.02, u_roughness) * (0.45 + 0.55 * NdotL);

  vec3 ambient = u_paint * 0.52;
  vec3 diffuse = u_paint * (0.48 * NdotL + 0.08);
  vec3 lightTint = vec3(0.96, 0.98, 1.0);
  vec3 col = ambient + diffuse + lightTint * (spec + fres * 0.55 + winSpec);

  // Subtle recessed panel ambient occlusion
  float ao = 1.0 - smoothstep(0.025, 0.0, abs(max(abs(uv.x - 0.5) - 0.312, abs(uv.y - 0.5) - 0.288))) * 0.14;
  col *= ao;

  // Anti-banding dither
  col += (hash(gl_FragCoord.xy + fract(u_time)) - 0.5) / 255.0;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  function mountPaintSheen(host) {
    const cv = host.querySelector('canvas');
    const slider = host.querySelector('[data-sheen-angle]');
    const noteEl = host.querySelector('[data-sheen-note]');
    const glossEl = host.querySelector('[data-sheen-gloss]');
    if (!cv) return;

    const SHEENS = {
      flat:      { r: 0.88, gloss: '5% gloss',  note: 'Flat (5% gloss): hides drywall seams and roller lap marks on ceilings and low-traffic bedrooms.' },
      eggshell:  { r: 0.58, gloss: '18% gloss', note: 'Eggshell (18% gloss): soft low luster for living rooms, hallways, and furnished office walls.' },
      satin:     { r: 0.34, gloss: '35% gloss', note: 'Satin (35% gloss): washable architectural sheen for cedar siding, kitchens, and family rooms.' },
      semigloss: { r: 0.14, gloss: '65% gloss', note: 'Semi-Gloss (65% gloss): crisp hard-wearing finish for sprayed cabinet doors, trim, and baseboards.' },
    };
    const PAINTS = {
      alabaster: [0.91, 0.89, 0.85],
      navy:      [0.14, 0.24, 0.38],
      sage:      [0.37, 0.45, 0.41],
    };
    let curSheen = 'satin';
    let curPaint = 'navy';
    let angle = slider ? Number(slider.value) / 100 : 0.62;
    let targetAngle = angle;

    const ctx = initGL(cv, VS_FULL, FS_SHEEN);
    let uRes, uTime, uRough, uAngle, uPaint;
    if (ctx) {
      const { gl, prog } = ctx;
      uRes = gl.getUniformLocation(prog, 'u_res');
      uTime = gl.getUniformLocation(prog, 'u_time');
      uRough = gl.getUniformLocation(prog, 'u_roughness');
      uAngle = gl.getUniformLocation(prog, 'u_angle');
      uPaint = gl.getUniformLocation(prog, 'u_paint');
      cv.dataset.glActive = ctx.backend;
    } else {
      host.classList.add('is-css-fallback');
    }

    let cw = 0, ch = 0, visible = true, frames = 0;
    function resize() {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const nw = Math.max(2, Math.min(960, Math.round(r.width * dpr)));
      const nh = Math.max(2, Math.min(540, Math.round(r.height * dpr)));
      if (nw !== cw || nh !== ch) {
        cw = nw; ch = nh; cv.width = cw; cv.height = ch;
        if (ctx) ctx.gl.viewport(0, 0, cw, ch);
      }
    }
    function syncLabels() {
      const s = SHEENS[curSheen];
      const pct = Math.round(angle * 100);
      if (noteEl) noteEl.textContent = s.note;
      if (glossEl) glossEl.textContent = s.gloss + ' · ' + Math.round(15 + angle * 65) + '° light';
      if (slider) slider.style.setProperty('--pct', pct + '%');
      host.dataset.sheen = curSheen;
      host.dataset.paint = curPaint;
      host.style.setProperty('--sheen-angle', (angle * 100).toFixed(1) + '%');
    }
    function render(t) {
      if (!ctx) return;
      if (cw <= 2 || ch <= 2) resize();
      if (cw <= 2 || ch <= 2) return;
      angle += (targetAngle - angle) * (isReduced() ? 1.0 : 0.18);
      const { gl, prog } = ctx;
      const p = PAINTS[curPaint];
      gl.useProgram(prog);
      gl.uniform2f(uRes, cw, ch);
      gl.uniform1f(uTime, isReduced() ? 0.0 : t);
      gl.uniform1f(uRough, SHEENS[curSheen].r);
      gl.uniform1f(uAngle, angle);
      gl.uniform3f(uPaint, p[0], p[1], p[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frames++;
    }

    host.querySelectorAll('[data-sheen-pick]').forEach(b => b.addEventListener('click', () => {
      curSheen = SHEENS[b.dataset.sheenPick] ? b.dataset.sheenPick : 'satin';
      host.querySelectorAll('[data-sheen-pick]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      syncLabels(); render(1.5);
    }));
    host.querySelectorAll('[data-paint-pick]').forEach(b => b.addEventListener('click', () => {
      curPaint = PAINTS[b.dataset.paintPick] ? b.dataset.paintPick : 'navy';
      host.querySelectorAll('[data-paint-pick]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      syncLabels(); render(1.5);
    }));
    if (slider) {
      slider.addEventListener('input', () => {
        targetAngle = Number(slider.value) / 100;
        angle = targetAngle;
        syncLabels(); render(1.5);
      });
    }
    cv.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || isReduced()) return;
      const r = cv.getBoundingClientRect();
      if (r.width <= 0) return;
      targetAngle = Math.max(0.05, Math.min(0.95, (e.clientX - r.left) / r.width));
      if (slider) slider.value = String(Math.round(targetAngle * 100));
      syncLabels();
    }, { passive: true });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { for (const e of es) visible = e.isIntersecting; }, { rootMargin: '120px 0px' }).observe(host);
    }
    resize(); syncLabels(); render(1.5);
    instances.push({
      name: 'paint-sheen',
      backend: ctx ? ctx.backend : 'css-fallback',
      isVisible: () => visible,
      frames: () => frames,
      resize, render,
      dispose: () => ctx && ctx.dispose(),
    });
  }

  /* =========================================================================
     SPECIMEN 2: WET-COAT DISPLACEMENT BEFORE/AFTER REVEAL (neighborhood-ads.html)
     ========================================================================= */
  const FS_WETCOAT = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_before;
uniform sampler2D u_after;
uniform float u_split;
uniform float u_time;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), u.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), u.x), u.y);
}

void main() {
  vec2 uv = v_uv;
  // Subtle organic roller/brush wet-coat contour right on the transition seam
  float n = noise(vec2(uv.y * 14.0, u_time * 0.35 + u_split * 4.0)) - 0.5;
  float edgeX = u_split + n * 0.011;
  float dist = uv.x - edgeX;

  // Wet-coat meniscus refraction just behind the fresh paint line
  float wetBand = exp(-pow(dist / 0.022, 2.0));
  vec2 dispUv = clamp(uv + vec2(n * 0.008 * wetBand, 0.004 * wetBand), vec2(0.001), vec2(0.999));

  vec3 colBefore = texture(u_before, uv).rgb;
  vec3 colAfter  = texture(u_after, dispUv).rgb;

  float mask = smoothstep(0.009, -0.009, dist);
  vec3 col = mix(colBefore, colAfter, mask);

  // Crisp satin sheen glint along the freshly rolled wet lip
  float lip = exp(-pow((dist + 0.004) / 0.009, 2.0));
  col += vec3(0.76, 0.89, 0.98) * lip * 0.24;

  // Hairline precision vertical guide
  float line = smoothstep(0.0032, 0.0008, abs(uv.x - u_split));
  col = mix(col, vec3(0.98, 0.98, 0.99), line * 0.85);

  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  function mountWetCoat(host) {
    const cv = host.querySelector('canvas');
    const slider = host.querySelector('[data-wipe-slider]');
    const handle = host.querySelector('.wc-handle');
    const afterImg = host.querySelector('.wc-after-fb');
    const beforeImg = host.querySelector('.wc-before-fb');
    const pctEl = host.querySelector('[data-wipe-pct]');
    if (!cv || !slider) return;

    let split = Number(slider.value) / 100;
    let targetSplit = split;
    let texReady = 0;

    const ctx = initGL(cv, VS_FULL, FS_WETCOAT);
    let uBefore, uAfter, uSplit, uTime, tBefore, tAfter;

    function loadTex(gl, unit, src) {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([30, 42, 60, 255]));
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        try {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
          texReady++;
          if (texReady >= 2) {
            host.classList.add('is-gl-ready');
            render(1.2);
          }
        } catch {}
      };
      img.src = src;
      return tex;
    }

    if (ctx && beforeImg && afterImg) {
      const { gl, prog } = ctx;
      uBefore = gl.getUniformLocation(prog, 'u_before');
      uAfter = gl.getUniformLocation(prog, 'u_after');
      uSplit = gl.getUniformLocation(prog, 'u_split');
      uTime = gl.getUniformLocation(prog, 'u_time');
      tBefore = loadTex(gl, 0, beforeImg.getAttribute('src'));
      tAfter = loadTex(gl, 1, afterImg.getAttribute('src'));
      cv.dataset.glActive = ctx.backend;
    } else {
      host.classList.add('is-css-fallback');
    }

    let cw = 0, ch = 0, visible = true, frames = 0;
    function resize() {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const nw = Math.max(2, Math.min(900, Math.round(r.width * dpr)));
      const nh = Math.max(2, Math.min(900, Math.round(r.height * dpr)));
      if (nw !== cw || nh !== ch) {
        cw = nw; ch = nh; cv.width = cw; cv.height = ch;
        if (ctx) ctx.gl.viewport(0, 0, cw, ch);
      }
    }
    function syncFallback() {
      const pct = Math.round(split * 100);
      host.style.setProperty('--wc-split', (split * 100).toFixed(2) + '%');
      if (slider) slider.style.setProperty('--pct', pct + '%');
      if (handle) handle.style.left = (split * 100).toFixed(2) + '%';
      if (pctEl) pctEl.textContent = pct + '% fresh coat';
      host.classList.toggle('is-reduced', isReduced());
    }
    function render(t) {
      split += (targetSplit - split) * (isReduced() ? 1.0 : 0.25);
      syncFallback();
      if (!ctx || texReady < 2 || isReduced()) return;
      if (cw <= 2 || ch <= 2) resize();
      if (cw <= 2 || ch <= 2) return;
      const { gl, prog } = ctx;
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tBefore); gl.uniform1i(uBefore, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tAfter);  gl.uniform1i(uAfter, 1);
      gl.uniform1f(uSplit, split);
      gl.uniform1f(uTime, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frames++;
    }

    slider.addEventListener('input', () => {
      targetSplit = Math.max(0.04, Math.min(0.96, Number(slider.value) / 100));
      split = targetSplit;
      render(1.2);
    });

    const stage = host.querySelector('.wc-stage');
    if (stage) {
      let dragging = false;
      const setFromClientX = x => {
        const r = stage.getBoundingClientRect();
        if (r.width <= 0) return;
        const u = Math.max(0.04, Math.min(0.96, (x - r.left) / r.width));
        targetSplit = u;
        split = u;
        slider.value = String(Math.round(u * 100));
        render(1.2);
      };
      stage.addEventListener('pointerdown', e => { dragging = true; try { stage.setPointerCapture(e.pointerId); } catch {} setFromClientX(e.clientX); });
      stage.addEventListener('pointermove', e => { if (dragging) setFromClientX(e.clientX); });
      stage.addEventListener('pointerup', () => { dragging = false; });
      stage.addEventListener('pointercancel', () => { dragging = false; });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { for (const e of es) visible = e.isIntersecting; }, { rootMargin: '120px 0px' }).observe(host);
    }
    resize(); syncFallback();
    instances.push({
      name: 'wet-coat',
      backend: ctx ? ctx.backend : 'css-fallback',
      isVisible: () => visible,
      frames: () => frames,
      resize, render,
      dispose: () => {
        if (ctx) {
          try { if (tBefore) ctx.gl.deleteTexture(tBefore); if (tAfter) ctx.gl.deleteTexture(tAfter); } catch {}
          ctx.dispose();
        }
      },
    });
  }

  /* =========================================================================
     SPECIMEN 3: ELEVATED WEBGL2 SPECULAR HEX-FIELD DEPTH CHAMBER (how-it-works.html)
     ========================================================================= */
  const FS_CHAMBER = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2  u_res;
uniform float u_time;
uniform float u_step;   // 0..3 continuous launch stage
uniform float u_theme;  // 0 light, 1 paper, 2 dark

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }

float sdHex(vec2 p, float r) {
  // Pointy-top Snowfield hexagon SDF
  const vec3 k = vec3(-0.866025404, 0.5, 0.577350269);
  p = abs(p.yx);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Canonical surface base
  vec3 bg = u_theme > 1.5 ? vec3(0.062, 0.058, 0.094) : (u_theme > 0.5 ? vec3(0.925, 0.908, 0.875) : vec3(0.945, 0.938, 0.968));
  vec3 ice = u_theme > 1.5 ? vec3(0.498, 0.761, 0.922) : vec3(0.122, 0.400, 0.573);
  vec3 pink = vec3(0.894, 0.0, 0.522); // Single focal #E40085 Snowfield crystal
  vec3 ink = u_theme > 1.5 ? vec3(0.96, 0.96, 0.99) : vec3(0.08, 0.07, 0.12);

  // Subtle volumetric chamber depth aura
  float aura = exp(-dot(p, p) * 2.4);
  vec3 col = mix(bg, bg + ice * (u_theme > 1.5 ? 0.14 : -0.05), aura * 0.65);

  // 7-cell Snowfield lattice cluster (1 central focal cell + 6 ring nodes in exact pointy-top pitch)
  vec2 centers[7];
  centers[0] = vec2(-0.56, 0.0);    // Step 1: 15-Min Call (gate entry)
  centers[1] = vec2(-0.19, 0.21);   // Step 2a: Written Quote
  centers[2] = vec2(-0.19, -0.21);  // Step 2b: Client Login
  centers[3] = vec2(0.19, 0.21);    // Step 3a: Site & CRM Build
  centers[4] = vec2(0.19, -0.21);   // Step 3b: Call Test Line
  centers[5] = vec2(0.56, 0.0);     // Step 4: Live Launch Gate
  centers[6] = vec2(0.0, 0.0);      // Core Snowfield focal R1301 crystal

  // Optical waveguide corridors connecting stages cleanly (zero crossing over cells)
  float wg = 0.0;
  float pulse = 0.0;
  float lineDist1 = abs(p.y) + step(0.56, abs(p.x)) * 10.0;
  wg += smoothstep(0.007, 0.002, lineDist1) * 0.28;
  float travelX = mix(-0.56, 0.56, clamp(u_step / 3.0, 0.0, 1.0));
  pulse += smoothstep(0.012, 0.002, abs(p.y)) * exp(-pow((p.x - travelX) / 0.14, 2.0));

  col = mix(col, ice, clamp(wg * 0.5 + pulse * 0.72, 0.0, 0.85));

  // Render 7 specular beveled hexagonal cells
  for (int i = 0; i < 7; i++) {
    vec2 cp = p - centers[i];
    float isCore = (i == 6) ? 1.0 : 0.0;
    float r = isCore > 0.5 ? 0.145 : 0.115;
    float d = sdHex(cp, r);
    float dInner = sdHex(cp, r * 0.56);

    // Stage activation progression
    float stageIdx = (i == 0) ? 0.0 : (i <= 2 ? 1.0 : (i <= 4 ? 2.0 : 3.0));
    float lit = isCore > 0.5 ? (0.45 + 0.55 * smoothstep(2.2, 3.0, u_step)) : smoothstep(stageIdx - 0.45, stageIdx + 0.1, u_step);

    // Faceted 3D lighting across the 3 crystallographic hex sectors
    float ang = atan(cp.y, cp.x);
    float facet = ang > 0.52 ? 1.18 : (ang < -1.57 ? 0.82 : 0.96);
    float sheen = exp(-pow((cp.x * 0.7 + cp.y * 0.7 - sin(u_time * 0.75 + float(i)) * 0.18) / 0.08, 2.0)) * 0.25 * lit;

    vec3 cellCol = isCore > 0.5 ? mix(ice, pink, smoothstep(0.0, 3.0, u_step) * 0.92 + 0.08) : ice;
    float fillMask = smoothstep(0.006, -0.004, d);
    float rimMask = smoothstep(0.009, 0.001, abs(d));
    float cubeMask = smoothstep(0.005, -0.003, dInner);

    vec3 body = mix(bg, cellCol * facet, (0.14 + 0.58 * lit));
    body += vec3(1.0) * sheen;
    col = mix(col, body, fillMask * 0.92);
    col = mix(col, mix(cellCol, ink, 0.25), rimMask * (0.35 + 0.65 * lit));
    // Inner R1301 cube glint
    vec3 cubeTone = isCore > 0.5 ? mix(vec3(0.98), pink, 0.22) : mix(bg, ink, 0.20 + 0.35 * lit);
    col = mix(col, cubeTone, cubeMask * (0.30 + 0.55 * lit));
  }

  col += (hash(gl_FragCoord.xy + fract(u_time)) - 0.5) / 255.0;
  fragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

  function mountHexChamber(host) {
    const cv = host.querySelector('canvas');
    const statusEl = host.querySelector('[data-hc-status]');
    const playBtn = host.querySelector('[data-hc-toggle]');
    const replayBtn = host.querySelector('[data-hc-replay]');
    const stepBtns = [...host.querySelectorAll('[data-hc-step]')];
    if (!cv) return;

    const STAGES = [
      'Stage 1 of 4: 15-minute phone call to map your services, crews, equipment, and target neighborhoods.',
      'Stage 2 of 4: One written quote and your client login showing every setup fee and outside cost.',
      'Stage 3 of 4: We build your site, missed-call line, and CRM. You review and call the test line first.',
      'Stage 4 of 4: Nothing goes live without your written OK. Then your site, phone line, and CRM launch.'
    ];

    let stepVal = 3.0;
    let targetStep = 3.0;
    let playing = false;
    let playStart = 0;

    const ctx = initGL(cv, VS_FULL, FS_CHAMBER);
    let uRes, uTime, uStep, uTheme;
    if (ctx) {
      const { gl, prog } = ctx;
      uRes = gl.getUniformLocation(prog, 'u_res');
      uTime = gl.getUniformLocation(prog, 'u_time');
      uStep = gl.getUniformLocation(prog, 'u_step');
      uTheme = gl.getUniformLocation(prog, 'u_theme');
      cv.dataset.glActive = ctx.backend;
      host.classList.add('is-gl-ready');
    } else {
      host.classList.add('is-css-fallback');
    }

    let cw = 0, ch = 0, visible = true, frames = 0;
    function resize() {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const nw = Math.max(2, Math.min(960, Math.round(r.width * dpr)));
      const nh = Math.max(2, Math.min(480, Math.round(r.height * dpr)));
      if (nw !== cw || nh !== ch) {
        cw = nw; ch = nh; cv.width = cw; cv.height = ch;
        if (ctx) ctx.gl.viewport(0, 0, cw, ch);
      }
    }
    function syncUI(idx) {
      const k = Math.max(0, Math.min(3, Math.round(idx)));
      stepBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
      if (statusEl) statusEl.textContent = STAGES[k];
      if (playBtn) {
        playBtn.setAttribute('aria-pressed', String(playing));
        playBtn.textContent = playing ? 'Pause' : 'Play';
      }
      host.dataset.stage = String(k);
    }
    function render(t) {
      if (playing && !isReduced()) {
        const u = Math.min(1, (t - playStart) / 6.0);
        stepVal = u * 3.0;
        targetStep = stepVal;
        syncUI(Math.floor(Math.min(3, stepVal + 0.15)));
        if (u >= 1) { playing = false; syncUI(3); }
      } else {
        stepVal += (targetStep - stepVal) * (isReduced() ? 1.0 : 0.14);
      }
      if (!ctx) return;
      if (cw <= 2 || ch <= 2) resize();
      if (cw <= 2 || ch <= 2) return;
      const { gl, prog } = ctx;
      gl.useProgram(prog);
      gl.uniform2f(uRes, cw, ch);
      gl.uniform1f(uTime, isReduced() ? 0.0 : t);
      gl.uniform1f(uStep, stepVal);
      gl.uniform1f(uTheme, themeIdx());
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frames++;
    }

    stepBtns.forEach((b, i) => b.addEventListener('click', () => {
      playing = false;
      targetStep = i;
      if (isReduced()) stepVal = i;
      syncUI(i);
      render(1.5);
    }));
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        if (isReduced()) { targetStep = (Math.round(targetStep) + 1) % 4; stepVal = targetStep; syncUI(targetStep); render(1.5); return; }
        playing = !playing;
        if (playing) {
          if (stepVal >= 2.95) stepVal = 0;
          playStart = ((performance.now() - startMs) * 0.001) - (stepVal / 3.0) * 6.0;
        }
        syncUI(stepVal);
      });
    }
    if (replayBtn) {
      replayBtn.addEventListener('click', () => {
        if (isReduced()) { stepVal = 3.0; targetStep = 3.0; syncUI(3); render(1.5); return; }
        stepVal = 0; targetStep = 0; playing = true;
        playStart = (performance.now() - startMs) * 0.001;
        syncUI(0);
      });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(es => { for (const e of es) visible = e.isIntersecting; }, { rootMargin: '120px 0px' }).observe(host);
    }
    resize(); syncUI(3); render(1.5);
    instances.push({
      name: 'hex-chamber',
      backend: ctx ? ctx.backend : 'css-fallback',
      isVisible: () => visible,
      frames: () => frames,
      resize, render,
      dispose: () => ctx && ctx.dispose(),
    });
  }

  let raf = 0, lastDraw = 0;
  const startMs = performance.now();

  function drawAll(t) {
    for (const inst of instances) {
      if (forcedT !== null || inst.isVisible()) inst.render(t);
    }
  }
  function loop(now) {
    raf = 0;
    if (document.hidden || (forcedT !== null && Number.isFinite(forcedT))) return;
    if (now - lastDraw >= 32) {
      lastDraw = now;
      drawAll((now - startMs) * 0.001 + 1.2);
    }
    if (instances.length && !isReduced()) raf = requestAnimationFrame(loop);
  }
  function schedule() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!instances.length) return;
    if (forcedT !== null && Number.isFinite(forcedT)) { drawAll(forcedT); return; }
    drawAll((performance.now() - startMs) * 0.001 + 1.2);
    if (!document.hidden && !isReduced()) raf = requestAnimationFrame(loop);
  }

  function init() {
    document.querySelectorAll('[data-specimen="paint-sheen"]').forEach(mountPaintSheen);
    document.querySelectorAll('[data-specimen="wet-coat"]').forEach(mountWetCoat);
    document.querySelectorAll('[data-specimen="hex-chamber"]').forEach(mountHexChamber);
    schedule();
  }

  let rzT = 0;
  addEventListener('resize', () => { clearTimeout(rzT); rzT = setTimeout(() => { instances.forEach(i => i.resize()); schedule(); }, 120); });
  document.addEventListener('visibilitychange', schedule);
  reduce.addEventListener('change', schedule);
  new MutationObserver(schedule).observe(R, { attributes: true, attributeFilter: ['data-theme'] });
  if (wb && wb !== R) new MutationObserver(schedule).observe(wb, { attributes: true, attributeFilter: ['data-snow'] });
  addEventListener('pagehide', () => { if (raf) cancelAnimationFrame(raf); instances.forEach(i => i.dispose()); instances.length = 0; });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.SnowfieldSpecimens = {
    renderAt(t) { drawAll(Number.isFinite(Number(t)) ? Number(t) : 1.5); },
    get state() {
      return instances.map(i => ({ name: i.name, backend: i.backend, frames: i.frames(), visible: i.isVisible() }));
    }
  };
})();
