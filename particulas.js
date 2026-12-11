/* Toro de partículas EBAT (WebGL 2) — adaptado para a capa da landing page.
   Uso: const parar = ebatTorus(stage, canvasGl, canvasGlow); parar() desliga. */
function ebatTorus(stage, cv, gc, opt) {
  // opt.transp: canvas transparente (para usar dentro de elementos animados, sem mix-blend-mode)
  // opt.n: número de partículas (para toros secundários, mais leves)
  opt = opt || {};
  const gx = gc.getContext('2d');
  const gl = cv.getContext('webgl2', opt.transp ? { antialias: false, alpha: true, premultipliedAlpha: true } : { antialias: false, alpha: false, premultipliedAlpha: false });
  if (!gl) return null;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const W0 = stage.clientWidth || 560, H0 = stage.clientHeight || 600;
  const S0 = Math.min(W0, H0) * 0.27;
  // mesma densidade de partículas por pixel do original em tela cheia
  const N = opt.n || Math.max(350000, Math.min(1560000, Math.round(1560000 * (S0 / 250) * (S0 / 250))));

  // ---------- partículas (estado inicial) ----------
  const stat = new Float32Array(N * 5);
  const dyn = new Float32Array(N * 6);
  const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
  for (let i = 0; i < N; i++) {
    const u0 = Math.random() * Math.PI * 2, ang = Math.random() * Math.PI * 2;
    const rr = Math.random() < 0.985 ? Math.abs(0.37 * Math.sqrt(Math.random()) + gauss() * 0.03) : 0.38 + Math.random() * 0.16;
    const s = i * 5, d = i * 6;
    stat[s] = Math.cos(ang) * rr;
    stat[s + 1] = Math.sin(ang) * rr;
    stat[s + 2] = (0.05 + Math.random() * 0.07) * (1 - Math.min(rr, 1) * 0.5);
    stat[s + 3] = 0.55 + Math.random() * 0.9;
    stat[s + 4] = 0.7 + Math.random() * 0.8;
    dyn[d] = Math.cos(u0); dyn[d + 1] = Math.sin(u0);
  }

  // ---------- shaders ----------
  const HOME = `
  uniform mat3 uM; uniform vec2 uCenter; uniform float uS; uniform float uD;
  vec3 homeOf(vec2 cs, float a, float b, out float s){
    vec3 p = uM * vec3((1.0 + a) * cs.x, (1.0 + a) * cs.y, b);
    s = uD / (uD + p.z);
    return p;
  }`;
  const updVS = `#version 300 es
  in vec2 iCS; in vec2 iOff; in vec2 iVel;
  in float aA; in float aB; in float aSp; in float aRn;
  ${HOME}
  uniform float uDt; uniform float uK; uniform vec2 uMouse; uniform vec2 uMouseV;
  uniform float uOn; uniform float uRad; uniform float uSpring; uniform float uDamp;
  out vec2 oCS; out vec2 oOff; out vec2 oVel;
  void main(){
    float th = -aSp * uDt;
    vec2 cs = vec2(iCS.x - th * iCS.y, iCS.y + th * iCS.x);
    cs *= 1.5 - 0.5 * dot(cs, cs);
    float s; vec3 p = homeOf(cs, aA, aB, s);
    vec2 h = uCenter + vec2(p.x, -p.y) * s * uS;
    vec2 v = iVel, o = iOff;
    if (uOn > 0.002) {
      vec2 e = h + o - uMouse; float d = length(e) + 0.001;
      if (d < uRad) {
        float f = 1.0 - d / uRad; f = f * f * uOn * aRn * uK;
        vec2 n = e / d;
        v += (n * 0.6 + vec2(-n.y, n.x) * 0.22) * f + uMouseV * f * 0.025;
      }
    }
    v -= o * uSpring; v *= uDamp; o += v * uK;
    oCS = cs; oOff = o; oVel = v;
  }`;
  const updFS = `#version 300 es
  precision mediump float; out vec4 c; void main(){ c = vec4(0.0); }`;
  const drwVS = `#version 300 es
  in vec2 iCS; in vec2 iOff; in float aA; in float aB; in float aSz;
  ${HOME}
  uniform vec2 uRes; uniform float uDpr;
  out vec3 vCol; out float vA;
  vec3 grad(float t){
    vec3 c0=vec3(.10,.64,.93), c1=vec3(.22,.40,.92), c2=vec3(.48,.15,.95),
         c3=vec3(.80,.14,.92), c4=vec3(.96,.18,.68), c5=vec3(.98,.12,.24), c6=vec3(1.,.22,.14);
    t = clamp(t, 0., 1.) * 6.;
    if (t < 1.) return mix(c0, c1, t);
    if (t < 2.) return mix(c1, c2, t - 1.);
    if (t < 3.) return mix(c2, c3, t - 2.);
    if (t < 4.) return mix(c3, c4, t - 3.);
    if (t < 5.) return mix(c4, c5, t - 4.);
    return mix(c5, c6, t - 5.);
  }
  void main(){
    float s; vec3 p = homeOf(iCS, aA, aB, s);
    vec2 h = uCenter + vec2(p.x, -p.y) * s * uS;
    vec2 pos = h + iOff;
    float disp = min(1.0, length(iOff) / (uS * 0.5));
    float depth = clamp((s - 0.75) * 1.6, 0.0, 1.0);
    vec2 q = pos / uRes * 2.0 - 1.0;
    gl_Position = vec4(q.x, -q.y, 0.0, 1.0);
    gl_PointSize = uDpr * aSz * (2.3 + depth * 1.2 + disp * 0.5);
    vCol = grad(0.48 - p.y * s * 0.44 + p.x * s * 0.18);
    vA = (0.021 + 0.012 * depth) * (1.0 + disp * 5.0);
  }`;
  const drwFS = `#version 300 es
  precision mediump float;
  in vec3 vCol; in float vA; out vec4 c;
  void main(){
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    ${opt.transp ? 'c = vec4(vCol * a * vA, a * vA);' : 'c = vec4(vCol * a * vA, 1.0);'}
  }`;

  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
  const mk = (v, f, tf) => {
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f));
    if (tf) gl.transformFeedbackVaryings(p, tf, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    return p;
  };
  const upd = mk(updVS, updFS, ['oCS', 'oOff', 'oVel']);
  const drw = mk(drwVS, drwFS);

  // ---------- buffers ----------
  const sBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sBuf); gl.bufferData(gl.ARRAY_BUFFER, stat, gl.STATIC_DRAW);
  const dBuf = [gl.createBuffer(), gl.createBuffer()];
  for (const b of dBuf) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, dyn, gl.DYNAMIC_COPY); }
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  const bindAttr = (prog, buf, name, size, stride, off) => {
    const l = gl.getAttribLocation(prog, name); if (l < 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, off * 4);
  };
  const vao = (prog, src, withVel) => {
    const v = gl.createVertexArray(); gl.bindVertexArray(v);
    bindAttr(prog, src, 'iCS', 2, 6, 0);
    bindAttr(prog, src, 'iOff', 2, 6, 2);
    if (withVel) bindAttr(prog, src, 'iVel', 2, 6, 4);
    bindAttr(prog, sBuf, 'aA', 1, 5, 0);
    bindAttr(prog, sBuf, 'aB', 1, 5, 1);
    bindAttr(prog, sBuf, 'aSp', 1, 5, 2);
    bindAttr(prog, sBuf, 'aRn', 1, 5, 3);
    bindAttr(prog, sBuf, 'aSz', 1, 5, 4);
    gl.bindVertexArray(null);
    return v;
  };
  const updVao = [vao(upd, dBuf[0], true), vao(upd, dBuf[1], true)];
  const drwVao = [vao(drw, dBuf[0], false), vao(drw, dBuf[1], false)];
  const tfo = gl.createTransformFeedback();

  const U = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
  const uu = U(upd, ['uM', 'uCenter', 'uS', 'uD', 'uDt', 'uK', 'uMouse', 'uMouseV', 'uOn', 'uRad', 'uSpring', 'uDamp']);
  const ud = U(drw, ['uM', 'uCenter', 'uS', 'uD', 'uRes', 'uDpr']);

  gl.blendFunc(gl.ONE, gl.ONE);
  // fundo preto: com mix-blend-mode screen ele some e deixa ver o fundo da capa
  gl.clearColor(0, 0, 0, opt.transp ? 0 : 1);

  // ---------- tamanho ----------
  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = stage.clientWidth || W0; H = stage.clientHeight || H0;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    gc.width = Math.max(1, Math.round(W / 4)); gc.height = Math.max(1, Math.round(H / 4));
    gl.viewport(0, 0, cv.width, cv.height);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(stage);
  resize();

  // ---------- ponteiro ----------
  // mouse: passar dispersa, arrastar gira; toque: 1 dedo dispersa, 2 dedos giram
  const m = { x: -9999, y: -9999, sx: -9999, sy: -9999, vx: 0, vy: 0, on: 0, target: 0 };
  const move = (x, y) => {
    const r = stage.getBoundingClientRect();
    m.x = (x - r.left) * (W / (r.width || W)); m.y = (y - r.top) * (H / (r.height || H)); m.target = 1;
    if (m.sx < -999) { m.sx = m.x; m.sy = m.y; }
  };
  // Ajustes do giro (fáceis de mexer):
  //  ACEL / ACEL_MAX: aceleração ao arrastar (quanto mais rápido o arrasto, um pouco mais o toro gira)
  //  VOLTA: velocidade com que o toro volta à posição inicial (0 a 1; maior = mais rápido)
  //  LONGE: distância do mouse ao centro do toro, em raios, a partir da qual ele volta
  const ACEL = 0.025, ACEL_MAX = 0.8, VOLTA = 0.045, LONGE = 1.75;
  const HOME_YAW = -2.1044, HOME_PITCH = 2.2718;
  const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
  const rot = { yaw: HOME_YAW, pitch: HOME_PITCH, vy: 0, vp: 0, drag: false, lx: 0, ly: 0 };
  const touches = new Map();
  const mid = () => { let x = 0, y = 0; for (const t of touches.values()) { x += t.x; y += t.y; } return { x: x / touches.size, y: y / touches.size }; };
  const turn = (x, y) => {
    const dx = x - rot.lx, dy = y - rot.ly;
    rot.lx = x; rot.ly = y;
    const gain = 1 + Math.min(Math.hypot(dx, dy) * ACEL, ACEL_MAX);
    const ny = dx * 0.0025 * gain, np = dy * 0.0025 * gain;
    rot.vy = rot.vy * 0.7 + ny * 0.3; rot.vp = rot.vp * 0.7 + np * 0.3;
    rot.yaw += ny; rot.pitch += np;
  };
  const startDrag = (x, y) => { rot.drag = true; rot.lx = x; rot.ly = y; rot.vy = rot.vp = 0; stage.style.cursor = 'grabbing'; };
  const stopDrag = () => { rot.drag = false; stage.style.cursor = 'grab'; };

  const onDown = (e) => {
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    if (e.pointerType === 'mouse') { move(e.clientX, e.clientY); startDrag(e.clientX, e.clientY); return; }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2) { m.target = 0; const c = mid(); startDrag(c.x, c.y); }
    else move(e.clientX, e.clientY);
  };
  const onMove = (e) => {
    if (e.pointerType === 'mouse') { move(e.clientX, e.clientY); if (rot.drag) turn(e.clientX, e.clientY); return; }
    if (!touches.has(e.pointerId)) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size >= 2) { if (rot.drag) { const c = mid(); turn(c.x, c.y); } }
    else move(e.clientX, e.clientY);
  };
  const onUp = (e) => {
    if (e.pointerType === 'mouse') {
      stopDrag();
      const r = stage.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) m.target = 0;
      return;
    }
    touches.delete(e.pointerId);
    if (touches.size < 2) stopDrag();
    if (touches.size === 0) m.target = 0;
    else if (touches.size === 1) { const t = [...touches.values()][0]; move(t.x, t.y); }
  };
  const onLeave = (e) => { if (e.pointerType === 'mouse' && !rot.drag) m.target = 0; };
  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('pointerleave', onLeave);

  // só anima enquanto a capa está visível
  let visible = true;
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; }) : null;
  if (io) io.observe(stage);

  // ---------- loop ----------
  const M = new Float32Array(9);
  let last = performance.now(), time = 0, cur = 0, raf = 0, dead = false;
  const frame = (now) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!visible) return;
    const k = dt * 60;
    time += dt * (reduce ? 0.3 : 1);

    const px = m.sx, py = m.sy;
    m.sx += (m.x - m.sx) * Math.min(1, 0.25 * k);
    m.sy += (m.y - m.sy) * Math.min(1, 0.25 * k);
    m.vx = Math.max(-40, Math.min(40, (m.sx - px) / Math.max(k, 0.001)));
    m.vy = Math.max(-40, Math.min(40, (m.sy - py) / Math.max(k, 0.001)));
    m.on += (m.target - m.on) * Math.min(1, 0.08 * k);

    const S = Math.min(W, H) * 0.27;
    const cxs = W * 0.5, cys = H * 0.5;
    if (!rot.drag) {
      const longe = m.target === 0 || Math.hypot(m.x - cxs, m.y - cys) > S * LONGE;
      if (longe) {
        // mouse longe do toro: volta suave à posição inicial, pelo caminho mais curto
        const f = 1 - Math.pow(1 - VOLTA, k);
        rot.yaw += wrap(HOME_YAW - rot.yaw) * f;
        rot.pitch += wrap(HOME_PITCH - rot.pitch) * f;
        rot.vy = rot.vp = 0;
      } else {
        rot.yaw += rot.vy * k; rot.pitch += rot.vp * k;
        const fr = Math.pow(0.9, k); rot.vy *= fr; rot.vp *= fr;
      }
    }
    const rx = 0.52 + Math.sin(time * 0.23) * 0.07 + rot.pitch;
    const ry = -0.26 + Math.sin(time * 0.17) * 0.08 + rot.yaw;
    const rz = -0.22 + Math.sin(time * 0.11) * 0.05;
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const R = (x0, y0, z0) => {
      const y1 = y0 * cx - z0 * sx, z1 = y0 * sx + z0 * cx;
      const x2 = x0 * cy + z1 * sy, z2 = -x0 * sy + z1 * cy;
      return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
    };
    M.set([...R(1, 0, 0), ...R(0, 1, 0), ...R(0, 0, 1)]);
    // física
    gl.useProgram(upd);
    gl.uniformMatrix3fv(uu.uM, false, M);
    gl.uniform2f(uu.uCenter, cxs, cys); gl.uniform1f(uu.uS, S); gl.uniform1f(uu.uD, 3.4);
    gl.uniform1f(uu.uDt, dt); gl.uniform1f(uu.uK, k);
    gl.uniform2f(uu.uMouse, m.sx, m.sy); gl.uniform2f(uu.uMouseV, m.vx, m.vy);
    gl.uniform1f(uu.uOn, m.on); gl.uniform1f(uu.uRad, S * 0.62);
    gl.uniform1f(uu.uSpring, 0.010 * k); gl.uniform1f(uu.uDamp, Math.pow(0.92, k));
    gl.bindVertexArray(updVao[cur]);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tfo);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, dBuf[1 - cur]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, N);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    cur = 1 - cur;

    // desenho
    gl.useProgram(drw);
    gl.uniformMatrix3fv(ud.uM, false, M);
    gl.uniform2f(ud.uCenter, cxs, cys); gl.uniform1f(ud.uS, S); gl.uniform1f(ud.uD, 3.4);
    gl.uniform2f(ud.uRes, W, H); gl.uniform1f(ud.uDpr, dpr);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(drwVao[cur]);
    gl.drawArrays(gl.POINTS, 0, N);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);

    gx.clearRect(0, 0, gc.width, gc.height);
    gx.drawImage(cv, 0, 0, gc.width, gc.height);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    if (io) io.disconnect();
    stage.removeEventListener('pointerdown', onDown);
    stage.removeEventListener('pointermove', onMove);
    stage.removeEventListener('pointerup', onUp);
    stage.removeEventListener('pointercancel', onUp);
    stage.removeEventListener('pointerleave', onLeave);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  };
}


/* Nuvem de partículas EBAT (WebGL 2) — mesmo visual do toro (pontos macios, soma de luz, mesmo degradê),
   mas leve: a posição de cada partícula é calculada no shader, sem física.
   Uso: const parar = ebatNuvem(canvasGl, canvasGlow, { n: 120000 }); parar() desliga. */
function ebatNuvem(cv, gc, opt) {
  opt = opt || {};
  const gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  const gx = gc.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = opt.n || 120000;
  const BRILHO = opt.brilho || 0.06; // opacidade de cada partícula (aumente para mais luz)

  // atributos por partícula: ângulo, raio, velocidade angular, tamanho, fase
  const at = new Float32Array(N * 5);
  const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
  for (let i = 0; i < N; i++) {
    const r = 0.46 * Math.sqrt(Math.random()); // densidade uniforme: sem centro mais brilhante
    const o = i * 5;
    at[o] = Math.random() * Math.PI * 2;
    at[o + 1] = r;
    at[o + 2] = (0.05 + Math.random() * 0.12) / (0.35 + r * 2.0) * (Math.random() < 0.5 ? -1 : 1);
    at[o + 3] = 0.55 + Math.random() * 0.9;
    at[o + 4] = Math.random() * Math.PI * 2;
  }

  const vs = `#version 300 es
  in float aAng; in float aR; in float aSp; in float aSz; in float aPh;
  uniform float uT; uniform float uPx; uniform float uBr;
  out vec3 vCol; out float vA;
  vec3 grad(float t){
    vec3 c0=vec3(.10,.64,.93), c1=vec3(.22,.40,.92), c2=vec3(.48,.15,.95),
         c3=vec3(.80,.14,.92), c4=vec3(.96,.18,.68), c5=vec3(.98,.12,.24), c6=vec3(1.,.22,.14);
    t = clamp(t, 0., 1.) * 6.;
    if (t < 1.) return mix(c0, c1, t);
    if (t < 2.) return mix(c1, c2, t - 1.);
    if (t < 3.) return mix(c2, c3, t - 2.);
    if (t < 4.) return mix(c3, c4, t - 3.);
    if (t < 5.) return mix(c4, c5, t - 4.);
    return mix(c5, c6, t - 5.);
  }
  void main(){
    float ang = aAng + aSp * uT;
    float r = aR * (1.0 + 0.12 * sin(uT * 0.6 + aPh));
    vec2 p = vec2(cos(ang), sin(ang)) * r;
    p += 0.014 * vec2(sin(uT * 0.9 + aPh * 3.0), cos(uT * 0.7 + aPh * 2.0));
    gl_Position = vec4(p * 2.0, 0.0, 1.0);
    gl_PointSize = uPx * aSz;
    vCol = grad(0.42 + p.y * 0.5);
    vA = uBr * (1.0 - smoothstep(0.26, 0.46, aR));
  }`;
  const fs = `#version 300 es
  precision mediump float;
  in vec3 vCol; in float vA; out vec4 c;
  void main(){
    float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA;
    c = vec4(vCol * a, a);
  }`;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return null; }
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW);
  const va = gl.createVertexArray(); gl.bindVertexArray(va);
  ['aAng', 'aR', 'aSp', 'aSz', 'aPh'].forEach((n, k) => {
    const l = gl.getAttribLocation(pr, n); if (l < 0) return;
    gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 1, gl.FLOAT, false, 20, k * 4);
  });
  gl.bindVertexArray(null);
  const uT = gl.getUniformLocation(pr, 'uT'), uPx = gl.getUniformLocation(pr, 'uPx'), uBr = gl.getUniformLocation(pr, 'uBr');
  gl.useProgram(pr);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  let W = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth || 560; const H = cv.clientHeight || W;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    gc.width = Math.max(1, Math.round(W / 4)); gc.height = Math.max(1, Math.round(H / 4));
    gl.viewport(0, 0, cv.width, cv.height);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(cv);
  resize();

  let visible = true;
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; }) : null;
  if (io) io.observe(cv);

  let last = performance.now(), time = Math.random() * 50, raf = 0, dead = false;
  const frame = (now) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (!visible) return;
    time += dt * (reduce ? 0.3 : 1);
    gl.useProgram(pr);
    gl.uniform1f(uT, time);
    gl.uniform1f(uPx, dpr * 2.6 * Math.max(0.6, W / 560));
    gl.uniform1f(uBr, BRILHO);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(va);
    gl.drawArrays(gl.POINTS, 0, N);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gx.clearRect(0, 0, gc.width, gc.height);
    gx.drawImage(cv, 0, 0, gc.width, gc.height);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    dead = true;
    cancelAnimationFrame(raf);
    ro.disconnect();
    if (io) io.disconnect();
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
  };
}
