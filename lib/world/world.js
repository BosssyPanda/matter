// Solid blocks seen straight from above, drawn over live HTML.
// The page itself stays normal HTML. This canvas lies on top and is see-through where a block has an HTML face:
// there it only adds shadow and light. Edges, sides, letters and dust are drawn here. Raw WebGL2, no libraries.
// One world unit is one CSS pixel on the floor. x right, y down, z up towards the viewer.

export const VIEW = 2300; // distance of the eye from the floor
const TAN = 1.048; // how far a shadow travels per unit of height, right and down (sun at the top left, 34 degrees high)
const TOP = 1300; // highest point that can cast a shadow
const MARGIN = 160;

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
`;

const TRANSFORM = `
uniform mat3 u_rot; uniform vec3 u_pos; uniform vec3 u_pivot;
vec3 placed(vec3 p) { return u_rot * (p - u_pivot) + u_pivot + u_pos; }
`;

const BODY_VERT = `${COMMON}
layout(location=0) in vec3 a_pos; layout(location=1) in vec3 a_nor; layout(location=2) in vec2 a_info;
uniform vec3 u_cam; uniform vec2 u_view;
out vec3 v_pos; out vec3 v_nor; out vec3 v_loc; out vec3 v_flat; out vec2 v_info;
${TRANSFORM}
void main() {
  vec3 p = placed(a_pos); v_pos = p; v_nor = u_rot * a_nor; v_loc = a_pos; v_flat = a_nor; v_info = a_info;
  float w = u_cam.z - p.z; vec2 q = (p.xy - u_cam.xy) * u_cam.z;
  const float n = 60.; float f = u_cam.z + 40.;
  gl_Position = vec4((q.x * 2.) / u_view.x, (-q.y * 2.) / u_view.y, (f + n) / (f - n) * w - 2. * f * n / (f - n), w);
}`;

const FRAG = `${COMMON}
in vec3 v_pos; in vec3 v_nor; in vec3 v_loc; in vec3 v_flat; in vec2 v_info;
uniform vec3 u_cam; uniform vec2 u_view; uniform vec3 u_area; uniform float u_shadowPx;
uniform sampler2DShadow u_shadow; uniform sampler2D u_shadowZ; uniform sampler2D u_ao;
uniform sampler2D u_color; uniform sampler2D u_normal; uniform sampler2D u_rough;
uniform int u_kind; // 0 floor, 1 block with an HTML face, 2 solid
uniform vec3 u_tint; uniform float u_texture; uniform vec4 u_surface; // metal, roughness, coat, normal strength
uniform vec4 u_chip; uniform float u_tile; uniform vec2 u_shift; uniform float u_gloss;
out vec4 frag;
const vec3 SUN = normalize(vec3(-.5862, -.5862, .5592));
const float SKY = .373;
const vec3 SUNCOL = vec3(1.02, 1., .965);
const vec3 SKYCOL = vec3(.86, .98, 1.13);

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }

const vec2 WIDE[5] = vec2[5](vec2(0.), vec2(7.5, 1.2), vec2(-7.5, -1.2), vec2(-1.2, 7.5), vec2(1.2, -7.5));
const vec2 DISK[9] = vec2[9](vec2(0.), vec2(.92,.18), vec2(-.92,-.18), vec2(-.18,.92), vec2(.18,-.92), vec2(.5,.52), vec2(-.5,-.52), vec2(.52,-.5), vec2(-.52,.5));
float lit(vec3 p) {
  vec2 s = (p.xy + p.z * ${TAN} - u_area.xy) / u_area.z; float d = 1. - (p.z + 60.) / ${TOP + 120}.;
  float here = d - 1.6 / ${TOP + 120}.; float gap = 0., n = 0.;
  for (int i = 0; i < 5; i++) { float z = textureLod(u_shadowZ, s + WIDE[i] / u_area.z, 0.).r; if (z < here) { gap += d - z; n += 1.; } }
  if (n < .5) return 1.; if (n > 4.5) return 0.;
  float r = clamp(.55 + gap / n * ${TOP + 120}. * .0075, .55, 7.);
  float sum = 0.; for (int i = 0; i < 9; i++) sum += texture(u_shadow, vec3(s + DISK[i] * r / u_area.z, here));
  return sum / 9.;
}
float open(vec3 p) { vec2 a = (p.xy + ${MARGIN}.) / (u_view + ${2 * MARGIN}.); float h = texture(u_ao, a).r * 320.; return 1. - .62 * (1. - exp(-max(h - p.z, 0.) / 46.)); }
vec3 around(vec3 r) { float up = clamp(r.z, -1., 1.); vec3 sky = mix(vec3(.60, .68, .77), vec3(.93, .97, 1.), smoothstep(.2, 1., up)); vec3 land = vec3(.24, .235, .23); float soft = pow(max(dot(r, SUN), 0.), 6.) * .55; return mix(land, sky, smoothstep(-.05, .5, up)) + soft; }
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }

void main() {
  float sun = lit(v_pos); float air = open(v_pos);
  bool top = v_info.y > .5;
  if (u_kind == 0 || (u_kind == 1 && top)) {
    // Only shadow and light, over whatever HTML lies beneath.
    vec3 N = normalize(v_nor); float face = max(dot(N, SUN), 0.) / SUN.z;
    float light = (face * sun + SKY / SUN.z * air) / (1. + SKY / SUN.z);
    float dark = 1. - pow(clamp(light, 0., 1.), .4545 * .92);
    vec3 V = normalize(vec3(u_cam.xy, u_cam.z) - v_pos), H = normalize(V + SUN);
    float glow = max(pow(light, .4545) - 1., 0.) * .9;
    float shine = u_kind == 1 ? u_gloss * pow(max(dot(N, H), 0.), 320.) * sun * .9 : 0.;
    frag = vec4(vec3(.004, .012, .024) * (1. - sun) * air + glow * .22 + shine, dark);
    return;
  }
  // A real surface: colour, relief and light. A flat, sunlit face shows exactly its own colour.
  bool side = abs(v_flat.z) < .3; float bevel = v_info.x;
  vec2 uv = (side ? vec2(abs(v_flat.x) > .7 ? v_loc.y : v_loc.x, v_loc.z) : v_loc.xy) / u_tile + u_shift;
  vec3 base = u_texture > .5 ? linear(texture(u_color, uv).rgb) * u_tint : u_tint;
  vec3 N = normalize(v_nor);
  vec3 bump = u_texture > .5 ? texture(u_normal, uv).xyz * 2. - 1. : vec3(0, 0, 1);
  if (!side) { N = normalize(N + vec3(bump.x, -bump.y, 0.) * u_surface.w); } else { N = normalize(N + vec3(0., 0., bump.y) * u_surface.w * .7); }
  float rough = clamp(u_surface.y * (u_texture > .5 ? mix(.8, 1.25, texture(u_rough, uv).r) : 1.), .06, 1.);
  float metal = u_surface.x;
  // Worn edges: the coat is gone where the block was knocked.
  float n1 = noise((v_loc.xy + v_loc.z) * .085 + u_shift * 71.), n2 = noise((v_loc.xy - v_loc.z) * .33 + u_shift * 31.);
  float worn = u_chip.a * bevel * smoothstep(.44, .60, n1 * .68 + n2 * .32 + (bevel - .5) * .12);
  base = mix(base, u_chip.rgb, worn); metal = mix(metal, 0., worn * .6); rough = mix(rough, .75, worn);
  N = normalize(N + (vec3(n2, noise(v_loc.yx * .3), .5) - .5) * worn * .7);
  vec3 V = normalize(vec3(u_cam.xy, u_cam.z) - v_pos), H = normalize(V + SUN), R = reflect(-V, N);
  float nl = max(dot(N, SUN), 0.), nv = max(dot(N, V), .02), nh = max(dot(N, H), 0.), vh = max(dot(V, H), 0.);
  float a = rough * rough, a2 = a * a, dd = nh * nh * (a2 - 1.) + 1.;
  float D = a2 / (3.1416 * dd * dd), k = (rough + 1.) * (rough + 1.) / 8., G = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k) * 4.);
  float full = 1. + SKY / SUN.z;
  float wall = side ? mix(.45, 1., clamp(v_pos.z / 60., 0., 1.)) : 1.;
  vec3 diffuse = base * (SUNCOL * nl / SUN.z * sun + SKYCOL * SKY / SUN.z * (.5 + .5 * N.z) * air * wall) / full;
  vec3 F0 = mix(vec3(.04), base, metal), F = F0 + (1. - F0) * pow(1. - vh, 5.);
  vec3 spec = min(F * D * G * nl * sun * 1.7, vec3(4.)) * wall;
  vec3 mirror = around(R) / around(vec3(0, 0, 1)); mirror = mix(mirror, vec3(.5 + .5 * N.z), rough * .55);
  vec3 metalLit = base * mirror * mix(.46, 1., sun) * mix(.6, 1., air) * wall;
  float coat = u_surface.z * (1. - worn); vec3 gloss = coat * max(vec3(-.02), (.05 + .5 * pow(1. - nv, 5.)) * around(R) - .05 * around(vec3(0, 0, 1))) * mix(.5, 1., sun) * wall;
  vec3 col = mix(diffuse, metalLit, metal) + spec + gloss + coat * pow(nh, 900.) * sun * 3.;
  frag = vec4(pow(clamp(col, 0., 1.), vec3(.4545)), 1.);
}`;

const SHADOW_VERT = `${COMMON}
layout(location=0) in vec3 a_pos; uniform vec3 u_area; ${TRANSFORM}
void main() { vec3 p = placed(a_pos); vec2 s = (p.xy + p.z * ${TAN} - u_area.xy) / u_area.z; gl_Position = vec4(s * 2. - 1., (1. - (p.z + 60.) / ${TOP + 120}.) * 2. - 1., 1.); }`;
const NOTHING = `${COMMON}out vec4 c; void main() { c = vec4(1.); }`;
const HEIGHT_VERT = `${COMMON}
layout(location=0) in vec3 a_pos; uniform vec2 u_view; out float v_z; ${TRANSFORM}
void main() { vec3 p = placed(a_pos); v_z = p.z - max(u_pos.z, 0.) * 1.6; vec2 s = (p.xy + ${MARGIN}.) / (u_view + ${2 * MARGIN}.); gl_Position = vec4(s * 2. - 1., 1. - p.z / 700., 1.); }`;
const HEIGHT_FRAG = `${COMMON}in float v_z; out vec4 c; void main() { c = vec4(clamp(v_z / 320., 0., 1.)); }`;
const QUAD_VERT = `${COMMON}out vec2 v_uv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; v_uv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const BLUR_FRAG = `${COMMON}in vec2 v_uv; uniform sampler2D u_tex; uniform vec2 u_step; out vec4 c;
void main() { float s = 0., w = 0.; for (int i = -9; i <= 9; i++) { float g = exp(-float(i * i) / 34.); s += texture(u_tex, v_uv + u_step * float(i)).r * g; w += g; } c = vec4(s / w); }`;
const DUST_VERT = `${COMMON}
layout(location=0) in vec4 a_grain; layout(location=1) in vec2 a_look; uniform vec3 u_cam; uniform vec2 u_view; uniform float u_dpr; out float v_a; out float v_shade;
void main() { vec3 p = a_grain.xyz; float w = u_cam.z - p.z; vec2 q = (p.xy - u_cam.xy) * u_cam.z; const float n = 60.; float f = u_cam.z + 40.; gl_Position = vec4(q.x * 2. / u_view.x, -q.y * 2. / u_view.y, (f + n) / (f - n) * w - 2. * f * n / (f - n), w); gl_PointSize = a_grain.w * u_dpr * u_cam.z / w; v_a = a_look.x; v_shade = a_look.y; }`;
const DUST_FRAG = `${COMMON}in float v_a; in float v_shade; uniform vec3 u_dust; out vec4 c;
void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); if (r > 1.) discard; float a = v_a * (1. - r) * (1. - r * .4); float l = .78 + .3 * clamp(-(p.x + p.y) * .6, -1., 1.); c = vec4(u_dust * v_shade * l * a, a); }`;

/** What blocks are made of. color is used when there is no picture. chip is what shows where an edge was knocked. */
export const BODIES = {
  'concrete': { metal: 0, rough: .9, coat: 0, bump: .5, chip: [.72, .72, .7, .5] },
  'basalt': { metal: 0, rough: .82, coat: .1, bump: .7, chip: [.075, .078, .08, .8] },
  'signal-red-enamel': { metal: 0, rough: .28, coat: 1, bump: .16, chip: [.018, .016, .016, .8] },
  'cobalt-enamel': { metal: 0, rough: .28, coat: 1, bump: .16, chip: [.018, .016, .016, .8] },
  'brushed-steel': { metal: 1, rough: .38, coat: 0, bump: .3, chip: [.62, .64, .66, .25] },
  'galvanised-steel': { metal: 1, rough: .5, coat: 0, bump: .3, chip: [.62, .64, .66, .25] },
  'weathered-steel': { metal: 0, rough: .92, coat: 0, bump: .5, chip: [.10, .045, .02, .6] },
  'pale-granite': { metal: 0, rough: .6, coat: .25, bump: .3, chip: [.62, .63, .61, .7] },
  'terrazzo': { metal: 0, rough: .42, coat: .5, bump: .15, chip: [.6, .57, .52, .6] },
  'bottle-green-glass': { metal: 0, rough: .12, coat: 1, bump: .2, chip: [.10, .42, .30, .5] },
  'smoked-glass': { metal: 0, rough: .1, coat: 1, bump: .05, chip: [.05, .06, .07, .5] },
  'black-rubber': { metal: 0, rough: .85, coat: .12, bump: .5, chip: [.035, .035, .037, .4] },
  'oxide-rubber': { metal: 0, rough: .88, coat: .05, bump: .5, chip: [.34, .07, .04, .3] },
};

/** A slab with worn, rounded edges. Origin in the middle of its underside. */
export function slab(w, h, height, { bevel = 3.5, corner = 5 } = {}) {
  const pos = [], nor = [], info = [], idx = []; const seg = 4; const b = Math.min(bevel, height / 2), r = Math.max(corner, b + .5);
  const rings = [[0, 0, 0, 0], [0, height - b, 0, .15], [b * .134, height - b * .5, .5, 1], [b * .5, height - b * .134, .866, 1], [b, height, 1, .1]];
  const around = [];
  for (const [sx, sy, from] of [[1, -1, -Math.PI / 2], [1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI]]) for (let i = 0; i <= seg; i++) { const t = from + (i / seg) * Math.PI / 2; around.push([sx * (w / 2 - r), sy * (h / 2 - r), Math.cos(t), Math.sin(t)]); }
  const n = around.length;
  for (const [inset, z, nz, edge] of rings) for (const [x, y, dx, dy] of around) { pos.push(x + dx * (r - inset), y + dy * (r - inset), z); const f = Math.sqrt(1 - nz * nz); nor.push(dx * f, dy * f, nz); info.push(edge, 0); }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, c = k * n + ((i + 1) % n); idx.push(a, c, a + n, c, c + n, a + n); }
  const cap = (z, up, top) => { const start = pos.length / 3; pos.push(0, 0, z); nor.push(0, 0, up); info.push(0, top); for (const [x, y, dx, dy] of around) { const k = up > 0 ? r - b : r; pos.push(x + dx * k, y + dy * k, z); nor.push(0, 0, up); info.push(0, top); } for (let i = 0; i < n; i++) { const a = start + 1 + i, c = start + 1 + ((i + 1) % n); if (up > 0) idx.push(start, a, c); else idx.push(start, c, a); } };
  cap(height, 1, 1); cap(0, -1, 0);
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), info: new Float32Array(info), idx: new Uint32Array(idx), w, h, height };
}

const srgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2); };

export function createWorld(canvas, { finishes = '/assets/finishes', onReady } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, powerPreference: 'high-performance' });
  if (!gl) return null;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const program = (v, f) => {
    const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, v)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getShaderInfoLog(gl.getAttachedShaders(p)[1]) || 'shader');
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
  };
  const body = program(BODY_VERT, FRAG), shadow = program(SHADOW_VERT, NOTHING), tall = program(HEIGHT_VERT, HEIGHT_FRAG), blur = program(QUAD_VERT, BLUR_FRAG), grain = program(DUST_VERT, DUST_FRAG);
  let W = 1, H = 1, dpr = 1, area = [0, 0, 1], lost = false;
  const none = gl.createVertexArray();

  // Shadow picture, read twice: once compared, once as plain distance.
  const SIZE = Math.min(3072, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  const depth = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, depth); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SIZE, SIZE);
  const compared = gl.createSampler(), plain = gl.createSampler();
  for (const [s, f] of [[compared, gl.LINEAR], [plain, gl.NEAREST]]) { gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, f); gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, f); gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  gl.samplerParameteri(compared, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.samplerParameteri(compared, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shadowTarget = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);

  // Small, soft picture of how tall things are: darkens corners where little sky gets in.
  const AW = 512, AH = 320;
  const soft = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, AW, AH); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; });
  const softDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, softDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, AW, AH); gl.bindFramebuffer(gl.FRAMEBUFFER, soft[0].f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, softDepth);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const textures = new Map(), coming = new Map();
  const texture = (name, kind) => {
    const url = `${finishes}/${name}-${kind}.webp`; if (textures.has(url)) return textures.get(url);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(kind === 'normal' ? [128, 128, 255, 255] : [150, 150, 150, 255])); textures.set(url, t);
    coming.set(url, fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((img) => { if (lost) return; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const e = gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(gl.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 4); img.close(); onReady?.(); }).catch(() => {}));
    return t;
  };

  const upload = (m) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const made = [];
    for (const [i, data, n] of [[0, m.pos, 3], [1, m.nor, 3], [2, m.info, 2]]) { const b = gl.createBuffer(); made.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0); }
    const e = gl.createBuffer(); made.push(e); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, count: m.idx.length, free() { gl.deleteVertexArray(vao); made.forEach((x) => gl.deleteBuffer(x)); } };
  };
  const floor = upload({ pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), nor: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), info: new Float32Array(8), idx: new Uint32Array([0, 1, 2, 1, 3, 2]) });
  const dustData = new Float32Array(240 * 6); const dustVao = gl.createVertexArray(), dustBuf = gl.createBuffer(); gl.bindVertexArray(dustVao); gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf); gl.bufferData(gl.ARRAY_BUFFER, dustData.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16); gl.bindVertexArray(null);

  const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const place = (P, b) => { gl.uniformMatrix3fv(P.u.u_rot, false, b.rot || ID); gl.uniform3f(P.u.u_pos, b.x, b.y, b.z || 0); gl.uniform3f(P.u.u_pivot, 0, 0, b.pivot || 0); };
  const each = (list, P) => { for (const b of list) { place(P, b); gl.bindVertexArray(b.gpu.vao); gl.drawElements(gl.TRIANGLES, b.gpu.count, gl.UNSIGNED_INT, 0); } };

  return {
    gl, slab, upload,
    /** Loads the pictures of a material before it is needed. Resolves when they are there. */
    prepare(name) { return name in BODIES ? Promise.all(['color', 'normal', 'rough'].map((k) => { texture(name, k); return coming.get(`${finishes}/${name}-${k}.webp`); })) : Promise.resolve([]); },
    get size() { return { W, H, dpr }; },
    resize(w, h, ratio) { W = w; H = h; dpr = ratio; canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); area = [-60, -60, Math.max(w, h) + 120]; },
    /** Draws one picture. blocks: [{ gpu, x, y, z, rot, pivot, body, dom, tint }]. clip: [left, right] in pixels, for comparing two pages. */
    draw(blocks, { dust = [], centre = [W / 2, H / 2], clip = null, keep = false, dustColor = [.8, .79, .76] } = {}) {
      if (lost) return;
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.CULL_FACE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowTarget); gl.viewport(0, 0, SIZE, SIZE); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(shadow.p); gl.uniform3fv(shadow.u.u_area, area); each(blocks, shadow);
      gl.bindFramebuffer(gl.FRAMEBUFFER, soft[0].f); gl.viewport(0, 0, AW, AH); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(tall.p); gl.uniform2f(tall.u.u_view, W, H); each(blocks, tall);
      gl.disable(gl.DEPTH_TEST); gl.useProgram(blur.p); gl.bindVertexArray(none); gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, null); gl.uniform1i(blur.u.u_tex, 0);
      for (const [from, to, sx, sy] of [[0, 1, 2.6 / (W + 2 * MARGIN), 0], [1, 0, 0, 2.6 / (H + 2 * MARGIN)]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, soft[to].f); gl.bindTexture(gl.TEXTURE_2D, soft[from].t); gl.uniform2f(blur.u.u_step, sx, sy); gl.drawArrays(gl.TRIANGLES, 0, 3); }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.DEPTH_TEST);
      if (clip) { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(clip[0] * dpr), 0, Math.max(0, Math.round((clip[1] - clip[0]) * dpr)), canvas.height); }
      if (!keep || clip) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
      const P = body; gl.useProgram(P.p); gl.uniform3f(P.u.u_cam, centre[0], centre[1], VIEW); gl.uniform2f(P.u.u_view, W, H); gl.uniform3fv(P.u.u_area, area);
      for (const [unit, name, t, s] of [[0, 'u_shadow', depth, compared], [1, 'u_shadowZ', depth, plain], [2, 'u_ao', soft[0].t, null]]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.bindSampler(unit, s); gl.uniform1i(P.u[name], unit); }
      gl.uniform1i(P.u.u_color, 3); gl.uniform1i(P.u.u_normal, 4); gl.uniform1i(P.u.u_rough, 5);
      for (const b of blocks) {
        const m = BODIES[b.body] || BODIES.concrete;
        gl.uniform1i(P.u.u_kind, b.dom ? 1 : 2); gl.uniform1f(P.u.u_gloss, m.coat); gl.uniform4f(P.u.u_surface, m.metal, m.rough, m.coat, m.bump); gl.uniform4fv(P.u.u_chip, m.chip); gl.uniform1f(P.u.u_tile, b.tile || 512); gl.uniform2f(P.u.u_shift, b.shift?.[0] || 0, b.shift?.[1] || 0);
        const picture = b.body in BODIES && !b.plain; gl.uniform1f(P.u.u_texture, picture ? 1 : 0); gl.uniform3fv(P.u.u_tint, b.tint ? srgb(b.tint) : [1, 1, 1]);
        if (picture) ['color', 'normal', 'rough'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE3 + i); gl.bindTexture(gl.TEXTURE_2D, texture(b.body, k)); });
        place(P, b); gl.bindVertexArray(b.gpu.vao); gl.drawElements(gl.TRIANGLES, b.gpu.count, gl.UNSIGNED_INT, 0);
      }
      gl.uniform1i(P.u.u_kind, 0); gl.uniformMatrix3fv(P.u.u_rot, false, [W * 1.4, 0, 0, 0, H * 1.4, 0, 0, 0, 1]); gl.uniform3f(P.u.u_pos, -W * .2, -H * .2, 0); gl.uniform3f(P.u.u_pivot, 0, 0, 0); gl.bindVertexArray(floor.vao); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0);
      if (dust.length) {
        const n = Math.min(dust.length, 240); for (let i = 0; i < n; i++) { const g = dust[i]; dustData.set([g.x, g.y, g.z, g.r, g.a, g.s], i * 6); }
        gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dustData, 0, n * 6); gl.useProgram(grain.p); gl.uniform3f(grain.u.u_cam, centre[0], centre[1], VIEW); gl.uniform2f(grain.u.u_view, W, H); gl.uniform1f(grain.u.u_dpr, dpr); gl.uniform3fv(grain.u.u_dust, dustColor);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.bindVertexArray(dustVao); gl.drawArrays(gl.POINTS, 0, n); gl.depthMask(true); gl.disable(gl.BLEND);
      }
      gl.bindVertexArray(null); gl.disable(gl.SCISSOR_TEST);
    },
    destroy() { lost = true; gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
