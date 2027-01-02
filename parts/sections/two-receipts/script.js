// Two receipts. A glossy counter seen from 61 degrees, two thin till receipts lying on it. Each receipt is a strip whose side view is one curve
// (flat, a bend over the edge, hanging, a curl on the floor), so print, light and shadow follow the same line. WebGL2: a ray-cast counter, a low
// resolution shadow pass worked out from the curves, then the two strips with the print as a texture. Nothing is drawn while nothing moves.
const P = 'mt-two-receipts';
const ZF = 580, RC = 14, ZT = 24, PW = 330, PITCH = 24, ROW0 = 106, M = 18, TX = 2, TEXH = 860, NU = 10, MAXN = 7;
const E = (61 * Math.PI) / 180, SE = Math.sin(E), CE = Math.cos(E);
const DEF = {
  rows: 'Base price | $40.00 | $40.00 ; Setup | $0.00 | $9.00 ; Support | $0.00 | $6.00 ; Updates | $0.00 | $4.00 ; Storage | $2.00 | $2.00',
  hidden: 'Service fee | $4.50 ; Booking fee | $3.20 ; Card fee | $2.10 ; Admin fee | $1.80 ; Handling | $5.40 ; Convenience fee | $3.60 ; This receipt fee | $0.99',
  heads: 'Yours | The others', red: '#D3262A',
};
const MONO = '"Chivo Mono", monospace', BIG = '"Big Shoulders", sans-serif';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - (1 - t) ** 3;
const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ------------------------------------------------------------------------------------------------ shaders
const COMMON = `#version 300 es
precision highp float; precision highp int;
const float SE=0.87462,CE=0.48481,EL=1.06465;
uniform vec2 uRes; uniform float uK,uOx; uniform vec4 uG,uW;
const vec3 LD=vec3(-0.50,0.74,0.45); const vec3 VR=vec3(0.,-0.87462,-0.48481);
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h11(i),h11(i+1.),f);}
int castRay(vec2 px,out vec3 P,out vec3 N){
  float X=(px.x-uOx)/uK,q=px.y/uK,Zf=uG.x,R=uG.y,Hc=uG.z,best=-1e9,Zt=q/SE; int id=-1; P=vec3(X,0.,Zt); N=vec3(0.,1.,0.);
  if(Zt<=Zf-R){best=Zt*CE;id=0;}
  vec2 C=vec2(Zf-R,-R); float m=q-(SE*C.x-CE*C.y);
  if(abs(m)<=R){float a=EL-asin(m/R); if(a>=0.&&a<=1.5708){vec3 Pc=vec3(X,C.y+R*sin(a),C.x+R*cos(a)); float d=Pc.y*SE+Pc.z*CE; if(d>best){best=d;id=1;P=Pc;N=vec3(0.,sin(a),cos(a));}}}
  float Yf=(Zf*SE-q)/CE; if(Yf<=-R&&Yf>=-Hc){float d=Yf*SE+Zf*CE; if(d>best){best=d;id=2;P=vec3(X,Yf,Zf);N=vec3(0.,0.,1.);}}
  float Zl=(q-Hc*CE)/SE; if(Zl>=Zf){float d=-Hc*SE+Zl*CE; if(d>best){best=d;id=3;P=vec3(X,-Hc,Zl);N=vec3(0.,1.,0.);}}
  if(id==0){P=vec3(X,0.,Zt);N=vec3(0.,1.,0.);}
  return id;}
vec3 tone(vec3 c){c=mix(c,.8+.2*(1.-exp(-(c-.8)*5.)),step(.8,c)); return pow(max(c,0.),vec3(1./2.2));}
`;
const FULL = `#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const BG = `${COMMON}
uniform vec3 uPaint; uniform sampler2D uSh; uniform float uDpr; uniform vec2 uHang; out vec4 o;
const float LIP=46.;
/** What a mirror sees in this room: a bright window high on the left, a pale ceiling, a dark floor. */
vec3 room(vec3 r){ float up=smoothstep(-.35,.75,r.y); vec3 c=mix(vec3(.035,.045,.04),vec3(.62,.66,.64),up*up); return c+vec3(1.5,1.46,1.38)*smoothstep(.50,.62,r.y)*(1.-smoothstep(.80,.93,r.y)); }
void main(){
  vec2 px=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr; vec3 P,N; int id=castRay(px,P,N);
  vec2 sh=texture(uSh,vec2(px.x/uRes.x,1.-px.y/uRes.y)).rg; vec3 col; float one=1./uK;
  float lip=-uG.y-P.y; bool metal=id==1||(id==2&&lip<LIP);
  // the hanging paper throws a narrow shadow on the counter's front, wider further down
  float drop=clamp(lip/uG.z,0.,1.),far_=5.+22.*drop,hang=id>=1&&id<3?smoothstep(uHang.y-2.,uHang.y+1.,P.x)*(1.-smoothstep(uHang.y+far_*.35,uHang.y+far_*1.5,P.x)):0.;
  float under=id>=1&&id<3?smoothstep(uHang.x-7.,uHang.x,P.x)*(1.-smoothstep(uHang.y,uHang.y+4.,P.x)):0.;
  if(metal){ // ribbed chrome
    if(id==2){ float n=lip/LIP*4.,f=fract(n),a=(f-.5)*2.; N=normalize(vec3(0.,-a*.95,max(.16,1.-a*a*.72))); float groove=smoothstep(.0,.10,f)*(1.-smoothstep(.90,1.,f)); col=room(reflect(VR,N))*mix(.16,.92,groove); }
    else col=room(reflect(VR,N))*.92;
    col*=.90+.10*vn(vec2(P.x*.004,P.y*.02)); col*=1.-.62*hang; col*=1.-.5*under;
  } else if(id==3){ // the floor: polished tiles
    vec2 t=vec2(P.x-40.,P.z-uG.x+6.)/118.; vec2 c=floor(t),f=abs(fract(t)-.5); float dark=mod(c.x+c.y,2.),g=smoothstep(.5-.012-one*.008,.5-.012+one*.004,max(f.x,f.y));
    vec3 a=mix(vec3(.74,.72,.66),vec3(.006,.009,.008),dark)*(.94+.12*h21(c+3.)); a=mix(a,vec3(.05,.055,.05),g*.85);
    float ao=mix(.30,1.,smoothstep(0.,95.,P.z-uG.x)); col=a*(.30*ao*(1.-.5*sh.g)+.62*ao*(1.-.80*sh.r)); col+=(.010+.035*smoothstep(20.,150.,P.z-uG.x))*vec3(.9,1.,.95)*(1.-g)*ao;
  } else { // lacquered board
    float b=vn1(P.z*1.25+vn(vec2(P.x*.004,P.z*.02))*3.); vec3 alb=uPaint; if(id==0) alb*=1.+(b-.5)*.018;
    float nl=max(dot(N,LD),0.),light=id==2?mix(.42,1.,smoothstep(uG.z-LIP-10.,0.,lip-LIP))*smoothstep(-6.,60.,lip-LIP+26.):1.;
    col=alb*(.25*(1.-.55*sh.g)+.95*nl*(1.-.80*sh.r)*(1.-.62*hang)*(1.-.5*under))*light;
    if(id==0){ // the room is mirrored softly at the far side, two window panes lie on the lacquer
      float d=clamp(P.z/uG.x,0.,1.),blur=10.+46.*d; vec2 q=vec2(P.x+P.z*.16,P.z);
      float pane=0.; for(int i=0;i<2;i++){ float x0=uW.w+float(i)*232.; pane+=smoothstep(x0-blur*.4,x0+blur*.4,q.x)*(1.-smoothstep(x0+212.-blur*.4,x0+212.+blur*.4,q.x)); }
      col+=vec3(.92,1.,.96)*((1.-smoothstep(0.,.95,d))*.028+pane*(1.-smoothstep(.10,.86,d))*.085)*(1.-.45*sh.r)*(1.-.4*sh.g); }
  }
  vec2 q=px/uRes-.5; col*=1.-.16*dot(q,q);
  o=vec4(tone(col)+(h21(gl_FragCoord.xy)-.5)/255.,1.);}`;
const SHADOW = `${COMMON}
uniform vec4 uSeg[100],uBox[2]; uniform ivec2 uCnt; uniform float uSc; uniform vec2 uSz; out vec4 o;
void main(){
  vec2 px=vec2(gl_FragCoord.x,uSz.y-gl_FragCoord.y)/uSc; vec3 P,N; int id=castRay(px,P,N); float pl;
  if(id==0) pl=0.; else if(id==3) pl=-uG.z; else {o=vec4(0.,0.,0.,1.);return;}
  float lamp=0.,ao=0.;
  for(int r=0;r<2;r++){
    int a=r==0?0:uCnt.x,n=r==0?uCnt.x:uCnt.y; float xa=uBox[r].x,xb=uBox[r].y;
    if(P.x<xa-130.||P.x>xb+230.) continue;
    for(int i=0;i<100;i++){ if(i>=n) break; vec4 s=uSeg[a+i]; float ha=max(s.y-pl,0.),hb=max(s.w-pl,0.);
      if(s.y-pl<-.5&&s.w-pl<-.5) continue;
      float za=s.x-.60811*ha,zb=s.z-.60811*hb,dz=zb-za,t=abs(dz)>.5?clamp((P.z-za)/dz,0.,1.):.5,hm=mix(ha,hb,t);
      float g=.6+.2*hm,xs=.67568*hm,lo=min(za,zb),hi=max(za,zb);
      float cx=smoothstep(xa+xs-g,xa+xs+g,P.x)*(1.-smoothstep(xb+xs-g,xb+xs+g,P.x));
      lamp+=smoothstep(lo-g,lo+g,P.z)*(1.-smoothstep(hi-g,hi+g,P.z))*cx/(1.+hm/55.);
      float dv=s.z-s.x,t2=abs(dv)>.5?clamp((P.z-s.x)/dv,0.,1.):.5,h2=mix(ha,hb,t2);
      float g2=2.2+.5*h2,l2=min(s.x,s.z),u2=max(s.x,s.z);
      float cx2=smoothstep(xa-g2,xa+g2,P.x)*(1.-smoothstep(xb-g2,xb+g2,P.x));
      ao+=smoothstep(l2-g2,l2+g2,P.z)*(1.-smoothstep(u2-g2,u2+g2,P.z))*cx2/(1.+h2/5.); } }
  lamp=min(lamp,1.); ao=min(ao,1.);
  o=vec4(lamp,ao,0.,1.);}`;
const PAPER_V = `#version 300 es
in vec3 aP; in vec3 aN; in vec2 aUS; uniform vec2 uRes; uniform float uK,uOx; out vec3 vP; out vec3 vN; out vec2 vUS;
void main(){ vP=aP; vN=aN; vUS=aUS; float d=aP.y*0.87462+aP.z*0.48481;
  gl_Position=vec4((uOx+uK*aP.x)/uRes.x*2.-1.,1.-uK*(aP.z*0.87462-aP.y*0.48481)/uRes.y*2.,-d/2000.,1.);}`;
const PAPER_F = `${COMMON}
in vec3 vP; in vec3 vN; in vec2 vUS; uniform sampler2D uTex; uniform vec4 uA,uB,uC; uniform vec3 uPaper; out vec4 o;
void main(){
  vec3 C=vec3(0.,SE,CE),Nn=normalize(vN); bool pr=dot(Nn,C)>0.; vec3 Nv=pr?Nn:-Nn; float s=vUS.y,u=vUS.x;
  float tooth=abs(fract(u*11.+uC.z)-.5)*2.*9.,alpha=smoothstep(-.5,.5,(uB.w-tooth-s)/max(fwidth(s),1e-3));
  if(alpha<=0.) discard;
  float sc=s+(s>=uA.z?uA.w:0.); vec4 ink=vec4(0.);
  if(pr&&sc>=0.&&sc<uA.y){ ink=texture(uTex,vec2(u,sc/uA.y)); float b=(sc-uB.x)/${PITCH}.; if(b>=0.&&b<1.) ink*=1.-smoothstep(uB.y-.06,uB.y+.06,b);
    ink*=(1.-smoothstep(uC.y-5.,uC.y,sc))*mix(mix(1.,.84,smoothstep(110.,uB.z-144.,sc)),1.,smoothstep(uB.z-138.,uB.z-120.,sc)); }
  vec3 inkc=ink.a>.002?pow(ink.rgb/ink.a,vec3(2.2)):vec3(0.); vec3 alb=uPaper*(1.-ink.a)+inkc*ink.a;
  float nl=max(dot(Nv,LD)+.10,0.)/1.10,lamp=.92*nl;
  float hemi=.20+.11*Nv.y,fill=.20*max(dot(Nv,normalize(vec3(.35,.25,.90))),0.);
  float d=99.; if(vP.z<uG.x-uG.y+2.) d=min(d,max(vP.y,0.)); if(vP.y<-uG.y) d=min(d,max(vP.z-uG.x,0.)); if(vP.z>uG.x) d=min(d,max(vP.y+uG.z,0.));
  float ao=mix(.8,1.,smoothstep(0.,9.,d));
  vec3 col=alb*((hemi+fill)*ao+lamp);
  float e=min(u,1.-u)*uA.x,rim=1.-smoothstep(.45,1.2,e); col=mix(col,col*(u<.5?1.07:.6),rim*.85);
  col=tone(col)+(h21(gl_FragCoord.xy)-.5)/255.; o=vec4(col*alpha,alpha);}`;

// ------------------------------------------------------------------------------------------------ small helpers
const parse = (text, min) => String(text || '').split(/;|\\n|\n/).map((r) => r.split('|').map((s) => s.trim())).filter((r) => r[0] && r.length >= min).slice(0, MAXN);
function numOf(str) {
  const m = /\d[\d.,' ]*/.exec(String(str || '')); if (!m) return null;
  let s = m[0].trim().replace(/['\s]/g, ''); const d = s.lastIndexOf('.'), c = s.lastIndexOf(',');
  if (d >= 0 && c >= 0) s = d > c ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (c >= 0) s = /,\d{3}$/.test(s) && s.split(',').length === 2 ? s.replace(',', '') : s.replace(',', '.');
  else if (d >= 0 && /\.\d{3}$/.test(s) && s.split('.').length > 2) s = s.replace(/\./g, '');
  return parseFloat(s);
}
function formatOf(list) {
  const s = list.find((x) => /\d/.test(x)) || '$0.00', m = /^(\D*?)(\d[\d.,' ]*\d|\d)(\D*)$/.exec(s.trim()); if (!m) return { pre: '', suf: '', d: 2, dec: '.', grp: '' };
  const n = m[2], i = Math.max(n.lastIndexOf('.'), n.lastIndexOf(',')), tail = i >= 0 ? n.length - i - 1 : 0, dec = i >= 0 && tail <= 2 ? n[i] : '.';
  return { pre: m[1], suf: m[3], d: i >= 0 && tail <= 2 ? tail : 0, dec, grp: /[.,]/.test(n) && n.includes(dec === '.' ? ',' : '.') ? (dec === '.' ? ',' : '.') : '' };
}
const money = (f, v) => { let [a, b] = Math.abs(v).toFixed(f.d).split('.'); if (f.grp) a = a.replace(/\B(?=(\d{3})+$)/g, f.grp); return `${v < 0 ? '-' : ''}${f.pre}${a}${b ? f.dec + b : ''}${f.suf}`; };
const cvs = document.createElement('canvas'); cvs.width = cvs.height = 1;
const cvx = cvs.getContext('2d', { willReadFrequently: true });
function rgbOf(css, fb) { if (!css || !String(css).trim()) return fb; cvx.clearRect(0, 0, 1, 1); cvx.fillStyle = '#010203'; cvx.fillStyle = String(css).trim(); cvx.fillRect(0, 0, 1, 1); const d = cvx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; }
const lin = (c) => c.map((v) => (v / 255) ** 2.2);
const luma = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

export function mount(root, options = {}) {
  let o = { ...DEF, ...options };
  const title = root.querySelector(`.${P}__title`), btn = root.querySelector(`.${P}__more`), live = root.querySelector(`.${P}__live`), table = root.querySelector(`.${P}__table`);
  const keepTable = table.cloneNode(true);
  const reduceQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas'); canvas.className = `${P}__gl`; canvas.setAttribute('aria-hidden', 'true'); root.insertBefore(canvas, root.firstChild);
  let gl = null, W = 0, H = 0, G = null, dpr = 1, gone = false, vis = false, ready = false, lost = false, raf = 0, dGeom = true, texDirty = [true, true], started = false, scrolled = false, autoDone = false;
  let rows = [], hid = [], heads = ['Yours', 'The others'], fmt = formatOf([]), n = 0, N = 0, n0 = 0, paint = [0.043, 0.37, 0.27], red = '#D3262A';
  const struck = new Map(); let focusKey = '', hoverKey = '';
  let plan = [], step = null, nextAt = 0, pulse = 0, pulseAt = 0, opening = null, off = 0, insS = 0, burn = 2, front = 1e5;
  let prog = {}, R = [], shFbo = null, shTex = null, shW = 0, shH = 0, vaoEmpty = null;
  const segData = new Float32Array(400), segCnt = [0, 0], boxes = [0, 0];

  // ---------------------------------------------------------------------------------------------- the model: rows, hidden costs, totals
  function setModel() {
    rows = parse(o.rows, 1).map((r) => ({ name: r[0], a: r[1] || '', b: r[2] || r[1] || '' }));
    hid = parse(o.hidden, 2).map((r) => ({ name: r[0], b: r[1] }));
    const h = String(o.heads || '').split('|').map((s) => s.trim()); heads = [h[0] || 'Yours', h[1] || 'The others'];
    fmt = formatOf([...rows.flatMap((r) => [r.a, r.b]), ...hid.map((x) => x.b)]);
    N = hid.length; n0 = Math.min(N, 3); n = clamp(n, n0, N);
    if (reduceQ.matches) n = N;
    const keys = new Set([...rows.map((_, i) => `r${i}`), ...hid.map((_, j) => `h${j}`)]); for (const k of [...struck.keys()]) if (!keys.has(k)) struck.delete(k);
    plan = []; step = null; off = 0; burn = 2;
  }
  const val = (s) => { const v = numOf(s); return v == null || Number.isNaN(v) ? 0 : v; };
  const total = (rec) => rows.reduce((t, r, i) => t + (struck.has(`r${i}`) ? 0 : val(rec ? r.b : r.a)), 0) + (rec ? hid.slice(0, n).reduce((t, h, j) => t + (struck.has(`h${j}`) ? 0 : val(h.b)), 0) : 0);
  const yAfter = (rec) => ROW0 + PITCH * (rows.length + (rec ? n : 0));
  const nameOf = (k) => (k[0] === 'r' ? rows[+k.slice(1)]?.name : hid[+k.slice(1)]?.name) || '';

  function renderTable() {
    const had = table.contains(document.activeElement) ? document.activeElement.dataset.k : '';
    const tb = document.createElement('tbody'); const add = (k, name, a, b) => {
      const tr = document.createElement('tr'), th = document.createElement('th'), t1 = document.createElement('td'), t2 = document.createElement('td'), t3 = document.createElement('td'), cb = document.createElement('input');
      th.scope = 'row'; th.textContent = name; t1.textContent = a; t2.textContent = b; cb.type = 'checkbox'; cb.dataset.k = k; cb.checked = struck.has(k); cb.setAttribute('aria-label', `Cross out ${name}`);
      t3.appendChild(cb); tr.append(th, t1, t2, t3); tb.appendChild(tr);
    };
    rows.forEach((r, i) => add(`r${i}`, r.name, r.a, r.b)); hid.slice(0, n).forEach((h, j) => add(`h${j}`, h.name, 'none', h.b));
    const old = table.querySelector('tbody'), tf = table.querySelector('tfoot'); if (old) old.replaceWith(tb); else table.appendChild(tb);
    if (tf) { const c = tf.querySelectorAll('td'); c[0].textContent = money(fmt, total(0)); c[1].textContent = money(fmt, total(1)); }
    if (had) { const el = table.querySelector(`[data-k="${had}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  // ---------------------------------------------------------------------------------------------- layout: where the camera stands
  function layout() {
    const narrow = W < 720, t = clamp((H - 300) / 700, 0, 1), ftop = lerp(0.84, 0.65, t), ffloor = lerp(0.1, 0.14, t), gap = narrow ? -0.06 * PW : 96;
    const reserve = narrow ? 0 : 0.042 * W + 200, kW = ((W - reserve - (narrow ? 0.04 * W : 0.04 * W)) / (2 * PW + gap)), kH = ((ftop * H) - 0) / (ZF * SE);
    const k = clamp(Math.min(kH, kW), 0.1, 1.05), top = ZF * SE * k, floorPx = Math.max(ffloor * H, k * 78), Hc = clamp((H - top - floorPx) / (CE * k), 70, 900);
    const ox = narrow ? W / 2 : clamp(W * 0.545, reserve + k * (PW + gap / 2), W - 0.03 * W - k * (PW + gap / 2));
    G = { k, ox, Hc, gap, narrow, xL: -(gap / 2 + PW), xR: gap / 2, floorPx, lift: narrow ? 0.9 : 0 };
    const col = Math.max(120, ox - k * (PW + gap / 2) - 0.042 * W - 26);
    root.style.setProperty('--col', `${Math.round(col)}px`);
    if (narrow || col < 150) root.setAttribute('data-narrow', ''); else root.removeAttribute('data-narrow');
    const len = (title.textContent || '').trim().length; root.style.setProperty('--fit', String(clamp(15 / Math.max(len, 1), 0.5, 1).toFixed(2)));
    root.style.setProperty('--btn-top', `${Math.round(title.offsetTop + title.offsetHeight + 26)}px`);
    root.style.setProperty('--btn-bottom', `${Math.round(Math.max(10, (G.floorPx - 48) / 2))}px`);
    dGeom = true;
  }

  // ---------------------------------------------------------------------------------------------- the profile curve of a receipt: flat, bend, hang, bend, floor, curl
  function prof(rec) {
    const p = { s: [], z: [], y: [], t: [], coil: 0 }; const R1 = RC + 0.4, R2 = 18; let s = rec ? -380 : 0, z = ZT + s, y = 0.4, th = 0;
    const push = () => { p.s.push(s); p.z.push(z); p.y.push(y); p.t.push(th); };
    const run = (len, ds, kf) => { const c = Math.max(1, Math.ceil(len / ds)), h = len / c; for (let i = 0; i < c; i++) { const k = kf ? kf() : 0, tm = th + 0.5 * k * h; z += Math.cos(tm) * h; y += Math.sin(tm) * h; th += k * h; s += h; push(); } };
    const spiral = (len, rho0, pitch, rmin) => { const t0 = th; p.coil = p.s.length; run(len, 2.5, () => 1 / Math.max(rho0 - (pitch * (th - t0)) / (2 * Math.PI), rmin)); };
    push();
    if (!rec) { const end = yAfter(0) + 118 + 50; run(end - 62 - s, 12); p.curl = p.s.length - 1; spiral(62, 90, 12, 40); }
    else {
      const sB = ZF - RC - ZT; run(sB - s, 14); p.bend = p.s.length - 1; run((Math.PI / 2) * R1, 2.5, () => -1 / R1);
      run(Math.max(4, y - (-G.Hc + R2)), 14); run((Math.PI / 2) * R2, 2.5, () => 1 / R2); run(20, 10); p.fl = p.s.length - 1;
      spiral(196 + PITCH * (n - (step ? off / PITCH : 0)), 27, 8, 9);
    }
    const wv = rec ? [[150, 74, 12], [392, 56, 8]] : [[104, 60, 9], [250, 40, 5]], lim = rec ? p.s[p.bend] - 30 : p.s[p.curl] - 6;
    for (let i = 0; i < p.s.length; i++) { const f = 1 - smooth(lim - 40, lim, p.s[i]); let w = 0; for (const [c, sg, a] of wv) w += a * Math.exp(-(((p.s[i] - c) / sg) ** 2)); if (p.s[i] < lim) p.y[i] += w * f; }
    return p;
  }

  // ---------------------------------------------------------------------------------------------- graphics
  function compile(type, src) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { return null; } return sh; }
  function program(vs, fs) {
    const a = compile(gl.VERTEX_SHADER, vs), b = compile(gl.FRAGMENT_SHADER, fs); if (!a || !b) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, a); gl.attachShader(pr, b); gl.linkProgram(pr); gl.deleteShader(a); gl.deleteShader(b);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { return null; }
    pr.u = {}; const c = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); for (let i = 0; i < c; i++) { const nm = gl.getActiveUniform(pr, i).name.replace(/\[0\]$/, ''); pr.u[nm] = gl.getUniformLocation(pr, nm); }
    return pr;
  }
  function initGL() {
    gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false, depth: true });
    if (!gl) return false;
    prog = { bg: program(FULL, BG), sh: program(FULL, SHADOW), paper: program(PAPER_V, PAPER_F) }; if (!prog.bg || !prog.sh || !prog.paper) return false;
    vaoEmpty = gl.createVertexArray(); const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    R = [0, 1].map(() => {
      const r = { cv: document.createElement('canvas'), vao: gl.createVertexArray(), vbo: gl.createBuffer(), ibo: gl.createBuffer(), tex: gl.createTexture(), count: 0, end: 0, p: null };
      r.cv.width = PW * TX; r.cv.height = TEXH * TX; r.g = r.cv.getContext('2d');
      gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      gl.bindVertexArray(r.vao); gl.bindBuffer(gl.ARRAY_BUFFER, r.vbo); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.ibo);
      const at = (nm, size, offs) => { const l = gl.getAttribLocation(prog.paper, nm); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 32, offs * 4); };
      at('aP', 3, 0); at('aN', 3, 3); at('aUS', 2, 6); gl.bindVertexArray(null); return r;
    });
    shTex = gl.createTexture(); shFbo = gl.createFramebuffer(); shW = 0; texDirty = [true, true]; dGeom = true; return true;
  }
  function sizeCanvas() {
    dpr = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    if (shW !== W || shH !== H) {
      shW = W; shH = H; gl.bindTexture(gl.TEXTURE_2D, shTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, shW, shH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
  }
  const camera = (pr) => { const u = pr.u; gl.uniform2f(u.uRes, W, H); gl.uniform1f(u.uK, G.k); gl.uniform1f(u.uOx, G.ox); gl.uniform4f(u.uG, ZF, RC, G.Hc, 0); gl.uniform4f(u.uW, 0, 0, 0, G.xL - 190); };

  function buildGeom() {
    let a = 0;
    for (const rec of [0, 1]) {
      const r = R[rec], p = prof(rec), xl = rec ? G.xR : G.xL, yaw = rec ? 0 : 0.016, r0end = p.s[p.s.length - 1], cx = xl + PW / 2, rows_ = p.s.length, V = new Float32Array(rows_ * (NU + 1) * 8), Pp = new Float32Array(rows_ * (NU + 1) * 3);
      const lift = rec ? 0 : G.lift;
      for (let i = 0; i < rows_; i++) for (let j = 0; j <= NU; j++) {
        const u = j / NU, bow = 0.9 * (2 * u - 1) ** 2, th = p.t[i], nz = -Math.sin(th), ny = Math.cos(th), q = (i * (NU + 1) + j) * 3, coil = rec && i > p.fl, ph = coil ? 0.085 * smooth(0, 1, (p.s[i] - p.s[p.fl]) / (r0end - p.s[p.fl])) : yaw, zp = coil ? p.z[p.fl] : ZT, dz = p.z[i] + nz * bow - zp, dx = xl + u * PW - cx, cc = Math.cos(ph), ss = Math.sin(ph);
        Pp[q] = cx + dx * cc - dz * ss; Pp[q + 1] = p.y[i] + ny * bow + lift; Pp[q + 2] = zp + dx * ss + dz * cc;
        V[(i * (NU + 1) + j) * 8 + 6] = u; V[(i * (NU + 1) + j) * 8 + 7] = p.s[i];
      }
      for (let i = 0; i < rows_; i++) for (let j = 0; j <= NU; j++) {
        const i0 = Math.max(0, i - 1), i1 = Math.min(rows_ - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(NU, j + 1), A = (i1 * (NU + 1) + j) * 3, B = (i0 * (NU + 1) + j) * 3, C = (i * (NU + 1) + j1) * 3, D = (i * (NU + 1) + j0) * 3;
        const ts = [Pp[A] - Pp[B], Pp[A + 1] - Pp[B + 1], Pp[A + 2] - Pp[B + 2]], tu = [Pp[C] - Pp[D], Pp[C + 1] - Pp[D + 1], Pp[C + 2] - Pp[D + 2]];
        let nx = ts[1] * tu[2] - ts[2] * tu[1], ny = ts[2] * tu[0] - ts[0] * tu[2], nz = ts[0] * tu[1] - ts[1] * tu[0]; const l = Math.hypot(nx, ny, nz) || 1; const v = (i * (NU + 1) + j) * 8, q = (i * (NU + 1) + j) * 3;
        V[v] = Pp[q]; V[v + 1] = Pp[q + 1]; V[v + 2] = Pp[q + 2]; V[v + 3] = nx / l; V[v + 4] = ny / l; V[v + 5] = nz / l;
      }
      const I = new Uint16Array((rows_ - 1) * NU * 6); let t = 0;
      for (let i = 0; i < rows_ - 1; i++) for (let j = 0; j < NU; j++) { const q = i * (NU + 1) + j, w = NU + 1; I[t++] = q; I[t++] = q + 1; I[t++] = q + w; I[t++] = q + 1; I[t++] = q + w + 1; I[t++] = q + w; }
      gl.bindVertexArray(r.vao); gl.bindBuffer(gl.ARRAY_BUFFER, r.vbo); gl.bufferData(gl.ARRAY_BUFFER, V, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, r.ibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, I, gl.DYNAMIC_DRAW); gl.bindVertexArray(null);
      r.count = I.length; r.end = p.s[rows_ - 1]; r.p = p;
      // the curve for the shadows: fewer, longer pieces where it runs straight
      const keep = [0]; let last = 0; const thr = (i) => (rec && i >= p.coil ? 0.55 : 0.13);
      for (let i = 1; i < rows_; i++) if (i === rows_ - 1 || Math.abs(p.t[i] - p.t[last]) > thr(i) || p.s[i] - p.s[last] > 38) { keep.push(i); last = i; }
      segCnt[rec] = Math.min(keep.length - 1, 50);
      for (let m = 0; m < segCnt[rec]; m++) { const i = keep[m], k = keep[m + 1], q = (a + m) * 4; segData[q] = p.z[i]; segData[q + 1] = p.y[i] + lift; segData[q + 2] = p.z[k]; segData[q + 3] = p.y[k] + lift; }
      a += segCnt[rec]; boxes[rec] = [xl, xl + PW];
    }
    shadowPass();
  }
  function shadowPass() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, shFbo); gl.viewport(0, 0, shW, shH); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const pr = prog.sh; gl.useProgram(pr); camera(pr); gl.uniform4fv(pr.u.uSeg, segData);
    gl.uniform4fv(pr.u.uBox, new Float32Array([boxes[0][0], boxes[0][1], 0, 0, boxes[1][0], boxes[1][1], 0, 0]));
    gl.uniform2i(pr.u.uCnt, segCnt[0], segCnt[1]); gl.uniform1f(pr.u.uSc, 1); gl.uniform2f(pr.u.uSz, shW, shH);
    gl.bindVertexArray(vaoEmpty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---------------------------------------------------------------------------------------------- the print: drawn on a canvas, upload as texture
  function fitFont(g, text, wt, size, fam, max) { g.font = `${wt} ${size}px ${fam}`; const w = g.measureText(text).width; if (w > max) { size *= max / w; g.font = `${wt} ${size}px ${fam}`; } return size; }
  function penPath(g, rec, key, y, t) {
    const st = struck.get(key); if (!st) return; const p = clamp(t, 0, 1), sd = st.seed + rec * 3.7, x0 = 11 + rnd(sd) * 4, x1 = PW - 9 - rnd(sd + 1) * 5, sl = (rnd(sd + 2) - 0.5) * 5, bw = (rnd(sd + 3) - 0.5) * 3;
    g.save(); g.strokeStyle = '#243FA8'; g.fillStyle = '#243FA8'; g.lineCap = 'round'; g.globalAlpha = 0.93; g.setLineDash([]);
    const at = (f) => [x0 + (x1 - x0) * f, y - 6 + sl * f + bw * Math.sin(Math.PI * f) + Math.sin(f * 17 + sd) * 0.35];
    const c = Math.max(2, Math.ceil(30 * p)); let prev = at(0); g.beginPath(); g.arc(prev[0], prev[1], 1.7, 0, 7); g.fill();
    for (let i = 1; i <= c; i++) { const f = (i / c) * p, q = at(f); g.lineWidth = 2.3 - 0.9 * f + 0.35 * Math.sin(f * 11 + sd); g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(q[0], q[1]); g.stroke(); prev = q; }
    g.restore();
  }
  function paintTex(rec) {
    const r = R[rec], g = r.g, ink = '#2B2F33', now = performance.now(), pa = pulse > 0 ? easeOut(pulse) : 0;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, r.cv.width, r.cv.height); g.setTransform(TX, 0, 0, TX, 0, 0);
    g.fillStyle = ink; g.strokeStyle = ink; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.setLineDash([]);
    fitFont(g, heads[rec].toUpperCase(), 800, 42, BIG, PW - 2 * M); g.fillText(heads[rec].toUpperCase(), M, 48);
    g.font = `500 19px ${MONO}`; g.fillText('One order, in dollars', M, 72);
    const rule = (y) => { g.save(); g.setLineDash([5, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(M, y); g.lineTo(PW - M, y); g.stroke(); g.restore(); };
    rule(86);
    const line = (i, name, price, key) => {
      const y = ROW0 + PITCH * i; g.lineWidth = 1.3; g.strokeRect(M + 0.65, y - 13.6, 12.7, 12.7); g.font = `500 19px ${MONO}`; g.textAlign = 'right'; g.fillText(price, PW - M, y); const pw = g.measureText(price).width;
      g.textAlign = 'left'; let nm = name; const mx = PW - 2 * M - 26 - pw - 12; while (nm.length > 1 && g.measureText(nm).width > mx) nm = nm.slice(0, -1); if (nm !== name) nm = `${nm.trimEnd()}…`;
      g.fillText(nm, M + 26, y); const nw = g.measureText(nm).width; for (let x = M + 26 + nw + 8; x < PW - M - pw - 8; x += 6) g.fillRect(x, y - 2, 1.5, 1.5);
      if (key === focusKey || key === hoverKey) { g.save(); g.strokeStyle = key === focusKey ? '#243FA8' : 'rgba(36,63,168,.45)'; g.lineWidth = 1.6; g.setLineDash([4, 3]); g.strokeRect(M - 7, y - 18, PW - 2 * M + 14, 25); g.restore(); }
    };
    rows.forEach((x, i) => line(i, x.name, rec ? x.b : x.a, `r${i}`)); if (rec) hid.slice(0, n).forEach((x, j) => line(rows.length + j, x.name, x.b, `h${j}`));
    const ya = yAfter(rec); rule(ya - 12); g.font = `700 19px ${MONO}`; g.fillText('TOTAL', M, ya + 12);
    const txt = money(fmt, total(rec)); g.save(); fitFont(g, txt, 800, 92, BIG, PW - 2 * M); g.textAlign = 'right'; g.translate(PW - M, ya + 112 - 2 * pa); g.scale(1 + 0.08 * pa, 1 + 0.08 * pa); g.fillStyle = rec ? red : ink; g.fillText(txt, 0, 0); g.restore();
    if (rec) { const by = Math.max(ZF - RC - ZT + 8, ya + 134); let x = M, i = 0; g.fillStyle = ink; while (x < PW - M - 4) { const w = [1.5, 3, 1.5, 4.5, 3, 1.5][Math.floor(rnd(i * 3.1) * 6)], gp = 1.5 + rnd(i * 7.7) * 2.2; g.fillRect(x, by, Math.min(w, PW - M - x), 44); x += w + gp; i++; } }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out';
    for (let y = 0; y < r.cv.height; y += 3) { if (rec && y > (ya + 18) * TX && y < (ya + 120) * TX) continue; g.fillStyle = `rgba(0,0,0,${0.02 + 0.08 * rnd(y * 0.37 + rec)})`; g.fillRect(0, y, r.cv.width, 1); }
    g.globalCompositeOperation = 'source-over'; g.setTransform(TX, 0, 0, TX, 0, 0);
    const keyRow = (k) => ROW0 + PITCH * (k[0] === 'r' ? +k.slice(1) : rows.length + +k.slice(1));
    for (const [k, st] of struck) { if (k[0] === 'h' && (!rec || +k.slice(1) >= n)) continue; penPath(g, rec, k, keyRow(k), (now - st.t0) / 180); }
    gl.bindTexture(gl.TEXTURE_2D, r.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, r.cv); gl.generateMipmap(gl.TEXTURE_2D);
  }

  function render() {
    if (!gl || lost || !G || !ready || !W) return;
    if (dGeom) { buildGeom(); dGeom = false; }
    for (const rec of [0, 1]) if (texDirty[rec]) { paintTex(rec); texDirty[rec] = false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearDepth(1);
    let pr = prog.bg; gl.useProgram(pr); camera(pr); gl.uniform3fv(pr.u.uPaint, lin(paint)); gl.uniform1f(pr.u.uDpr, dpr); gl.uniform2f(pr.u.uHang, boxes[1][0], boxes[1][1]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(pr.u.uSh, 1);
    gl.bindVertexArray(vaoEmpty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pr = prog.paper; gl.useProgram(pr); camera(pr); gl.uniform3f(pr.u.uPaper, 0.888, 0.913, 0.931); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(pr.u.uTex, 0);
    for (const rec of [1, 0]) {
      const r = R[rec]; gl.bindTexture(gl.TEXTURE_2D, r.tex); const ins = rec ? insS : 1e5;
      gl.uniform4f(pr.u.uA, G.k * PW, TEXH, ins, rec ? off : 0); gl.uniform4f(pr.u.uB, rec ? insS : -1e5, burn, yAfter(rec) + 124, r.end); gl.uniform4f(pr.u.uC, 0, rec ? front : front * 1.6, rec ? 0.37 : 0.81, 0);
      gl.bindVertexArray(r.vao); gl.drawElements(gl.TRIANGLES, r.count, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  }
  
  // ---------------------------------------------------------------------------------------------- movement
  const active = () => !!(step || plan.length || pulse > 0 || opening || [...struck.values()].some((s) => performance.now() - s.t0 < 200));
  function tick(now) {
    if (opening) { const t = (now - opening) / 800; if (t >= 1) { opening = null; front = 1e5; } else { const x = Math.min(1, t) * 560 / 12, q = Math.floor(x); front = (q + smooth(0, 0.4, x - q)) * 12; } texDirty = [true, true]; }
    if (step) {
      const p = clamp((now - step.t0) / step.dur, 0, 1); off = step.dir * PITCH * (1 - easeOut(p)); burn = step.dir > 0 ? -0.1 + 1.25 * clamp(p * 1.6, 0, 1) : 2; if (p >= 1) { step = null; off = 0; burn = 2; }
      dGeom = true;
    }
    if (!step && plan.length && now >= nextAt) {
      const dir = plan.shift(); const was = n; n = clamp(n + dir, n0, N); if (n === was) { plan = []; } else {
        insS = ROW0 + PITCH * (rows.length + Math.min(was, n)) - 17; step = { dir, t0: now, dur: dir > 0 ? 190 : 100 }; nextAt = now + (dir > 0 ? 400 : 120); pulse = 1; pulseAt = now; renderTable(); say(dir > 0 ? `Printed ${hid[n - 1].name} ${hid[n - 1].b}. Totals: ${money(fmt, total(0))} and ${money(fmt, total(1))}.` : `Drew back to ${money(fmt, total(1))}.`);
        texDirty = [true, true]; dGeom = true; off = dir * PITCH; burn = dir > 0 ? -0.1 : 2;
      }
    }
    if (pulse > 0) { pulse = Math.max(0, 1 - (now - pulseAt) / 220); texDirty = [true, true]; }
    for (const s of struck.values()) if (now - s.t0 < 200) texDirty = [true, true];
  }
  function frame(now) { raf = 0; if (gone) return; tick(now); render(); if (active()) raf = requestAnimationFrame(frame); else { if (texDirty[0] || texDirty[1] || dGeom) { texDirty = [true, true]; render(); } } }
  const wake = () => { if (!raf && vis && ready && !gone) raf = requestAnimationFrame(frame); };
  function say(t) { live.textContent = t; }
  function press() {
    autoDone = true; if (N <= n0) return;
    if (reduceQ.matches) { n = n >= N ? n0 : N; renderTable(); texDirty = [true, true]; dGeom = true; say(`Totals: ${money(fmt, total(0))} and ${money(fmt, total(1))}.`); wake(); return; }
    const back = n >= N || plan.length || step ? n - n0 : 0;
    plan = [...Array(Math.max(0, back)).fill(-1), ...Array(back ? N - n0 : N - n).fill(1)]; nextAt = 0; wake();
  }
  function tickKey(k, on) {
    if (on) struck.set(k, { t0: performance.now(), seed: Math.floor(Math.random() * 9000) }); else struck.delete(k);
    pulse = 1; pulseAt = performance.now(); texDirty = [true, true]; renderTable(); say(`${on ? 'Crossed out' : 'Restored'} ${nameOf(k)}. Totals: ${money(fmt, total(0))} and ${money(fmt, total(1))}.`); wake();
  }

  // ---------------------------------------------------------------------------------------------- pointer: a row of the paper is a checkbox of the table
  function rowAt(e) {
    if (!G) return ''; const b = canvas.getBoundingClientRect(), sx = b.width / W || 1, px = (e.clientX - b.left) / sx, py = (e.clientY - b.top) / sx, X = (px - G.ox) / G.k, Z = py / G.k / SE;
    if (Z > ZF - RC - 8 || step) return ''; const rec = X >= G.xR && X <= G.xR + PW ? 1 : X >= G.xL && X <= G.xL + PW ? 0 : -1; if (rec < 0) return '';
    const i = Math.round((Z - ZT - ROW0 + 6) / PITCH), cnt = rows.length + (rec ? n : 0); if (i < 0 || i >= cnt || Math.abs(Z - ZT - (ROW0 + PITCH * i - 6)) > PITCH / 2) return '';
    return i < rows.length ? `r${i}` : `h${i - rows.length}`;
  }
  const onMove = (e) => { const k = rowAt(e); canvas.style.cursor = k ? 'pointer' : ''; if (k !== hoverKey) { hoverKey = k; texDirty = [true, true]; wake(); } };
  const onLeave = () => { if (hoverKey) { hoverKey = ''; texDirty = [true, true]; wake(); } };
  const onClick = (e) => { const k = rowAt(e); if (!k) return; const cb = table.querySelector(`[data-k="${k}"]`); if (cb) { cb.checked = !cb.checked; tickKey(k, cb.checked); } };
  const onChange = (e) => { const k = e.target?.dataset?.k; if (k) tickKey(k, e.target.checked); };
  const onFocusIn = (e) => { const k = e.target?.dataset?.k; if (k && e.target.matches(':focus-visible')) { focusKey = k; texDirty = [true, true]; wake(); } };
  const onFocusOut = () => { if (focusKey) { focusKey = ''; texDirty = [true, true]; wake(); } };
  const onScroll = () => { scrolled = true; };
  canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerleave', onLeave); canvas.addEventListener('click', onClick);
  table.addEventListener('change', onChange); table.addEventListener('focusin', onFocusIn); table.addEventListener('focusout', onFocusOut); btn.addEventListener('click', press); window.addEventListener('scroll', onScroll, { passive: true });

  // ---------------------------------------------------------------------------------------------- start, resize, fonts, colours
  function colours() {
    const cs = getComputedStyle(root); paint = rgbOf(cs.getPropertyValue('--counter-c'), [11, 94, 69]); red = o.red && /^#[0-9a-f]{6}$/i.test(o.red) ? o.red : DEF.red;
    root.style.setProperty('--on', luma(paint) < 0.5 ? '#F1F6F3' : '#14211B'); texDirty = [true, true];
  }
  function size() {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h || (w === W && h === H)) return false;
    W = w; H = h; layout(); if (gl) sizeCanvas(); return true;
  }
  const ro = new ResizeObserver(() => { if (size() && ready) { dGeom = true; wake(); } });
  const io = new IntersectionObserver((es) => {
    const e = es[es.length - 1]; vis = e.isIntersecting; if (!vis) return;
    if (ready && !started) { started = true; if (!reduceQ.matches) { opening = performance.now(); front = 0; } }
    if (ready && started && !autoDone && scrolled && e.intersectionRatio >= 0.6 && n < N && !reduceQ.matches) press();
    texDirty = [true, true]; dGeom = true; wake();
  }, { threshold: [0, 0.6] });
  const onFonts = () => { if (ready) { texDirty = [true, true]; wake(); } };
  const faces = [`800 40px ${BIG}`, `500 19px ${MONO}`, `700 19px ${MONO}`];
  const loadFaces = () => Promise.race([Promise.all(faces.map((f) => document.fonts.load(f).catch(() => null))), new Promise((res) => setTimeout(res, 1200))]);

  setModel(); renderTable(); colours(); size();
  root.dataset.gl = initGL() ? 'on' : 'flat';
  if (root.dataset.gl === 'flat') { root.classList.add('is-flat'); canvas.remove(); }
  else { sizeCanvas(); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); canvas.addEventListener('webglcontextrestored', () => { lost = false; if (initGL()) { sizeCanvas(); wake(); } }); }
  document.fonts.addEventListener('loadingdone', onFonts); ro.observe(root); io.observe(root);
  loadFaces().then(() => { if (gone) return; ready = true; layout(); texDirty = [true, true]; dGeom = true; if (vis && !started) { started = true; if (!reduceQ.matches) { opening = performance.now(); front = 0; } } if (gl) { sizeCanvas(); render(); wake(); } });

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      if (next.rows !== prev.rows || next.hidden !== prev.hidden || next.heads !== prev.heads) { setModel(); renderTable(); }
      colours(); if (G) layout(); dGeom = true; texDirty = [true, true]; wake();
    },
    replay() { if (!ready) return; autoDone = true; n = n0; plan = Array(N - n0).fill(1); renderTable(); texDirty = [true, true]; dGeom = true; nextAt = 0; wake(); },
    destroy() {
      gone = true; cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect(); document.fonts.removeEventListener('loadingdone', onFonts); window.removeEventListener('scroll', onScroll);
      canvas.removeEventListener('pointermove', onMove); canvas.removeEventListener('pointerleave', onLeave); canvas.removeEventListener('click', onClick);
      table.removeEventListener('change', onChange); table.removeEventListener('focusin', onFocusIn); table.removeEventListener('focusout', onFocusOut); btn.removeEventListener('click', press);
      if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
      canvas.remove(); table.replaceChildren(...keepTable.cloneNode(true).childNodes); live.textContent = ''; root.classList.remove('is-flat'); root.removeAttribute('data-narrow'); root.dataset.sample = 'true';
      for (const k of ['--col', '--fit', '--btn-top', '--btn-bottom', '--on']) root.style.removeProperty(k); delete root.dataset.gl;
    },
  };
}
