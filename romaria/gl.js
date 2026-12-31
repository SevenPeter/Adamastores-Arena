// Motor de desenho (WebGL2, sem bibliotecas).
//
// Cada fotograma é desenhado num ecrã pequeno (270 linhas), com pós-processamento de pixel art: brilho, paleta curta,
// dithering, vinheta. Quando a imagem falha, a mesma câmara desenha a realidade em alta resolução e sem filtros.

((R) => {
  'use strict';
  const { clamp } = R;

  const LOW_H = 270;
  R.LOW_H = LOW_H;

  // ==================================================================== shaders
  const LIGHT = `
    uniform sampler2D uLm; uniform vec2 uLmSize; uniform float uReal; uniform float uTime;
    uniform vec4 uDyn[6]; uniform vec3 uDynC[6]; uniform vec4 uFog; uniform vec3 uCam;
    vec3 lit(vec3 p, vec3 n, float up) {
      vec2 q = (p.xz + n.xz * 0.14) / uLmSize;
      vec3 l = texture(uLm, q).rgb; l = l * l * 4.0;
      if (uReal < 0.5) {
        float fl = 0.93 + 0.07 * sin(uTime * 9.0 + floor(p.x / 4.0) * 5.1 + floor(p.z / 4.0) * 3.3) * sin(uTime * 13.7 + floor(p.z / 4.0));
        l *= mix(1.0, 0.42, smoothstep(0.9, 3.8, p.y)) * fl;
        l += vec3(0.05, 0.036, 0.05);
      } else l *= (0.78 + 0.22 * max(0.0, dot(n, normalize(vec3(0.5, 0.78, 0.38)))) + (abs(n.x) > 0.5 ? 0.05 : 0.0));
      for (int i = 0; i < 6; i++) {
        if (uDyn[i].w <= 0.0) continue;
        vec3 d = uDyn[i].xyz - p; float r = length(d); if (r > uDyn[i].w) continue;
        float k = 1.0 - r / uDyn[i].w; float nd = up > 0.5 ? 0.8 : 0.35 + 0.65 * max(0.0, dot(n, d / max(r, 0.01)));
        l += uDynC[i] * k * k * nd;
      }
      return l;
    }
    vec3 fog(vec3 c, vec3 p) { float d = distance(p, uCam); float f = 1.0 - exp(-d * d * uFog.x * uFog.x * 2.2 - d * uFog.x * 0.55); return mix(c, uFog.yzw, f); }`;

  const SH = {
    world: [`#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; layout(location=2) in float aL; layout(location=3) in vec3 aN;
      uniform mat4 uVP; uniform vec3 uOff; uniform float uFlip; out vec3 vP; out vec2 vU; flat out float vL; flat out vec3 vN;
      void main() { vP = aP + uOff; vU = aU; vL = aL; vN = aN; gl_Position = uVP * vec4(vP.x, vP.y * uFlip, vP.z, 1.0); }`,
    `#version 300 es
      precision highp float; precision highp sampler2DArray; in vec3 vP; in vec2 vU; flat in float vL; flat in vec3 vN; out vec4 o;
      uniform sampler2DArray uWalls, uFlats; uniform float uFloor; ${LIGHT}
      void main() {
        vec4 w = texture(uWalls, vec3(vU, min(vL, 99.0))); vec4 f = texture(uFlats, vec3(vU, max(vL - 100.0, 0.0)));
        vec4 t = vL > 99.5 ? f : w; vec3 c;
        if (t.a < 0.7 && uReal < 0.5) c = t.rgb * (0.9 + 0.1 * sin(uTime * 1.3 + vP.x)); else c = t.rgb * lit(vP, vN, 0.0);
        c = fog(c, vP); float a = 1.0;
        if (uFloor > 0.5 && uReal < 0.5) { vec3 v = normalize(uCam - vP); float fr = pow(1.0 - max(v.y, 0.0), 3.0); float wet = clamp((t.r - t.g * 1.8) * 1.6, 0.0, 1.0); a = 1.0 - clamp(0.05 + fr * 0.34 + wet * 0.2, 0.0, 0.62); }
        o = vec4(c, a);
      }`],
    sprite: [`#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; layout(location=2) in vec3 aB; layout(location=3) in vec4 aT;
      uniform mat4 uVP; uniform float uFlip; out vec2 vU; out vec3 vP; flat out vec3 vB; flat out vec4 vT;
      void main() { vU = aU; vP = aP; vB = aB; vT = aT; gl_Position = uVP * vec4(aP.x, aP.y * uFlip, aP.z, 1.0); }`,
    `#version 300 es
      precision highp float; in vec2 vU; in vec3 vP; flat in vec3 vB; flat in vec4 vT; out vec4 o; uniform sampler2D uTex; uniform float uSoft; ${LIGHT}
      void main() {
        vec4 t = texture(uTex, vU); if (t.a < (uSoft > 0.5 ? 0.03 : 0.3)) discard; vec3 c;
        if (uReal < 0.5 && t.a < 0.93) c = t.rgb * 1.08; else c = t.rgb * min(lit(vec3(vB.x, vP.y, vB.z), vec3(0.0), 1.0) * (uReal > 0.5 ? 1.0 : 1.18) + (uReal > 0.5 ? 0.0 : 0.05), vec3(1.7));
        c = mix(c, vT.rgb, vT.a); o = vec4(fog(c, vP), uSoft > 0.5 ? t.a : 1.0);
      }`],
    color: [`#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; uniform mat4 uVP; uniform float uFlip; out vec4 vC;
      void main() { vC = aC; gl_Position = uVP * vec4(aP.x, aP.y * uFlip, aP.z, 1.0); }`,
    `#version 300 es
      precision highp float; in vec4 vC; out vec4 o; void main() { o = vC; }`],
    glow: [`#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; layout(location=2) in vec4 aC; uniform mat4 uVP; uniform float uFlip; out vec2 vU; out vec4 vC;
      void main() { vU = aU; vC = aC; gl_Position = uVP * vec4(aP.x, aP.y * uFlip, aP.z, 1.0); }`,
    `#version 300 es
      precision highp float; in vec2 vU; in vec4 vC; out vec4 o;
      void main() { float a = vC.a > 1.5 ? smoothstep(0.0, 0.25, vU.x) * smoothstep(1.0, 0.75, vU.x) * (1.0 - vU.y) * (vC.a - 2.0) : pow(max(0.0, 1.0 - length(vU * 2.0 - 1.0)), 2.0) * vC.a; o = vec4(vC.rgb * a, 1.0); }`],
    screen: [`#version 300 es
      layout(location=0) in vec2 aP; uniform vec4 uRect; uniform vec2 uRot; out vec2 vU;
      void main() { vU = vec2(aP.x, 1.0 - aP.y); vec2 q = uRect.xy + aP * uRect.zw; gl_Position = vec4(q, 0.0, 1.0); }`,
    `#version 300 es
      precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform vec4 uTint; uniform float uSoft;
      void main() { vec4 t = texture(uTex, vU); if (t.a < 0.3) discard; vec3 c = t.a < 0.93 && uSoft < 0.5 ? t.rgb : t.rgb * uTint.rgb; o = vec4(c, uSoft > 0.5 ? t.a : 1.0); }`],
    sky: [`#version 300 es
      layout(location=0) in vec2 aP; out vec2 vP; void main() { vP = aP * 2.0 - 1.0; gl_Position = vec4(vP, 0.9999, 1.0); }`,
    `#version 300 es
      precision highp float; in vec2 vP; out vec4 o; uniform vec3 uFwd, uRight, uUp; uniform vec2 uTan; uniform float uReal, uTime, uFlip;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(uFwd + uRight * vP.x * uTan.x + uUp * vP.y * uTan.y); d.y *= uFlip; float y = max(d.y, 0.001); vec2 c = d.xz / (y + 0.18);
        if (uReal > 0.5) {
          vec3 s = mix(vec3(0.80, 0.89, 0.95), vec3(0.30, 0.55, 0.85), pow(clamp(d.y * 1.5, 0.0, 1.0), 0.6)); float k = smoothstep(0.50, 0.78, fbm(c * 1.1 + uTime * 0.01)); s = mix(s, vec3(0.97, 0.98, 1.0), k * 0.85);
          float sun = max(0.0, dot(d, normalize(vec3(0.5, 0.78, 0.38)))); s += vec3(1.0, 0.92, 0.7) * pow(sun, 60.0) * 0.6; o = vec4(s, 1.0); return;
        }
        float a = atan(d.x, -d.z); float k = fbm(c * 1.5 + vec2(uTime * 0.02, 0.0)); float k2 = fbm(c * 3.0 - uTime * 0.015);
        vec3 s = mix(vec3(0.56, 0.17, 0.10), vec3(0.12, 0.025, 0.04), smoothstep(0.0, 0.65, d.y)); s = mix(s, vec3(0.045, 0.01, 0.02), smoothstep(0.42, 0.66, k)); s += vec3(0.5, 0.12, 0.05) * smoothstep(0.55, 0.62, k2) * smoothstep(0.5, 0.3, k) * 0.5;
        vec3 sd = normalize(vec3(0.0, 0.52, -1.0)); float r = acos(clamp(dot(d, sd), -1.0, 1.0)); // sol negro
        float ang = atan(d.y - sd.y, d.x); float ray = 0.6 + 0.4 * sin(ang * 14.0 + uTime * 0.3) * sin(ang * 5.0 - uTime * 0.2);
        s += vec3(1.0, 0.55, 0.18) * exp(-max(0.0, r - 0.15) * 15.0) * 1.0 * ray + vec3(0.8, 0.16, 0.06) * exp(-r * 3.0) * 0.75; s = mix(s, vec3(0.02, 0.0, 0.01), smoothstep(0.156, 0.148, r));
        // torres no horizonte
        float col = floor(a * 26.0); float ht = 0.09 + 0.17 * pow(h(vec2(col, 3.0)), 3.0); float u = fract(a * 26.0) - 0.5; float sp = ht * (1.0 - abs(u) * 1.3) + 0.05 * n(vec2(a * 40.0, 1.0)); s = mix(s, vec3(0.035, 0.008, 0.016), step(d.y, sp));
        o = vec4(s, 1.0);
      }`],
    blur: [`#version 300 es
      layout(location=0) in vec2 aP; out vec2 vU; void main() { vU = aP; gl_Position = vec4(aP * 2.0 - 1.0, 0.0, 1.0); }`,
    `#version 300 es
      precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform vec2 uDir; uniform float uCut;
      void main() { vec3 s = vec3(0.0); float w = 0.0; for (int i = -5; i <= 5; i++) { float g = exp(-float(i * i) / 9.0); vec3 c = texture(uTex, vU + uDir * float(i)).rgb; if (uCut > 0.0) c = c * smoothstep(uCut, uCut + 0.35, max(c.r, max(c.g, c.b))); s += c * g; w += g; } o = vec4(s / w, 1.0); }`],
    post: [`#version 300 es
      layout(location=0) in vec2 aP; out vec2 vU; void main() { vU = aP; gl_Position = vec4(aP * 2.0 - 1.0, 0.0, 1.0); }`,
    `#version 300 es
      precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uTex, uBloom; uniform vec2 uRes; uniform float uReal, uGlitch, uSeed, uHurt, uLow, uTime;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float bayer(vec2 p) { ivec2 q = ivec2(p) & 3; int b[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5); return (float(b[q.y * 4 + q.x]) + 0.5) / 16.0; }
      void main() {
        vec2 u = vU; float g = uGlitch; vec2 px = floor(u * uRes);
        if (g > 0.0) { // blocos fora do sítio
          float row = floor(u.y * 24.0 + uSeed * 7.0); float n = h(vec2(row, uSeed)); if (n < g * 0.62) u.x += (h(vec2(row, uSeed + 1.0)) - 0.5) * 0.34 * g;
          vec2 b = floor(u * vec2(14.0, 9.0)); if (h(b + uSeed) < g * 0.22) u += (vec2(h(b + uSeed + 2.0), h(b + uSeed + 3.0)) - 0.5) * 0.28 * g; u.y += (h(vec2(uSeed, 4.0)) - 0.5) * 0.05 * g; u = fract(u);
        }
        float sh = g * 0.018; vec3 c = g > 0.0 ? vec3(texture(uTex, u + vec2(sh, 0.0)).r, texture(uTex, u).g, texture(uTex, u - vec2(sh, 0.0)).b) : texture(uTex, u).rgb;
        if (uReal < 0.5) {
          c += texture(uBloom, u).rgb * 0.85; vec2 v = vU - 0.5; float vig = 1.0 - dot(v, v) * 1.15; c *= vig;
          float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 0.88); c = c * 1.42 / (1.0 + max(l - 0.62, 0.0) * 0.6); c += vec3(0.018, 0.004, 0.014) * (1.0 - l);
          float edge = smoothstep(0.16, 0.62, length(v * vec2(1.0, 1.05)) + 0.07 * sin(atan(v.y, v.x) * 9.0) ); c = mix(c, vec3(0.42, 0.01, 0.02) * (0.35 + l), edge * uHurt);
          float lv = 22.0; c = floor(clamp(c, 0.0, 1.0) * lv + bayer(px)) / lv;
        }
        if (g > 0.0) { vec2 b = floor(vU * vec2(26.0, 15.0)); float n = h(b * 1.7 + uSeed * 3.0); if (n < g * 0.055) c = n < g * 0.02 ? vec3(1.0) - c : vec3(h(b + 1.0) > 0.5, h(b + 2.0) > 0.6, h(b + 3.0) > 0.4) * 0.8; c *= 1.0 - g * 0.22 * step(0.5, fract(vU.y * uRes.y * 0.5)); c += (h(px + uSeed) - 0.5) * 0.3 * g; }
        o = vec4(c, 1.0);
      }`],
  };

  // ==================================================================== motor
  class Renderer {
    constructor(canvas) {
      const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
      if (!gl) throw new Error('WebGL2');
      this.canvas = canvas; this.P = {};
      for (const k in SH) this.P[k] = this.program(k, SH[k]);
      this.quad = this.vao([[0, 2]], new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]));
      this.fmt = { world: [[0, 3], [1, 2], [2, 1], [3, 3]], sprite: [[0, 3], [1, 2], [2, 3], [3, 4]], color: [[0, 3], [1, 4]], glow: [[0, 3], [1, 2], [2, 4]] };
      this.dyn = {}; for (const k of ['sprite', 'color', 'glow', 'decal']) this.dyn[k] = this.vao(this.fmt[k === 'decal' ? 'sprite' : k], null);
      this.tex = {}; this.resize(); this.VP = new Float32Array(16);
    }
    program(name, [vs, fs]) {
      const gl = this.gl; const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(sh)); gl.attachShader(p, sh); }
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
      const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, nm); } return { p, u };
    }
    vao(fmt, data) {
      const gl = this.gl; const v = gl.createVertexArray(); const b = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const st = fmt.reduce((a, f) => a + f[1], 0); let o = 0; for (const [i, s] of fmt) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, st * 4, o * 4); o += s; }
      return { v, b, st, n: data ? data.length / st : 0 };
    }
    drawDyn(k, arr, n) { const gl = this.gl; const d = this.dyn[k]; if (!n) return; gl.bindVertexArray(d.v); gl.bindBuffer(gl.ARRAY_BUFFER, d.b); gl.bufferData(gl.ARRAY_BUFFER, arr.subarray(0, n * d.st), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, n); }

    target(w, h, depth, filter) {
      const gl = this.gl; const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let r = null;
      if (depth) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
      return { f, t, r, w, h };
    }
    resize() {
      const gl = this.gl; const dpr = Math.min(2, devicePixelRatio || 1); const W = Math.max(320, Math.round(innerWidth * dpr)); const H = Math.max(180, Math.round(innerHeight * dpr)); if (this.W === W && this.H === H) return;
      this.W = W; this.H = H; this.canvas.width = W; this.canvas.height = H; const as = clamp(W / H, 0.6, 2.6); this.aspect = W / H;
      for (const t of [this.low, this.high, this.b1, this.b2]) if (t) { gl.deleteFramebuffer(t.f); gl.deleteTexture(t.t); if (t.r) gl.deleteRenderbuffer(t.r); }
      const lw = Math.round(LOW_H * as); this.low = this.target(lw, LOW_H, true, gl.NEAREST); const hh = Math.min(H, 900); this.high = this.target(Math.round(hh * (W / H)), hh, true, gl.LINEAR);
      this.b1 = this.target(lw >> 2, LOW_H >> 2, false, gl.LINEAR); this.b2 = this.target(lw >> 2, LOW_H >> 2, false, gl.LINEAR);
    }

    // ---------------------------------------------------------------- texturas
    texture(name, src, o = {}) {
      const gl = this.gl; const old = this.tex[name]; if (old) gl.deleteTexture(old); const t = this.tex[name] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); const f = o.linear ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.linear ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST); if (o.linear) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
    }
    array(name, w, h, n, linear) {
      const gl = this.gl; const t = this.tex[name] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 5, gl.RGBA8, w, h, n);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
    }
    layer(name, i, w, h, src) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex[name]); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); if (src.length) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(src.buffer)); else gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, src); }
    mips(name) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex[name]); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }

    // ---------------------------------------------------------------- nível
    setLevel(L) {
      const gl = this.gl; for (const m of this.meshes || []) { gl.deleteVertexArray(m.v); gl.deleteBuffer(m.b); } this.meshes = []; this.world = {}; const mk = (d) => { const m = this.vao(this.fmt.world, d); this.meshes.push(m); return m; };
      for (const real of [false, true]) {
        const g = L.build(real); const leaves = {}; for (const k in g.leaves) leaves[k] = mk(g.leaves[k]); const lm = L.bake(real); const D = new Uint8Array(lm.W * lm.H * 4); for (let i = 0; i < lm.W * lm.H; i++) { for (let q = 0; q < 3; q++) D[i * 4 + q] = Math.min(255, Math.sqrt(lm.A[i * 3 + q] / 4) * 255); D[i * 4 + 3] = 255; }
        const nm = real ? 'lmR' : 'lmG'; if (this.tex[nm]) gl.deleteTexture(this.tex[nm]); const t = this.tex[nm] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, lm.W, lm.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, D); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        this.world[real] = { walls: mk(g.walls), floor: mk(g.floor), leaves, lm };
      }
      this.level = L;
    }
    lightAt(x, z) { const l = this.world[false].lm; const X = clamp((x * l.S) | 0, 0, l.W - 1); const Z = clamp((z * l.S) | 0, 0, l.H - 1); const k = (Z * l.W + X) * 3; return [l.A[k], l.A[k + 1], l.A[k + 2]]; }

    // ---------------------------------------------------------------- câmara
    camera(c, fovY) {
      const as = this.aspect; const tan = Math.tan(fovY / 2); const f = 1 / tan; const n = 0.04; const F = 80; const cy = Math.cos(c.yaw); const sy = Math.sin(c.yaw); const cp = Math.cos(c.pitch); const sp = Math.sin(c.pitch);
      // yaw 0 olha para +z; pi olha para -z (cima do mapa)
      const fw = [sy * cp, sp, cy * cp]; let rt = [-cy, 0, sy]; let up = R.cross(rt, fw); if (c.roll) { const a = Math.cos(c.roll); const b = Math.sin(c.roll); const r2 = R.add(R.mul(rt, a), R.mul(up, b)); up = R.sub(R.mul(up, a), R.mul(rt, b)); rt = r2; }
      const p = [c.x, c.y, c.z]; const V = [rt[0], up[0], -fw[0], 0, rt[1], up[1], -fw[1], 0, rt[2], up[2], -fw[2], 0, -R.dot(rt, p), -R.dot(up, p), R.dot(fw, p), 1]; const P = [f / as, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + n) / (n - F), -1, 0, 0, (2 * F * n) / (n - F), 0]; const o = this.VP;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[i * 4 + j] = P[j] * V[i * 4] + P[4 + j] * V[i * 4 + 1] + P[8 + j] * V[i * 4 + 2] + P[12 + j] * V[i * 4 + 3];
      this.cam = { p, fw, rt, up, tan: [tan * as, tan] };
    }
    use(k) { const gl = this.gl; const P = this.P[k]; gl.useProgram(P.p); return P.u; }
    lightUniforms(u, s, flip) {
      const gl = this.gl; gl.uniformMatrix4fv(u.uVP, false, this.VP); gl.uniform1f(u.uFlip, flip); gl.uniform1f(u.uReal, s.real ? 1 : 0); gl.uniform1f(u.uTime, s.time); gl.uniform2f(u.uLmSize, this.level.w, this.level.h); gl.uniform4f(u.uFog, ...s.fog); gl.uniform3f(u.uCam, ...this.cam.p); gl.uniform4fv(u.uDyn, s.dynP); gl.uniform3fv(u.uDynC, s.dynC);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tex[s.real ? 'lmR' : 'lmG']); gl.uniform1i(u.uLm, 2); gl.activeTexture(gl.TEXTURE0);
    }

    /**
     * s: { real, time, fog, dynP, dynC, batches: [{tex, a, n}], decals, colors, glows, weapon, hurt, glitch, seed }
     */
    frame(s) {
      const gl = this.gl; const T = s.real ? this.high : this.low; const W = this.world[!!s.real];
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.viewport(0, 0, T.w, T.h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(s.fog[1], s.fog[2], s.fog[3], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const sky = (flip) => { if (!s.sky) return; const u = this.use('sky'); const c = this.cam; gl.depthMask(false); gl.uniform3f(u.uFwd, ...c.fw); gl.uniform3f(u.uRight, ...c.rt); gl.uniform3f(u.uUp, ...c.up); gl.uniform2f(u.uTan, ...c.tan); gl.uniform1f(u.uReal, s.real ? 1 : 0); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uFlip, flip); gl.bindVertexArray(this.quad.v); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.depthMask(true); };
      const solid = (flip) => {
        const u = this.use('world'); this.lightUniforms(u, s, flip); gl.uniform3f(u.uOff, 0, 0, 0); gl.uniform1f(u.uFloor, 0); gl.uniform1i(u.uWalls, 0); gl.uniform1i(u.uFlats, 1);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex[s.real ? 'wallsR' : 'wallsG']); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tex[s.real ? 'flatsR' : 'flatsG']); gl.activeTexture(gl.TEXTURE0);
        gl.bindVertexArray(W.walls.v); gl.drawArrays(gl.TRIANGLES, 0, W.walls.n);
        for (const d of this.level.doors) { if (d.open > 0.98) continue; const H = d.type === 'S' && !s.real && d.H > 2 ? 3 : 1.5; const m = W.leaves[d.type + (d.horiz ? 1 : 0) + H]; gl.uniform3f(u.uOff, d.x + 0.5, d.open * H * 0.98, d.z + 0.5); gl.bindVertexArray(m.v); gl.drawArrays(gl.TRIANGLES, 0, m.n); } gl.uniform3f(u.uOff, 0, 0, 0); return u;
      };
      const sprites = (flip) => { const u = this.use('sprite'); this.lightUniforms(u, s, flip); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uSoft, s.real ? 1 : 0); if (s.real) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); } for (const b of s.batches) { gl.bindTexture(gl.TEXTURE_2D, this.tex[b.tex]); this.drawDyn('sprite', b.a, b.n); } gl.disable(gl.BLEND); };
      const floor = () => { const u = solid(1); gl.uniform1f(u.uFloor, 1); if (!s.real) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); } gl.bindVertexArray(W.floor.v); gl.drawArrays(gl.TRIANGLES, 0, W.floor.n); gl.disable(gl.BLEND); };
      sky(-1 * (s.real ? -1 : 1));
      if (!s.real) { // o chão encerado reflete tudo: desenha-se o mundo de pernas para o ar por baixo dele
        solid(-1); sprites(-1); gl.clear(gl.DEPTH_BUFFER_BIT);
        // o céu normal volta por cima do que ficou acima do horizonte
        if (s.sky) { gl.enable(gl.SCISSOR_TEST); const hy = clamp(Math.round(T.h * (0.5 - Math.tan(this.cam.fw[1]) / this.cam.tan[1] / 2) ), 0, T.h); gl.scissor(0, hy, T.w, T.h - hy); sky(1); gl.disable(gl.SCISSOR_TEST); }
      }
      floor();
      if (!s.real && s.decalN) { const u = this.use('sprite'); this.lightUniforms(u, s, 1); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uSoft, 0); gl.bindTexture(gl.TEXTURE_2D, this.tex.decals); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4); gl.depthMask(false); this.drawDyn('decal', s.decals, s.decalN); gl.depthMask(true); gl.disable(gl.POLYGON_OFFSET_FILL); }
      sprites(1);
      if (!s.real) {
        let u = this.use('color'); gl.uniformMatrix4fv(u.uVP, false, this.VP); gl.uniform1f(u.uFlip, 1); this.drawDyn('color', s.colors, s.colorN);
        u = this.use('glow'); gl.uniformMatrix4fv(u.uVP, false, this.VP); gl.uniform1f(u.uFlip, 1); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); this.drawDyn('glow', s.glows, s.glowN); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      if (s.weapon) { // arma na mão
        gl.disable(gl.DEPTH_TEST); const w = s.weapon; const u = this.use('screen'); gl.uniform1i(u.uTex, 0); gl.uniform1f(u.uSoft, s.real ? 1 : 0); gl.bindTexture(gl.TEXTURE_2D, this.tex[w.tex]); const ww = this.low.w; const k = 2 / ww; const q = 2 / LOW_H; const x = Math.round(w.x); const y = Math.round(w.y);
        if (s.real) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE); } gl.uniform4f(u.uRect, x * k - 1, y * q - 1, R.WEAPON_W * k, R.WEAPON_H * q); gl.uniform4f(u.uTint, ...w.tint, 1); gl.bindVertexArray(this.quad.v); gl.drawArrays(gl.TRIANGLES, 0, 6); gl.disable(gl.BLEND);
      }
      // brilho
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad.v);
      if (!s.real) { const u = this.use('blur'); gl.uniform1i(u.uTex, 0); for (const [to, from, dx, dy, cut] of [[this.b1, T, 1.2 / this.b1.w, 0, 0.62], [this.b2, this.b1, 0, 1.2 / this.b1.h, 0]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); gl.bindTexture(gl.TEXTURE_2D, from.t); gl.uniform2f(u.uDir, dx, dy); gl.uniform1f(u.uCut, cut); gl.drawArrays(gl.TRIANGLES, 0, 6); } }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.W, this.H); const u = this.use('post'); gl.uniform1i(u.uTex, 0); gl.uniform1i(u.uBloom, 1); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.b2.t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.t);
      gl.uniform2f(u.uRes, T.w, T.h); gl.uniform1f(u.uReal, s.real ? 1 : 0); gl.uniform1f(u.uGlitch, s.glitch || 0); gl.uniform1f(u.uSeed, s.seed || 0); gl.uniform1f(u.uHurt, s.hurt || 0); gl.uniform1f(u.uTime, s.time); gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }
  R.Renderer = Renderer;
})(window.ROMARIA);
