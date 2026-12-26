// Black water at night: lit pages stand in it, always facing you. The water mirrors them and carries every ripple. Units are those of the drawing.
import { VW, VH, OX, OY, PW, PH } from './view.js';

/** The distance from your eye to the plane of the drawing. */
export const D = 2000;
/** The most rings on the water at one time. */
const RINGS = 22;

// What every shader knows. uView: the window (width, height) and where the drawing begins in it; uCam: your eye; uF: the water line of a page at depth 0; uT: the time.
const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uView; uniform vec2 uCam; uniform float uF, uT;
const float D = 2000.;
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
vec3 enc(vec3 c) { c = max(c, 0.); return mix(12.92 * c, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec4 put(vec3 p) { float w = (D - p.z) / D; vec2 q = uCam + (p.xy - uCam) / w; return vec4((q.x + uView.z) / uView.x * 2. - 1., 1. - (q.y + uView.w) / uView.y * 2., 0., 1.); }`;

// A page. uMir turns it upside down for the mirror. vUp is its height above the water: what lies under it is cut off.
const PAGE_V = `${HEAD}
in vec2 a; uniform vec3 uC; uniform vec2 uS; uniform float uMir; out vec2 vUv; out float vUp;
void main() {
  vec3 p = vec3(uC.xy + (a - .5) * uS, uC.z);
  vUp = uF - p.y; vUv = a;
  if (uMir > .5) p.y = 2. * uF - p.y;
  gl_Position = put(p);
}`;
// uWet: water still runs down the page. uCut: the notch of a bookmark.
const PAGE_F = `${HEAD}
in vec2 vUv; in float vUp; uniform sampler2D uTex; uniform float uLight, uWet, uLin, uCut; out vec4 o;
void main() {
  vec2 uv = vUv; float shine = 1.;
  if (uWet > .002) {
    float run = vn(vec2(vUv.x * 64., vUv.y * 2.6 - uT * 2.4)), fine = vn(vec2(vUv.x * 150., vUv.y * 9. - uT * 5.));
    float s = smoothstep(.42, .9, run) * uWet;
    uv.y -= s * .05 + (fine - .5) * .014 * uWet;
    uv.x += (vn(vec2(vUv.x * 40., vUv.y * 11. - uT * 3.)) - .5) * .016 * uWet;
    shine = 1. + s * .42 - .18 * uWet;
  }
  vec3 c = texture(uTex, clamp(uv, .001, .999)).rgb * uLight * shine;
  float k = clamp(vUp / max(fwidth(vUp), .001), 0., 1.);
  if (k <= 0.) discard;
  vec2 b = min(vUv, 1. - vUv) / max(fwidth(vUv), 1e-5);
  k *= clamp(min(b.x, vUv.y < .5 ? b.y : 1.) + .5, 0., 1.);
  if (uCut > 0.) { float n = vUv.y - uCut * (1. - abs(2. * vUv.x - 1.)); k *= clamp(n / max(fwidth(n), 1e-5) + .5, 0., 1.); }
  o = vec4(uLin > .5 ? c : enc(c), k);
}`;
const SEA_V = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a * 2. - 1., 0., 1.); }`;
// The water: slow swell, rings from everything that moves, and the pages in its mirror, blurred more the further they lie from their foot.
const SEA_F = `${HEAD}
uniform sampler2D uR; uniform vec2 uPx; uniform vec4 uSrc[${RINGS}]; uniform vec2 uAmp[${RINGS}]; uniform int uN; uniform float uRough; out vec4 o;
vec3 at(vec2 s, float l) { return textureLod(uR, vec2((s.x + uView.z) / uView.x, 1. - (s.y + uView.w) / uView.y), l).rgb; }
void main() {
  vec2 s = vec2(gl_FragCoord.x / uPx.x * uView.x - uView.z, (1. - gl_FragCoord.y / uPx.y) * uView.y - uView.w);
  float dy = s.y - uCam.y;
  if (dy < .6) { o = vec4(0, 0, 0, 1); return; }
  float w = (uF - uCam.y) / dy, z = D * (1. - w), x = uCam.x + (s.x - uCam.x) * w, foot = D * w * w / (uF - uCam.y);
  vec2 g = vec2(0.);
  {
    vec2 p = vec2(x, z * .9); float far1 = 1. / (1. + foot * foot / 9000.), far2 = 1. / (1. + foot * foot / 900.);
    vec2 q = p / 150. + vec2(uT * .16, uT * .11);
    g += vec2(vn(q + vec2(.6, 0)) - vn(q - vec2(.6, 0)), vn(q + vec2(0, .6)) - vn(q - vec2(0, .6))) * .055 * far1;
    q = p / 38. - vec2(uT * .3, uT * .22);
    g += vec2(vn(q + vec2(.5, 0)) - vn(q - vec2(.5, 0)), vn(q + vec2(0, .5)) - vn(q - vec2(0, .5))) * .03 * far2;
  }
  for (int i = 0; i < uN; i++) {
    vec4 q = uSrc[i]; float ax = x - q.x, ex = max(abs(ax) - q.z, 0.) * sign(ax), ez = z - q.y, d = length(vec2(ex, ez));
    float front = q.w * 520., wide = 90. + front * .34, lam = 74. + front * .05, r = d - front;
    if (r > wide * 1.4) continue;
    float env = r > 0. ? exp(-r * r / (wide * wide * .12)) : exp(r / wide * .9), al = 1. / (1. + foot * foot / (lam * lam * .1));
    g += vec2(ex, ez) / max(d, 1.) * sin(r / lam * 6.2832) * env * uAmp[i].x * exp(-q.w * uAmp[i].y) * al;
  }
  vec2 off = vec2(g.x * 250., g.y * 420.) / max(w, .5) * max(uRough, .2);
  float ro = (3. + dy * .034) / max(sqrt(w), .7) * mix(.085, 1., uRough), sum = 0.;
  vec3 c = vec3(0.);
  for (int j = -4; j <= 4; j++) {
    float f = float(j), k = exp(-f * f * .13);
    c += at(s + off + vec2((vn(s * .5 + f) - .5) * 2. * uRough, f * ro), (1.2 + dy * .004) * mix(.16, 1., uRough)) * k; sum += k;
  }
  c /= sum;
  float steep = clamp(dy / max(390., (uF - uCam.y) * 1.35), 0., 1.);
  c *= mix(.94, .26, pow(steep, .8)) * mix(.62, 1., uRough);
  c *= .82 + .36 * clamp(g.y * 3. + .5, 0., 1.);
  c += (h2(gl_FragCoord.xy + fract(uT) * 61.) - .5) / 420.;
  o = vec4(enc(c), 1.);
}`;
// The drops that fly when a page breaks through the water. They carry the page's own colours.
const DROP_V = `${HEAD}
in vec2 a; uniform vec3 uC; uniform float uHalf, uAge, uPow, uSeed; uniform sampler2D uTex; out vec2 vUv; out vec3 vCol; out float vA;
float r(float n) { return fract(sin(n * 91.3458 + uSeed * 17.13) * 47453.5453); }
void main() {
  float i = float(gl_InstanceID) * 7., side = r(i + 1.) * 2. - 1., fast = r(i + 2.), wide = r(i + 3.) - .5, big = r(i + 4.), t = uAge - r(i + 5.) * .26;
  const float G = 2300.; float up = (110. + 800. * fast * fast * fast * fast) * uPow, life = 2. * up / G;
  vec2 v = vec2((side * .5 + wide) * 260. * uPow, -up);
  if (t < 0. || t > life) { gl_Position = vec4(2., 2., 0., 1.); return; }
  vec2 at = v * t + vec2(0., .5 * G * t * t), go = v + vec2(0., G * t);
  float size = mix(.45, 1.9, big * big * big * big), len = size + length(go) * .008;
  vec2 d = normalize(go + 1e-4), n = vec2(-d.y, d.x), q = (a - .5) * 2.;
  vec3 p = vec3(uC.x + side * uHalf * 1.02, uF, uC.z + 4. + 70. * r(i + 6.));
  p.xy += at + d * q.y * len + n * q.x * size;
  gl_Position = put(p); vUv = q;
  vA = smoothstep(0., .04, t) * smoothstep(life, life * .8, t);
  vCol = textureLod(uTex, vec2(side * .5 + .5, .72 + .2 * r(i + 7.)), 4.).rgb * 1.7 + .16;
}`;
const DROP_F = `${HEAD}
in vec2 vUv; in vec3 vCol; in float vA; uniform float uLight; out vec4 o;
void main() { float d = 1. - dot(vUv, vUv); if (d <= 0.) discard; o = vec4(enc(vCol * uLight * (.55 + .9 * smoothstep(.2, 1., d))), vA * smoothstep(0., .7, d)); }`;

/** Draws the lake on the canvas `cv`. Throws when the browser cannot: then the plain pages stay. */
export const water = (cv) => {
  const g = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!g) throw new Error('This browser has no WebGL 2.');
  cv.addEventListener('webglcontextlost', (e) => e.preventDefault());
  cv.addEventListener('webglcontextrestored', () => location.reload());
  const shader = (type, text) => {
    const s = g.createShader(type);
    g.shaderSource(s, text);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
    return s;
  };
  const program = (v, f) => {
    const p = g.createProgram(), places = {};
    g.attachShader(p, shader(g.VERTEX_SHADER, v));
    g.attachShader(p, shader(g.FRAGMENT_SHADER, f));
    g.bindAttribLocation(p, 0, 'a');
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
    return { p, u: (n) => (places[n] ??= g.getUniformLocation(p, n)) };
  };
  const page = program(PAGE_V, PAGE_F), drop = program(DROP_V, DROP_F), sea = program(SEA_V, SEA_F);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  g.disable(g.DEPTH_TEST);
  g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE);

  const sharp = g.getExtension('EXT_texture_filter_anisotropic');
  /** A picture for the water: what texImage2D takes. */
  const tex = (im) => {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8, g.RGBA, g.UNSIGNED_BYTE, im);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    if (sharp) g.texParameterf(g.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    return t;
  };

  // The mirror: the same pages upside down, at half size.
  const fb = g.createFramebuffer();
  let mirror = null, mw = 0, mh = 0;
  const size = () => {
    cv.width = PW;
    cv.height = PH;
    mw = Math.max(32, PW >> 1);
    mh = Math.max(32, PH >> 1);
    if (mirror) g.deleteTexture(mirror);
    mirror = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, mirror);
    g.texStorage2D(g.TEXTURE_2D, 6, g.SRGB8_ALPHA8, mw, mh);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, mirror, 0);
  };

  const src = new Float32Array(RINGS * 4), amp = new Float32Array(RINGS * 2);
  /** list: { c: [x, y, z], w, h, tex, mir, light, wet, cut, splash }, any order; rings: { x, z, hw, age, amp, die }; rough: 1 when you stand low, 0 high above. */
  const draw = ({ cam, F, t, list, rings, rough }) => {
    const seen = list.filter((p) => p.tex && p.light > 0.004 && p.c[1] - p.h / 2 < F).sort((p, q) => p.c[2] - q.c[2]);
    const use = (q) => {
      g.useProgram(q.p);
      g.uniform4f(q.u('uView'), VW, VH, OX, OY);
      g.uniform2f(q.u('uCam'), cam[0], cam[1]);
      g.uniform1f(q.u('uF'), F);
      g.uniform1f(q.u('uT'), t);
    };
    const usePage = (mir) => {
      use(page);
      g.uniform1f(page.u('uMir'), mir);
      g.uniform1f(page.u('uLin'), mir);
    };
    const pages = (mir) => {
      g.enable(g.BLEND);
      usePage(mir);
      for (const p of seen) {
        g.uniform3f(page.u('uC'), ...p.c);
        g.uniform2f(page.u('uS'), p.w, p.h);
        g.uniform1f(page.u('uLight'), p.light);
        g.uniform1f(page.u('uWet'), p.wet || 0);
        g.uniform1f(page.u('uCut'), p.cut || 0);
        g.bindTexture(g.TEXTURE_2D, (mir && p.mir) || p.tex);
        g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
        if (mir || !p.splash) continue;
        use(drop);
        g.uniform3f(drop.u('uC'), ...p.c);
        g.uniform1f(drop.u('uHalf'), p.w / 2);
        g.uniform1f(drop.u('uAge'), p.splash.age);
        g.uniform1f(drop.u('uPow'), p.splash.power);
        g.uniform1f(drop.u('uSeed'), p.splash.seed);
        g.uniform1f(drop.u('uLight'), p.light);
        g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, p.splash.n);
        usePage(mir);
      }
      g.disable(g.BLEND);
    };
    g.bindFramebuffer(g.FRAMEBUFFER, fb);
    g.viewport(0, 0, mw, mh);
    g.clearColor(0, 0, 0, 1);
    g.clear(g.COLOR_BUFFER_BIT);
    pages(1);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, PW, PH);
    g.bindTexture(g.TEXTURE_2D, mirror);
    g.generateMipmap(g.TEXTURE_2D);
    use(sea);
    g.uniform2f(sea.u('uPx'), PW, PH);
    const last = rings.slice(-RINGS);
    last.forEach((r, i) => {
      src.set([r.x, r.z, r.hw, r.age], i * 4);
      amp.set([r.amp, r.die], i * 2);
    });
    g.uniform4fv(sea.u('uSrc'), src);
    g.uniform2fv(sea.u('uAmp'), amp);
    g.uniform1i(sea.u('uN'), last.length);
    g.uniform1f(sea.u('uRough'), rough);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    pages(0);
  };
  return { g, tex, draw, size };
};

/** Where a place in the lake shows in the drawing, seen from `cam`. */
export const see = ([x, y, z], cam) => {
  const w = (D - z) / D;
  return [cam[0] + (x - cam[0]) / w, cam[1] + (y - cam[1]) / w];
};
