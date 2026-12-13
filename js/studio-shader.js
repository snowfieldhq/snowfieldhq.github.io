/* Snowfield Zero-CDN WebGL2/GLSL Architectural Satin-Sheen & Studio Light Shader
   Self-contained WebGL2 (#version 300 es) with automatic WebGL1 and static CSS fallback.
   Preserves fixed canonical grounds (#FAF9FC Light, #F5F2EB Paper, #0D0B12 Obsidian),
   pauses off-screen / on hidden tab, freezes cleanly under prefers-reduced-motion or snow=off,
   and supports deterministic ?t=N frame inspection via window.SnowfieldShader. */
(function () {
  const R = document.documentElement;
  const wb = document.getElementById('wb') || R;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const finePtr = matchMedia('(hover: hover) and (pointer: fine)');
  const params = new URLSearchParams(location.search);
  const forcedT = params.has('t') ? parseFloat(params.get('t')) : null;

  const VS_300 = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const FS_300 = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform float u_time;
uniform vec2  u_res;
uniform vec2  u_mouse;
uniform float u_theme;   // 0.0 = light, 1.0 = paper, 2.0 = dark
uniform float u_role;    // 0.0 = hero, 1.0 = focal panel

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.48;
  }
  return v;
}

float hexLine(vec2 p) {
  p *= 1.0;
  vec2 r = vec2(1.0, 1.7320508);
  vec2 h = r * 0.5;
  vec2 a = mod(p, r) - h;
  vec2 b = mod(p - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  float d = max(abs(gv.x), dot(abs(gv), normalize(r)));
  return smoothstep(0.465, 0.495, d);
}

void main() {
  vec2 uv = v_uv;
  float aspect = max(0.4, u_res.x / max(1.0, u_res.y));
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Slow architectural daylight drift across satin paint texture
  float t = u_time * 0.14;
  vec2 q = vec2(
    fbm(p * 1.45 + vec2(t * 0.35, -t * 0.22)),
    fbm(p * 1.45 + vec2(-t * 0.24 + 3.4, t * 0.28 + 1.8))
  );
  float warp = fbm(p * 1.65 + 1.35 * q + vec2(0.0, -t * 0.18));

  // Grazing satin paint-sheen highlight ribbon
  float sheen = pow(clamp(1.0 - abs(warp - 0.53) * 3.1, 0.0, 1.0), 2.1);

  // Subtle interactive studio raking light following desktop cursor
  vec2 mp = (u_mouse - 0.5) * vec2(aspect, 1.0);
  float mDist = length(p - mp);
  float spot = exp(-mDist * mDist * 3.2);

  // Whisper-faint hexagonal lattice micro-refraction strictly inside the sheen crest
  float hex = hexLine(p * (u_role > 0.5 ? 11.5 : 8.5) + q * 0.35) * (0.28 * sheen + 0.35 * spot);

  // Soft radial + edge feather so canvas melts seamlessly into fixed canonical ground
  vec2 edge = smoothstep(vec2(0.0), vec2(0.16, 0.22), uv) * smoothstep(vec2(0.0), vec2(0.16, 0.22), 1.0 - uv);
  float edgeMask = edge.x * edge.y;
  // Bias light gently toward upper-right studio window angle (keeps headline left side ultra crisp)
  float bias = mix(0.62, 1.0, smoothstep(0.05, 0.92, uv.x * 0.72 + (1.0 - uv.y) * 0.45));
  float mask = edgeMask * bias;

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  if (u_theme > 1.5) {
    // Obsidian (#0D0B12): deep studio velvet + Alpine Ice raking light + whisper rosewood rim
    vec3 ice = vec3(0.498, 0.761, 0.922);
    vec3 slate = vec3(0.118, 0.227, 0.373);
    vec3 rose = vec3(0.925, 0.482, 0.690);
    col = mix(slate, ice, clamp(sheen * 0.85 + spot * 0.42, 0.0, 1.0));
    col = mix(col, rose, clamp(smoothstep(0.66, 0.94, warp) * 0.26 + hex * 0.16, 0.0, 0.32));
    col += ice * hex * 0.34;
    alpha = mask * clamp(0.11 + sheen * 0.19 + spot * 0.12 + hex * 0.08, 0.0, 0.30);
  } else if (u_theme > 0.5) {
    // Paper (#F5F2EB): warm sunlit mineral satin + architectural slate-teal glaze
    vec3 warm = vec3(0.84, 0.76, 0.64);
    vec3 teal = vec3(0.114, 0.369, 0.525);
    col = mix(warm, teal, clamp(0.36 + sheen * 0.48 + spot * 0.25, 0.0, 1.0));
    col += vec3(0.98, 0.96, 0.91) * hex * 0.26;
    alpha = mask * clamp(0.065 + sheen * 0.115 + spot * 0.07 + hex * 0.045, 0.0, 0.185);
  } else {
    // Light (#FAF9FC): crisp gallery daylight + Alpine Ice architectural satin sheen
    vec3 ice = vec3(0.122, 0.400, 0.573);
    vec3 mist = vec3(0.498, 0.761, 0.922);
    vec3 navy = vec3(0.122, 0.227, 0.373);
    col = mix(mist, ice, clamp(sheen * 0.76 + spot * 0.32, 0.0, 1.0));
    col = mix(col, navy, clamp(hex * 0.38, 0.0, 0.34));
    alpha = mask * clamp(0.065 + sheen * 0.12 + spot * 0.075 + hex * 0.05, 0.0, 0.195);
  }

  // Anti-banding hash dither (keeps Obsidian gradients silky clean)
  float dither = (hash(gl_FragCoord.xy + fract(u_time)) - 0.5) / 255.0;
  col = clamp(col + dither, 0.0, 1.0);
  fragColor = vec4(col * alpha, alpha);
}`;

  const VS_100 = `precision highp float;
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

  const FS_100 = FS_300
    .replace('#version 300 es\n', '')
    .replace('in vec2 v_uv;\nout vec4 fragColor;', 'varying vec2 v_uv;')
    .replace('fragColor =', 'gl_FragColor =');

  function themeIdx() {
    const th = R.dataset.theme;
    return th === 'dark' ? 2.0 : th === 'paper' ? 1.0 : 0.0;
  }

  function motionAllowed() {
    if (forcedT !== null && Number.isFinite(forcedT)) return false;
    return !reduce.matches && wb.dataset.snow !== 'off';
  }

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  function createSurface(canvas) {
    const role = canvas.dataset.glRole === 'stage' ? 1.0 : 0.0;
    const opts = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'low-power', preserveDrawingBuffer: true };
    let gl = null;
    let isGl2 = false;
    try {
      gl = canvas.getContext('webgl2', opts);
      if (gl) isGl2 = true;
      else gl = canvas.getContext('webgl', opts) || canvas.getContext('experimental-webgl', opts);
    } catch { gl = null; }

    if (!gl) {
      canvas.classList.add('sf-studio-gl--fallback');
      return { canvas, webgl: false, render() {}, resize() {}, dispose() {} };
    }

    const vs = compile(gl, gl.VERTEX_SHADER, isGl2 ? VS_300 : VS_100);
    const fs = compile(gl, gl.FRAGMENT_SHADER, isGl2 ? FS_300 : FS_100);
    if (!vs || !fs) {
      canvas.classList.add('sf-studio-gl--fallback');
      return { canvas, webgl: false, render() {}, resize() {}, dispose() {} };
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      canvas.classList.add('sf-studio-gl--fallback');
      return { canvas, webgl: false, render() {}, resize() {}, dispose() {} };
    }

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const locPos = gl.getAttribLocation(prog, 'a_pos');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');
    const uTheme = gl.getUniformLocation(prog, 'u_theme');
    const uRole = gl.getUniformLocation(prog, 'u_role');

    gl.useProgram(prog);
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    let cw = 0, ch = 0, visible = true, frames = 0;
    let mx = 0.72, my = 0.68, tx = 0.72, ty = 0.68;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      // Render smooth atmospheric satin-sheen at capped internal resolution (GPU bilinear upscaled via CSS)
      // for effortless 60fps on iPhone Safari & zero main-thread pressure on software renderers.
      const scale = window.innerWidth <= 719 ? 0.5 : 0.55;
      const nw = Math.max(2, Math.min(640, Math.round(rect.width * scale)));
      const nh = Math.max(2, Math.min(360, Math.round(rect.height * scale)));
      if (nw !== cw || nh !== ch) {
        cw = nw; ch = nh;
        canvas.width = cw;
        canvas.height = ch;
        gl.viewport(0, 0, cw, ch);
      }
    }

    function render(t) {
      if (cw <= 2 || ch <= 2) resize();
      if (cw <= 2 || ch <= 2) return;
      mx += (tx - mx) * 0.06;
      my += (ty - my) * 0.06;
      gl.useProgram(prog);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTime, t);
      gl.uniform2f(uRes, cw, ch);
      gl.uniform2f(uMouse, mx, my);
      gl.uniform1f(uTheme, themeIdx());
      gl.uniform1f(uRole, role);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frames++;
    }

    if (finePtr.matches) {
      const host = canvas.closest('section, .ew-shell, .video-stage') || canvas.parentElement;
      if (host) {
        host.addEventListener('pointermove', e => {
          const r = canvas.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) return;
          tx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
          ty = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
        }, { passive: true });
        host.addEventListener('pointerleave', () => { tx = 0.72; ty = 0.68; }, { passive: true });
      }
    }

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        for (const e of es) visible = e.isIntersecting;
        schedule();
      }, { rootMargin: '120px 0px' });
      io.observe(canvas);
    }

    resize();
    canvas.dataset.glActive = isGl2 ? 'webgl2' : 'webgl1';
    return {
      canvas,
      webgl: isGl2 ? 'webgl2' : 'webgl1',
      isVisible: () => visible,
      frames: () => frames,
      resize,
      render,
      dispose() {
        try {
          gl.deleteBuffer(buf); gl.deleteProgram(prog); gl.deleteShader(vs); gl.deleteShader(fs);
          const ext = gl.getExtension('WEBGL_lose_context');
          if (ext) ext.loseContext();
        } catch {}
      }
    };
  }

  const surfaces = [];
  let raf = 0;
  let startMs = performance.now();
  let lastDraw = 0;

  function drawAll(t) {
    for (const s of surfaces) {
      if (s.webgl && (forcedT !== null || s.isVisible())) s.render(t);
    }
  }

  function loop(now) {
    raf = 0;
    if (document.hidden || !motionAllowed()) return;
    if (!surfaces.some(s => s.webgl && s.isVisible())) return;
    // Smooth atmospheric drift cadence (~30fps) for silky motion with minimal mobile GPU draw
    if (now - lastDraw >= 33) {
      lastDraw = now;
      drawAll((now - startMs) * 0.001 + 1.8);
    }
    raf = requestAnimationFrame(loop);
  }

  function schedule() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (!surfaces.length) return;
    if (forcedT !== null && Number.isFinite(forcedT)) {
      drawAll(forcedT);
      window.__sfShaderReady = true;
      return;
    }
    if (!motionAllowed()) {
      drawAll(1.8);
      return;
    }
    if (!document.hidden && surfaces.some(s => s.webgl && s.isVisible())) {
      raf = requestAnimationFrame(loop);
    }
  }

  function init() {
    document.querySelectorAll('canvas.sf-studio-gl').forEach(c => {
      if (c.dataset.glBound === '1') return;
      c.dataset.glBound = '1';
      surfaces.push(createSurface(c));
    });
    if (!surfaces.length) return;
    drawAll(forcedT !== null && Number.isFinite(forcedT) ? forcedT : 1.8);
    schedule();
  }

  let rzT = 0;
  addEventListener('resize', () => {
    clearTimeout(rzT);
    rzT = setTimeout(() => {
      surfaces.forEach(s => s.resize());
      drawAll(forcedT !== null && Number.isFinite(forcedT) ? forcedT : ((performance.now() - startMs) * 0.001 + 1.8));
    }, 120);
  });
  document.addEventListener('visibilitychange', schedule);
  reduce.addEventListener('change', schedule);

  const mo = new MutationObserver(() => {
    drawAll(forcedT !== null && Number.isFinite(forcedT) ? forcedT : ((performance.now() - startMs) * 0.001 + 1.8));
    schedule();
  });
  mo.observe(R, { attributes: true, attributeFilter: ['data-theme'] });
  if (wb && wb !== R) mo.observe(wb, { attributes: true, attributeFilter: ['data-snow'] });

  addEventListener('pagehide', () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    surfaces.forEach(s => s.dispose());
    surfaces.length = 0;
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.SnowfieldShader = {
    renderAt(t) {
      const val = Number.isFinite(Number(t)) ? Number(t) : 1.8;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      drawAll(val);
      return val;
    },
    sync: schedule,
    get state() {
      return {
        count: surfaces.length,
        backends: surfaces.map(s => s.webgl || 'fallback'),
        frames: surfaces.map(s => s.frames ? s.frames() : 0),
        theme: R.dataset.theme,
        motion: motionAllowed(),
        frozenT: forcedT
      };
    }
  };
})();
