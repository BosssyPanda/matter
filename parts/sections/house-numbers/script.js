const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const DEFAULTS = {
  first: '4 | Sample number one | Say here what this number counts. One sentence is enough.',
  second: '120 | Sample number two | A second sample, with a little more to say about it than the first.',
  third: '98.6 % | Sample number three | A third sample. The plate is small, so keep the number short.',
  sun: 30,
  leaves: 60,
};

// Three plates, three faces. Sizes come from the height of the section, widths from the words.
const DESIGN = [
  { face: 'big', kind: 'blue', shape: 0, fig: 0.62, anchor: 'l', ax: -0.012, cy: 0.5, rot: -1.1 * RAD, pivot: 1, pos: 'mid', stand: 15, capW: 0.4, rad: 0.05, refl: [-2.4, 0.15, 1, 0], period: 1.75 },
  { face: 'bod', kind: 'white', shape: 1, fig: 0.19, anchor: 'c', ax: 0.54, cy: 0.3, rot: 1.5 * RAD, pivot: 1, pos: 'mid', stand: 11, capW: 0.4, rad: 0, refl: [-2.3, 0.36, 0.6, 0], period: 1.4 },
  { face: 'bod', kind: 'blue', shape: 0, fig: 0.11, anchor: 'r', ax: 1.008, cy: 0.58, rot: -2.0 * RAD, pivot: 0, pos: 'corner', stand: 8, capW: 0.28, rad: 0.12, refl: [-2.2, 0, 0.9, 1], period: 1.05 },
];
const FONT = {
  big: (px) => `900 ${px}px "Big Shoulders", sans-serif`,
  bod: (px) => `800 ${px}px "Bodoni Moda", serif`,
  bodName: (px) => `700 ${px}px "Bodoni Moda", serif`,
  bigName: (px) => `900 ${px}px "Big Shoulders", sans-serif`,
  paintName: (px) => `900 ${px}px "Big Shoulders", sans-serif`,
  paintText: (px) => `700 ${px}px "Big Shoulders", sans-serif`,
};

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main(){ vec2 v=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(v*2.-1.,0.,1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
float hash21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
vec2 rotv(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
float sdBox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float sdEll(vec2 p,vec2 ab){ float k0=length(p/ab); float k1=length(p/(ab*ab)); return k0*(k0-1.)/max(k1,1e-5); }
float sdShape(vec2 p,vec4 s){ return s.w<.5 ? sdBox(p,s.xy,s.z) : sdEll(p,s.xy); }
float sunPool(vec2 q){ float d=(.80-q.x)*.70+(q.y-.10)*.55; return mix(1.,.20,smoothstep(.45,1.1,d)); }
const vec3 SUNT=vec3(1.,.86,.62);
`;
const HEIGHT = `${HEAD}
uniform vec2 uRes; uniform float uPx; uniform float uSeed;
uniform vec4 uCrack[64]; uniform vec2 uCW[64]; uniform int uN;
uniform vec4 uStrokeA[18]; uniform vec4 uStrokeB[18]; uniform int uNS;
out vec4 o;
float strokes(vec2 pd){
  float h=0.;
  for(int i=0;i<18;i++){
    if(i>=uNS) break;
    vec4 A=uStrokeA[i]; vec4 B=uStrokeB[i];
    vec2 q=rotv(pd-A.xy,-A.z);
    float u=q.x/A.w;
    if(abs(u)>1.) continue;
    float k=float(i), y=(q.y-B.y*A.w*(u*u-.33))*B.w+(vnoise(vec2(u*2.4+k*9.1,.5))-.5)*22.*uPx;   // a hand is never quite steady
    float hw=B.x;
    if(abs(y)>hw+5.*uPx) continue;
    float t=clamp((y+hw)/(2.*hw),0.,1.);
    float prof=(t*t*.75+exp(-pow((y-(hw-4.*uPx))/(3.6*uPx),2.))*.16)*(1.-smoothstep(hw-2.*uPx,hw+5.*uPx,y));
    h+=B.z*prof*(1.-smoothstep(.2,1.,abs(u)))*smoothstep(.22,.6,vnoise(vec2(u*3.7+k*3.3,2.5)));   // pressed harder here, lifted there
  }
  return h;
}
float heightAt(vec2 x){
  float h=(fbm(x*.011)-.5)*.5+(fbm(x*.09)-.5)*.6+(vnoise(x*.85)-.5)*.5+(vnoise(x*2.1)-.5)*.22;
  h-=1.1*smoothstep(.93,.985,vnoise(x*.4+5.));
  return h;
}
void main(){
  vec2 pd=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 x=pd/uPx+uSeed*vec2(37.,91.);
  float h=heightAt(x)+strokes(pd);
  float cr=0.,cl=0.;
  for(int i=0;i<64;i++){
    if(i>=uN) break;
    vec4 s=uCrack[i]; vec2 a=s.xy,ba=s.zw-s.xy; float inv=1./max(dot(ba,ba),1e-4);
    vec2 pa=pd-a; float t=clamp(dot(pa,ba)*inv,0.,1.); float w=mix(uCW[i].x,uCW[i].y,t);
    float sg=max(w*.5,.45*uPx); float k=clamp(w/(1.4*uPx),.45,1.);
    float d=length(pa-ba*t); cr=max(cr,exp(-d*d/(1.2*sg*sg))*k);
    vec2 pb=pd+vec2(1.7*uPx,0.)-a; float tb=clamp(dot(pb,ba)*inv,0.,1.); float db=length(pb-ba*tb); cl=max(cl,exp(-db*db/(1.2*sg*sg))*k);
  }
  h-=3.*cr;
  float v=clamp((h+10.)/20.,0.,1.);
  float hi=floor(v*255.)/255.; float lo=fract(v*255.);
  o=vec4(hi,lo,cr,clamp(cl-cr*1.2,0.,1.));
}`;
const WALL = `${HEAD}
uniform sampler2D uH; uniform sampler2D uPaint;
uniform vec2 uRes; uniform float uPx, uRelief, uSeed; uniform vec3 uAlb, uLight; uniform vec4 uP0[3]; uniform vec4 uP1[3];
out vec4 o;
float Hs(vec2 pd){ vec4 t=texture(uH,vec2(pd.x,uRes.y-pd.y)/uRes); return (t.r+t.g/255.)*20.-10.; }
void main(){
  vec2 pd=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
  vec2 uv=gl_FragCoord.xy/uRes;
  vec2 x=pd/uPx+uSeed*vec2(37.,91.);
  float pm=0., band=0.;
  for(int i=0;i<3;i++){
    if(uP1[i].w<.5) continue;
    vec2 q=rotv(pd-uP0[i].xy,-uP1[i].z);
    float d=sdShape(q,vec4(uP0[i].zw,uP1[i].xy));
    d+=(vnoise(pd/uPx*.045+float(i)*9.)-.5)*5.*uPx;
    pm=max(pm,1.-smoothstep(-1.5*uPx,2.5*uPx,d-9.*uPx));
    band=max(band,exp(-pow((d-11.5*uPx)/(2.4*uPx),2.)));
  }
  float relief=uRelief*mix(1.,.5,pm);
  float e1=1.1;
  float hx=(Hs(pd+vec2(e1,0.))-Hs(pd-vec2(e1,0.)))/(2.*e1/uPx);
  float hy=(Hs(pd+vec2(0.,e1))-Hs(pd-vec2(0.,e1)))/(2.*e1/uPx);
  vec3 n=normalize(vec3(-hx*relief,-hy*relief,1.));
  vec3 L=normalize(uLight);
  float h0=Hs(pd);
  float sh=1.; vec2 ld=normalize(L.xy); float tanE=L.z/length(L.xy);
  for(int k=1;k<=5;k++){
    float dist=(k==1?1.5:(k==2?3.5:(k==3?6.5:(k==4?10.:15.))));
    float hh=Hs(pd+ld*dist*uPx);
    sh=min(sh,1.-smoothstep(0.,1.1,(hh-h0)*relief-tanE*dist-.75));
  }
  float cav=(Hs(pd+vec2(3.,0.)*uPx)+Hs(pd-vec2(3.,0.)*uPx)+Hs(pd+vec2(0.,3.)*uPx)+Hs(pd-vec2(0.,3.)*uPx))*.25-h0;
  float ao=clamp(1.-cav*.2*relief,.6,1.1);
  vec4 ht=texture(uH,uv);
  vec3 alb=uAlb;
  float cl1=fbm(x*.0016+3.), cl2=fbm(x*.006+8.);
  alb*=.88+.26*cl1;
  alb*=mix(1.,.8,smoothstep(.55,1.,pd.y/uRes.y)*(.4+.6*cl2));
  alb*=.94+.12*vnoise(x*.7);
  vec3 pale=mix(alb,vec3(.93,.80,.58),.5);
  alb=mix(alb,pale,pm*.92);
  alb*=1.-.09*band*(1.-pm);
  vec4 pt=texture(uPaint,uv);
  vec3 pc=pow(pt.rgb,vec3(2.2));
  float cov=pt.a*(.9-.34*smoothstep(.6,.95,hash21(floor(pd/uPx*1.1)+3.)))*clamp(1.15-cav*.3,.6,1.1);
  alb=mix(alb,pc,clamp(cov,0.,1.));
  alb=mix(alb,vec3(.035,.014,.005),.9*ht.b);
  alb=mix(alb,alb*1.5+.04,ht.a*.6);
  float pool=sunPool(pd/uRes);
  float ndl=max(dot(n,L),0.);
  vec3 amb=vec3(.20,.12,.075);
  vec3 lit=alb*(amb*.5*ao+SUNT*.92*(ndl/L.z)*sh*pool*ao);
  float spark=step(.9985,hash21(floor(pd/(uPx*.9))+7.))*pool*sh*.35*smoothstep(0.,.6,ndl);
  lit+=SUNT*spark;
  vec3 c=lit/(1.+.16*lit);
  o=vec4(pow(clamp(c*1.06,0.,1.),vec3(1./2.2)),1.);
}`;
const PLATE = `${HEAD}
uniform sampler2D uLet;
uniform vec2 uSize, uOrigin, uCanvas; uniform vec4 uShape; uniform vec3 uBase, uInk, uLight; uniform vec4 uRefl;
uniform float uU, uSeed, uDome, uPoolDark; uniform vec4 uChip[8]; uniform vec3 uHole[2]; uniform vec3 uCal;
out vec4 o;
float M(vec2 pc){ return texture(uLet,vec2(pc.x,uSize.y-pc.y)/uSize).a; }
void main(){
  vec2 pc=vec2(gl_FragCoord.x,uSize.y-gl_FragCoord.y);
  vec2 p=pc-uSize*.5;
  float d=sdShape(p,uShape);
  float cov=clamp(.5-d,0.,1.);
  if(cov<=0.){ o=vec4(0.); return; }
  float U=uU;
  vec3 L=normalize(uLight);
  vec2 sunD=normalize(L.xy);
  float e=max(-d,0.);
  float k=.75;
  vec2 g=vec2(sdShape(p+vec2(k,0.),uShape)-sdShape(p-vec2(k,0.),uShape),sdShape(p+vec2(0.,k),uShape)-sdShape(p-vec2(0.,k),uShape));
  g/=max(length(g),1e-4);
  float rimW=8.*U, rimH=6.*U;
  float t=clamp(e/rimW,0.,1.);
  float sb=t<1.?rimH*(1.-t)/(rimW*sqrt(max(1.-(1.-t)*(1.-t),.012))):0.;
  sb=min(sb,5.);
  float R=min(uShape.x,uShape.y)*1.05;
  float tt=clamp(e/R,0.,1.);
  vec2 dm=p/uShape.xy; vec2 nDome=dm*uDome*1.7;
  vec2 nxy=g*sb+nDome;
  vec2 nRef=nxy;
  nxy+=.02*vec2(vnoise(p*.07+uSeed)-.5,vnoise(p*.07+uSeed+7.)-.5)*2.;
  float m=M(pc);
  vec2 gm=vec2(M(pc+vec2(1.3,0.))-M(pc-vec2(1.3,0.)),M(pc+vec2(0.,1.3))-M(pc-vec2(0.,1.3)))/2.6;
  nxy-=1.1*gm;
  vec3 n=normalize(vec3(nxy,1.));
  // chips: irregular, black iron, a broken glaze edge, rust only low down
  float chip=0.,edgeLit=0.,edgeDark=0.,rustB=0.,streak=0.,halo=0.;
  vec3 rustC=mix(vec3(.147,.027,.006),vec3(.254,.05,.008),vnoise(p*.05+uSeed));
  for(int i=0;i<8;i++){
    vec4 c=uChip[i]; if(c.z<=0.) continue;
    vec2 q=p-c.xy; float ang=atan(q.y,q.x);
    vec2 qw=q+(vec2(vnoise(q*.11+c.w*17.),vnoise(q*.11+c.w*17.+5.))-.5)*c.z*.9;
    float rr=c.z*(.62+.5*vnoise(vec2(ang*1.1+c.w*11.,c.w*5.))+.25*vnoise(vec2(ang*2.7+c.w*3.,c.w*9.)));
    float dd=length(qw)-rr;
    chip=max(chip,1.-smoothstep(-.6,.6,dd));
    float band=smoothstep(-.3,.4,dd)*(1.-smoothstep(1.1*U,1.9*U,dd));
    float ss=smoothstep(-.1,.5,dot(q/max(length(q),1e-3),sunD));
    edgeLit=max(edgeLit,band*ss); edgeDark=max(edgeDark,band*(1.-ss));
    float low=smoothstep(.1,.8,q.y/max(length(q),1e-3));
    rustB=max(rustB,smoothstep(-2.4*U,0.,dd)*(1.-smoothstep(0.,2.4*U,dd))*low*smoothstep(.3,.7,vnoise(p*.4+c.w*9.)));
    halo=max(halo,(1.-smoothstep(0.,5.*U,dd))*step(0.,dd));
    if(c.w>.55&&q.y>0.){
      float Ln=(40.+70.*fract(c.w*7.))*U; float yy=q.y/Ln;
      if(yy<1.){ float w0=clamp(c.z*.42,2.*U,7.*U); float w=w0*pow(1.-yy,.8)+.4*U; float xo=q.x+(vnoise(vec2(q.y*.05,c.w*9.))-.5)*w0*1.4;
        streak=max(streak,(1.-smoothstep(w*.75,w,abs(xo)))*(1.-smoothstep(.6,1.,yy))); }
    }
  }
  float holeM=0.,holeRing=0.;
  for(int i=0;i<2;i++){ vec3 h=uHole[i]; float dh=length(p-h.xy)-h.z; holeM=max(holeM,1.-smoothstep(-.6,.6,dh)); holeRing=max(holeRing,(1.-smoothstep(0.,1.4*U,dh-.3*U))*step(-.3,dh)); }
  vec3 base=uBase*uCal;
  base*=mix(1.-uPoolDark,1.,smoothstep(0.,rimW*2.2,e));
  vec3 col=mix(base,uInk*uCal,m);
  col=mix(col,rustC,streak*.95*(1.-m*.92));
  col*=1.-.12*halo;
  col=mix(col,col*.3,holeRing*.7);
  float nc=1.-chip;
  col=mix(col,col*1.9+.2,edgeLit*.85*nc);
  col=mix(col,col*.3,edgeDark*.85*nc);
  col=mix(col,rustC,rustB*.9*nc);
  float ironN=.6*vnoise(p*.9+uSeed*3.)+.4*vnoise(p*2.3+uSeed);
  vec3 iron=vec3(.03,.028,.03)*(.55+1.1*ironN);
  float ironM=max(chip,holeM);
  col=mix(col,iron,ironM);
  vec3 V=vec3(0.,0.,1.);
  float ndl=max(dot(n,L),0.);
  float pool=sunPool((uOrigin+p)/uCanvas);
  vec3 amb=vec3(.20,.24,.34)*.8;
  vec3 diff=col*(amb+SUNT*.9*(ndl/L.z)*pool);
  diff=mix(diff,iron*(.5+.8*ndl),ironM*.8);
  vec3 H=normalize(L+V);
  float nh=max(dot(n,H),0.);
  float sp=pow(nh,260.)*1.6+pow(nh,34.)*.2;
  vec3 spec=SUNT*sp*pool*(1.-ironM*.9);
  // one broad reflection of the evening sky from the upper left: wavy, soft edge that follows the dome
  vec2 dirA=vec2(cos(uRefl.x),sin(uRefl.x)); vec2 perp=vec2(-dirA.y,dirA.x);
  vec2 qn=p/uSize.y;
  float sg=dot(qn+nRef*2.2,dirA);
  float arcc=.9*pow(dot(qn,perp),2.);
  float wave=(vnoise(p*.007+uSeed*2.)-.5)*.11+(vnoise(p*.02+uSeed)-.5)*.03;
  float fadeW=(95.*U)/uSize.y;
  float tr=(sg-arcc-(uRefl.y+wave))/fadeW;
  float broad=smoothstep(0.,1.,tr)*(1.-.4*smoothstep(.5,1.4,tr));
  if(uRefl.w>.5){ float yy=(p.y+uShape.y)/(2.*uShape.y); broad=(1.-smoothstep(0.,.4,yy+wave*.9))*(.65+.35*vnoise(vec2(p.x*.012,uSeed))); }
  vec3 sky=vec3(.70,.84,1.)*.55*uRefl.z*broad*(.7+.6*pow(1.-clamp(n.z,0.,1.),.6))*(1.-ironM)*(1.-.85*m);
  // thin bright line along the pressed rim, swelling at the two corners nearest the sun
  float rl=exp(-pow((e-2.6*U)/(1.05*U),2.));
  float facing=smoothstep(-.35,.55,dot(g,sunD));
  vec2 qq=p/uShape.xy;
  float corner=smoothstep(.5,1.,qq.x)*smoothstep(.4,1.,abs(qq.y));
  vec3 rimC=SUNT*vec3(1.,.97,.92)*rl*(.22+.78*facing)*(1.+2.6*corner)*.8*pool*(1.-ironM);
  // one small sharp sun spot
  vec2 sq=p-uShape.xy*vec2(.46,-.30);
  float spot=exp(-dot(sq,sq)/(2.*pow(2.4*U,2.)))*1.7+exp(-dot(sq,sq)/(2.*pow(9.*U,2.)))*.12;
  vec3 spotC=SUNT*spot*pool*(1.-ironM)*(1.-.5*m);
  vec3 c=diff+spec+sky+rimC+spotC;
  c=c/(1.+.2*c);
  vec3 enc=pow(clamp(c*1.08,0.,1.),vec3(1./2.2));
  o=vec4(enc*cov,cov);
}`;

// ---------------------------------------------------------------- helpers
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = 1; probe.canvas.height = 1;
function rgbOf(text, fallback) {
  try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; }
}
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toLin = (rgb) => rgb.map(lin);
const lum = (rgb) => { const l = toLin(rgb); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const rgbCss = (rgb) => `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }

function makeGL() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 4;
  const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, depth: false, stencil: false });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (fs) => {
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const cache = {};
    return { p, loc: (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n))) };
  };
  return { c, gl, h: prog(HEIGHT), w: prog(WALL), pl: prog(PLATE) };
}
function texFrom(gl, unit, canvas, flip, mipless = true) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function sdShapeJS(x, y, hw, hh, r, type) {
  if (type < 0.5) { const qx = Math.abs(x) - hw + r; const qy = Math.abs(y) - hh + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; }
  const k0 = Math.hypot(x / hw, y / hh); const k1 = Math.hypot(x / (hw * hw), y / (hh * hh)); return (k0 * (k0 - 1)) / Math.max(k1, 1e-5);
}
function wrapLines(c, text, maxW) {
  const words = String(text).split(/\s+/).filter(Boolean); const lines = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (c.measureText(t).width <= maxW) { cur = t; continue; }
    if (cur) { lines.push(cur); cur = ''; }
    if (c.measureText(w).width <= maxW) { cur = w; continue; }
    let piece = '';
    for (const ch of w) { if (piece && c.measureText(piece + ch).width > maxW) { lines.push(piece); piece = ''; } piece += ch; }
    cur = piece;
  }
  if (cur) lines.push(cur);
  return lines;
}
function parsePlate(text) {
  const parts = String(text ?? '').split('|');
  return { num: (parts[0] || '').trim().slice(0, 10), name: (parts[1] || '').trim().slice(0, 60), sentence: parts.slice(2).join('|').trim().slice(0, 200) };
}

// ---------------------------------------------------------------- leaves
function leafShape(c, L, Wd) { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(L * 0.22, -Wd, L * 0.72, -Wd * 0.85, L, 0); c.bezierCurveTo(L * 0.72, Wd * 0.85, L * 0.22, Wd, 0, 0); c.closePath(); c.fill(); }
function drawTwig(c, r, x, y, ang, len, op) {
  const n = Math.max(3, Math.round(len / op.step)); let a = ang; c.lineCap = 'round'; c.strokeStyle = '#000'; c.fillStyle = '#000';
  for (let k = 0; k < n; k++) {
    const nx = x + Math.cos(a) * op.step; const ny = y + Math.sin(a) * op.step;
    c.lineWidth = Math.max(1.5, op.w0 * 0.38 * (1 - k / n)); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke();
    const side = k % 2 ? 1 : -1; const L = op.leaf * (0.7 + 0.6 * r());
    c.save(); c.translate(nx, ny); c.rotate(a + side * (0.62 + 0.5 * r())); leafShape(c, L, L * 0.3); c.restore();
    if (r() < 0.5) { c.save(); c.translate(nx, ny); c.rotate(a - side * (0.7 + 0.4 * r())); leafShape(c, L * 0.8, L * 0.24); c.restore(); }
    a += (r() - 0.5) * 0.22 + 0.03; x = nx; y = ny;
  }
  c.save(); c.translate(x, y); c.rotate(a); leafShape(c, op.leaf * 1.05, op.leaf * 0.31); c.restore();
}
function drawBranch(c, r, P, op) {
  const bez = (t) => { const u = 1 - t; return [u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]]; };
  const pts = []; for (let i = 0; i <= 48; i++) pts.push(bez(i / 48));
  c.strokeStyle = '#000'; c.lineCap = 'round';
  for (let i = 0; i < 48; i++) { c.lineWidth = op.w0 * (1 - (i / 48) * 0.72); c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke(); }
  let tw = 0;
  for (let i = op.from; i < 47; i += op.every) {
    const p0 = pts[i]; const tan = Math.atan2(pts[i + 1][1] - pts[i - 1][1], pts[i + 1][0] - pts[i - 1][0]);
    const side = tw++ % 2 ? 1 : -1; drawTwig(c, r, p0[0], p0[1], tan + side * (0.5 + 0.55 * r()), op.twig * (0.55 + 0.9 * r()), op);
  }
  const e = pts[48]; const tan = Math.atan2(pts[48][1] - pts[46][1], pts[48][0] - pts[46][0]);
  drawTwig(c, r, e[0], e[1], tan + 0.1, op.twig * 0.7, op);
}

// ---------------------------------------------------------------- the part
/** Safari gives the whole step of a letter where its ink is asked for. There the empty margins of the first and the last letter are read once from a small drawing and taken off. */
const margins = new Map(); let eye = null;
function inkOf(pen, text) {
  const m = pen.measureText(text), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, s = [...text.trim()]; if (!s.length || !(m.width > 0) || Math.abs(L + R - m.width) > 0.01) return m;
  const size = parseFloat((/([\d.]+)px/.exec(pen.font) || [])[1]) || 100, at = Math.min(size, 200), k = size / at, pad = Math.ceil(at / 3);
  const side = (ch) => {
    const step = pen.measureText(ch).width / k, key = `${pen.font}|${ch}|${step.toFixed(1)}`; let r = margins.get(key); if (r) return r;
    const w = Math.ceil(step) + 2 * pad, h = Math.ceil(at * 1.9); eye ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    eye.canvas.width = w; eye.canvas.height = h; eye.font = pen.font.replace(/[\d.]+px/, `${at}px`); eye.fillText(ch, pad, at * 1.3);
    const d = eye.getImageData(0, 0, w, h).data, most = new Array(w).fill(0); for (let i = 3; i < d.length; i += 4) { const x = ((i - 3) / 4) % w; if (d[i] > most[x]) most[x] = d[i]; }
    const a = most.findIndex((v) => v > 12), b = most.findLastIndex((v) => v > 12); r = a < 0 ? [0, 0] : [(a + 1 - most[a] / 255 - pad) * k, (pad + step - b - most[b] / 255) * k];
    margins.set(key, r); return r;
  };
  return { width: m.width, actualBoundingBoxLeft: L - side(s[0])[0], actualBoundingBoxRight: R - side(s.at(-1))[1], actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent, fontBoundingBoxAscent: m.fontBoundingBoxAscent, fontBoundingBoxDescent: m.fontBoundingBoxDescent };
}

export function mount(root, options = {}) {
  let o = { ...DEFAULTS, ...options };
  const canvas = root.querySelector('.mt-house-numbers__canvas');
  const ctx = canvas.getContext('2d');
  const els = [...root.querySelectorAll('.mt-house-numbers__plate')].map((a) => ({
    art: a, hit: a.querySelector('.mt-house-numbers__hit'), fig: a.querySelector('.mt-house-numbers__fig'), nm: a.querySelector('.mt-house-numbers__nm'), story: a.querySelector('.mt-house-numbers__story'),
  }));
  const orig = els.map((e) => ({ fig: e.fig.textContent, nm: e.nm.textContent, story: e.story.textContent, exp: e.hit.getAttribute('aria-expanded') }));
  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
  const mctx = makeCanvas(2, 2).getContext('2d');
  let alive = true; let visible = true; let raf = 0; let pending = 0; let fontWait = false;
  let geo = null; let g = null; let glFailed = false;
  let plates = []; let wallC = null; let leaves = []; let T = 0; let last = 0;
  const st = [0, 1, 2].map((i) => ({ open: i === 1, phase: i === 1 ? 'hung' : 'rest', th: null, om: 0, t: 0, out: i === 1 ? 1 : 0, jolt: 0, tj: 9, hv: 0, hover: false }));
  let order = [0, 2, 1];
  let hoverIdx = -1;

  const fontsOk = () => document.fonts.check('900 40px "Big Shoulders"') && document.fonts.check('800 40px "Bodoni Moda"');

  // ---- colours
  function colours() {
    const cs = getComputedStyle(root);
    const wall = rgbOf(cs.getPropertyValue('--ground'), [210, 144, 42]);
    const enamel = rgbOf(cs.getPropertyValue('--signal'), [16, 48, 122]);
    return { wall, enamel };
  }

  // ---- geometry
  function metrics(face, text) {
    mctx.font = FONT[face](100); const d = mctx.measureText('0123456789'); const m = inkOf(mctx, text || '0');
    return { asc: Math.max(0.3, d.actualBoundingBoxAscent / 100), ink: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 100, left: m.actualBoundingBoxLeft / 100 };
  }
  function sizePlate(cfg, info, fig, Wd, Hd, S) {
    const m = metrics(cfg.face, info.num); const figPx = fig / m.asc; const wInk = m.ink * figPx;
    const hasName = !!info.name;
    const nameFont = Math.max(11.5 * S, Math.min(0.045 * Hd, fig * 0.115));
    const gap = hasName ? Math.max(0.09 * fig, 7 * S) : 0; const nameCap = hasName ? nameFont * 0.72 : 0;
    const Ct = fig + gap + nameCap; const padY = Math.max(0.12 * fig, 9 * S);
    const headR = clamp(0.035 * (Ct + 2 * padY), 5 * S, 17 * S);
    let w; let h; let a; let b; let screws; let rad = 0;
    if (cfg.shape === 0) {
      h = Ct + 2 * padY;
      if (cfg.pos === 'mid') { w = (wInk + 2 * (headR + 7 * S)) / 0.84; screws = [{ x: -0.42 * w, y: 0 }, { x: 0.42 * w, y: 0 }]; }
      else { const k = Math.max(2.5 * headR, 0.075 * (Ct + 2 * padY)); w = wInk + 2 * (k + headR + 5 * S); screws = [{ x: -(w / 2 - k), y: -h / 2 + k }, { x: w / 2 - k, y: -h / 2 + k }]; }
      rad = cfg.rad * Math.min(w, h);
    } else {
      const ar = 1.72; b = Math.sqrt((wInk / 2 / ar) ** 2 + (Ct / 2) ** 2) * 1.12 + padY * 0.3; a = ar * b;
      a = Math.max(a, (wInk / 2 + headR + 7 * S) / 0.84); b = a / ar * 0.99 > b ? a / ar : b; a = Math.max(a, b * ar);
      w = 2 * a; h = 2 * b; screws = [{ x: -0.84 * a, y: 0 }, { x: 0.84 * a, y: 0 }];
    }
    return { figPx, wInk, left: m.left * figPx, asc: m.asc, nameFont, gap, nameCap, Ct, padY, headR, w, h, rad, screws, hasName };
  }
  function layout(W, H, S, uD) {
    const Wd = W * S; const Hd = H * S; const infos = [parsePlate(o.first), parsePlate(o.second), parsePlate(o.third)];
    const out = [];
    infos.forEach((info, i) => {
      if (!info.num) { out.push(null); return; }
      const cfg = DESIGN[i]; let fig = cfg.fig * Hd; let r;
      for (let pass = 0; pass < 4; pass++) { r = sizePlate(cfg, info, fig, Wd, Hd, S); const cap = cfg.capW * Wd; if (r.w <= cap * 1.002) break; fig *= Math.max(0.25, cap / r.w) * 0.995; }
      const cx = cfg.anchor === 'l' ? cfg.ax * Wd + r.w / 2 : cfg.anchor === 'r' ? cfg.ax * Wd - r.w / 2 : cfg.ax * Wd;
      const pivotIdx = cfg.pivot; const loose = 1 - pivotIdx; const P = r.screws[pivotIdx];
      const phi = Math.atan2(-P.x, -P.y);
      const rho = cfg.rot; const c = Math.cos(rho); const s = Math.sin(rho);
      let maxY = -1e9; const pts = r.w ? (cfg.shape === 0 ? [[-r.w / 2, -r.h / 2], [r.w / 2, -r.h / 2], [r.w / 2, r.h / 2], [-r.w / 2, r.h / 2]] : Array.from({ length: 48 }, (_, k) => [Math.cos((k / 48) * TAU) * r.w / 2, Math.sin((k / 48) * TAU) * r.h / 2])) : [];
      for (const q of pts) { const vx = q[0] - P.x; const vy = q[1] - P.y; maxY = Math.max(maxY, Math.sin(phi) * vx + Math.cos(phi) * vy); }
      const cy = Math.min(cfg.cy * Hd, Hd - 12 * S - (s * P.x + c * P.y + maxY));
      const p = { i, cfg, info, fig, ...r, cx, cy, rho, pivotIdx, loose, phi, P, stand: cfg.stand * uD, S, uD, shape: cfg.shape, hs: [r.w / 2, r.h / 2], z: i };
      p.Pw = { x: cx + c * P.x - s * P.y, y: cy + s * P.x + c * P.y };
      p.scr = r.screws.map((q) => ({ x: cx + c * q.x - s * q.y, y: cy + s * q.x + c * q.y }));
      p.sw = Math.ceil(r.w) + 10; p.sh = Math.ceil(r.h) + 10;
      p.ink = cfg.kind === 'blue' ? null : [23, 18, 16];
      out.push(p);
    });
    return out;
  }
  function plateCenter(p, th) {
    const c = Math.cos(th); const s = Math.sin(th); const vx = -p.P.x; const vy = -p.P.y;
    return { x: p.Pw.x + c * vx - s * vy, y: p.Pw.y + s * vx + c * vy };
  }

  // ---- the largest free rectangle on the pale plaster, once the plate has swung aside
  function storyRect(p) {
    const cell = Math.max(4, Math.round(5 * p.S)); const hw = p.hs[0]; const hh = p.hs[1];
    const nx = Math.ceil((hw * 2) / cell); const ny = Math.ceil((hh * 2) / cell);
    const d = p.phi - p.rho; const cd = Math.cos(-d); const sd = Math.sin(-d);
    const free = new Uint8Array(nx * ny); const rad = p.rad; const margin = 10 * p.uD; const cover = 21 * p.uD; const cr = Math.cos(p.rho); const sr = Math.sin(p.rho); const em = 16 * p.uD;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const qx = -hw + (i + 0.5) * cell; const qy = -hh + (j + 0.5) * cell;
        if (sdShapeJS(qx, qy, hw, hh, rad, p.shape) > -margin) continue;
        const wx = p.cx + cr * qx - sr * qy; const wy = p.cy + sr * qx + cr * qy; if (wx < em || wx > geo.cw - em || wy < em || wy > geo.ch - em) continue;
        const rx = qx - p.P.x; const ry = qy - p.P.y; const sx = p.P.x + cd * rx - sd * ry; const sy = p.P.y + sd * rx + cd * ry;
        if (sdShapeJS(sx, sy, hw, hh, rad, p.shape) < cover) continue;
        let near = false; for (const s of p.screws) if (Math.hypot(qx - s.x, qy - s.y) < p.headR * 2.4) near = true;
        if (near) continue;
        free[j * nx + i] = 1;
      }
    }
    const hts = new Int32Array(nx); let best = null; let bestScore = 0;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) hts[i] = free[j * nx + i] ? hts[i] + 1 : 0;
      for (let i = 0; i < nx; i++) {
        let mh = 1e9;
        for (let k = i; k < nx && hts[k] > 0; k++) {
          mh = Math.min(mh, hts[k]); const w = (k - i + 1) * cell; const h = mh * cell;
          const score = w * h * clamp(w / (0.9 * h), 0.3, 1) ** 0.6 * (w < 14 * p.S ? 0 : 1);
          if (score > bestScore) { bestScore = score; best = { x: -hw + i * cell, y: -hh + (j - mh + 1) * cell, w, h }; }
        }
      }
    }
    return best || { x: -hw * 0.3, y: -hh * 0.3, w: hw * 0.6, h: hh * 0.6 };
  }

  // ---- drawing pieces on 2D canvases
  function drawLetters(p) {
    const c = makeCanvas(p.sw, p.sh); const x = c.getContext('2d'); x.translate(p.sw / 2, p.sh / 2); x.fillStyle = '#000'; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    const top = -p.Ct / 2;
    x.font = FONT[p.cfg.face](p.figPx); x.fillText(p.info.num, -p.wInk / 2 + p.left, top + p.fig);
    if (p.hasName) {
      const nb = top + p.fig + p.gap + p.nameCap; let fs = p.nameFont;
      const maxW = p.shape === 0 ? p.w - 2 * (p.headR * 2 + 6 * p.S) : 2 * (p.hs[0] * Math.sqrt(Math.max(0.05, 1 - (nb / p.hs[1]) ** 2)) - 0.1 * p.hs[0]);
      const mk = (f) => { x.font = (p.cfg.face === 'big' ? FONT.bigName : FONT.bodName)(f); if ('letterSpacing' in x) x.letterSpacing = `${f * 0.12}px`; };
      let txt = p.info.name.toUpperCase(); mk(fs);
      while (x.measureText(txt).width > maxW && fs > 8 * p.S) { fs *= 0.95; mk(fs); }
      while (x.measureText(txt).width > maxW && txt.length > 2) txt = `${txt.slice(0, -2).trimEnd()}…`;
      const tw = x.measureText(txt).width; x.fillText(txt, -tw / 2, nb);
      if ('letterSpacing' in x) x.letterSpacing = '0px';
    }
    return c;
  }
  function makeChips(p, r) {
    const U = p.uD; const chips = [];
    p.screws.forEach((s) => { const a = r() * TAU; const off = p.headR * (0.5 + 0.3 * r()); chips.push([s.x + Math.cos(a) * off, s.y + Math.sin(a) * off, p.headR * (1.15 + 0.3 * r()), p.i === 1 ? 0.1 + 0.4 * r() : 0.6 + 0.4 * r()]); });
    for (let k = 0; k < 3; k++) {
      let x; let y;
      if (p.shape === 0) { const side = Math.floor(r() * 4); const u = (r() - 0.5) * 0.7; if (side === 0) { x = u * p.w; y = -p.hs[1]; } else if (side === 1) { x = u * p.w; y = p.hs[1]; } else if (side === 2) { x = -p.hs[0]; y = u * p.h; } else { x = p.hs[0]; y = u * p.h; } }
      else { const t = r() * TAU; x = p.hs[0] * Math.cos(t); y = p.hs[1] * Math.sin(t); }
      chips.push([x, y, (3.6 + 4 * r()) * U, r() * 0.5]);
    }
    if (p.i === 0) chips.push([p.hs[0] - 8 * U, p.hs[1] - 8 * U, 19 * U, 0.2]);
    while (chips.length < 8) chips.push([0, 0, 0, 0]);
    return chips.slice(0, 8);
  }
  function brassScrew(R) {
    const sz = Math.ceil(R * 2 + 6); const c = makeCanvas(sz, sz); const x = c.getContext('2d'); x.translate(sz / 2, sz / 2);
    let gr = x.createRadialGradient(R * 0.3, -R * 0.3, R * 0.04, 0, 0, R);
    gr.addColorStop(0, '#fff2c4'); gr.addColorStop(0.16, '#ecc56e'); gr.addColorStop(0.5, '#b8852c'); gr.addColorStop(0.86, '#6e4713'); gr.addColorStop(1, '#2d1c07');
    x.fillStyle = gr; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
    gr = x.createRadialGradient(-R * 0.25, R * 0.25, R * 0.55, 0, 0, R); gr.addColorStop(0, 'rgba(30,14,2,0)'); gr.addColorStop(1, 'rgba(30,14,2,0.55)');
    x.fillStyle = gr; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
    x.save(); x.beginPath(); x.arc(0, 0, R * 0.97, 0, TAU); x.clip(); x.rotate(-0.55);
    x.fillStyle = 'rgba(255,236,170,0.4)'; x.fillRect(-R, R * 0.085, 2 * R, R * 0.06);
    x.fillStyle = '#1b1006'; x.fillRect(-R, -R * 0.09, 2 * R, R * 0.18);
    x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(-R, -R * 0.09, 2 * R, R * 0.05); x.restore();
    x.strokeStyle = 'rgba(25,12,2,0.8)'; x.lineWidth = Math.max(1, R * 0.07); x.beginPath(); x.arc(0, 0, R * 0.96, 0, TAU); x.stroke();
    return c;
  }
  function softDisc(R) { const sz = Math.ceil(R * 3.4); const c = makeCanvas(sz, sz); const x = c.getContext('2d'); const gr = x.createRadialGradient(sz / 2, sz / 2, R * 0.6, sz / 2, sz / 2, R * 1.4); gr.addColorStop(0, 'rgba(40,16,4,0.9)'); gr.addColorStop(1, 'rgba(40,16,4,0)'); x.fillStyle = gr; x.fillRect(0, 0, sz, sz); return c; }
  function silhouette(spr, blur) {
    const pad = Math.ceil(blur * 1.6) + 2; const c = makeCanvas(spr.width + pad * 2, spr.height + pad * 2); const x = c.getContext('2d'); const BIG = 4000;
    x.shadowColor = 'rgb(58,26,10)'; x.shadowBlur = blur; x.shadowOffsetX = BIG; x.drawImage(spr, pad - BIG, pad);
    return { c, pad };
  }

  function buildLeaves(cw, ch, uD) {
    const M = Math.round(40 * uD); const gs = 0.5; const out = [];
    const mk = (seed, branches, blur, alpha, motion) => {
      const lw = Math.ceil((cw + 2 * M) * gs); const lh = Math.ceil((ch + 2 * M) * gs);
      const sharp = makeCanvas(lw, lh); const sc = sharp.getContext('2d'); sc.scale(gs, gs); sc.translate(M, M); const r = rng(seed);
      for (const b of branches) drawBranch(sc, r, b.P.map((q) => [q[0] * cw, q[1] * ch]), { w0: b.w * uD, step: (b.step || 30) * uD, leaf: b.leaf * uD, twig: b.twig * uD, every: b.every, from: b.from });
      // softened in passes, each twice as wide as the last: one wide pass alone would show nine separate leaves
      let now = sharp; let next = makeCanvas(lw, lh); const spare = makeCanvas(lw, lh);
      for (let step = 0.8; step <= blur * 1.05; step *= 1.7) {
        const c = next.getContext('2d'); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, lw, lh); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 / 9;
        for (let ix = -1; ix <= 1; ix++) for (let iy = -1; iy <= 1; iy++) c.drawImage(now, ix * step, iy * step);
        [now, next] = [next, now === sharp ? spare : now];
      }
      const fin = now; const fc = fin.getContext('2d'); fc.setTransform(1, 0, 0, 1, 0, 0);
      fc.globalAlpha = 1; fc.globalCompositeOperation = 'source-in'; fc.fillStyle = 'rgb(86,42,18)'; fc.fillRect(0, 0, lw, lh);
      return { c: fin, M, alpha, ...motion };
    };
    out.push(mk(17, [{ P: [[1.16, -0.03], [0.96, 0.25], [0.78, 0.05], [0.47, 0.3]], w: 7, leaf: 74, twig: 170, every: 7, from: 5, step: 40 }], 1.6, 0.7, { ax: 3.4, ay: 2.1, rot: 0.0042, ph: 0 }));
    out.push(mk(41, [{ P: [[1.16, 0.92], [0.99, 0.72], [0.84, 0.97], [0.56, 0.8]], w: 9, leaf: 108, twig: 210, every: 8, from: 6, step: 46 }], 5.5, 0.66, { ax: 2.4, ay: 1.6, rot: 0.003, ph: 1.9 }));
    return out;
  }

  // ---- building: wall, plates, paint
  function build() {
    pending = 0; if (!alive) return;
    const W = root.clientWidth; const H = root.clientHeight; if (W < 40 || H < 40) return;
    if (!fontsOk() && !fontWait) { fontWait = true; Promise.all([document.fonts.load('900 64px "Big Shoulders"'), document.fonts.load('800 64px "Bodoni Moda"'), document.fonts.load('700 40px "Bodoni Moda"')]).then(() => { fontWait = false; if (alive) schedule(); }).catch(() => { fontWait = false; }); }
    const S = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3.4e6 / (W * H)));
    const uD = S * clamp(H / 656, 0.6, 1.25);
    const cw = Math.round(W * S); const ch = Math.round(H * S);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const col = colours();
    const wallLin = toLin(col.wall); const enLin = toLin(col.enamel);
    plates = layout(W, H, S, uD);
    geo = { W, H, S, uD, cw, ch };
    const seed = 3;
    // chips, letters, story rects
    const paint = makeCanvas(cw, ch); const pc = paint.getContext('2d');
    const enamelCss = rgbCss(col.enamel);
    plates.forEach((p) => {
      if (!p) return;
      const r = rng(101 + p.i * 17);
      p.chips = makeChips(p, r); p.letters = drawLetters(p); p.rect = storyRect(p);
      p.paintCss = p.cfg.kind === 'blue' ? enamelCss : rgbCss(p.ink);
      paintStory(pc, p, rng(900 + p.i), S);
      paintRust(pc, p, rng(40 + p.i));
      p.screwImg = brassScrew(p.headR); p.headShadow = softDisc(p.headR);
    });
    if (!glFailed && !g) { try { g = makeGL(); } catch (e) { g = null; glFailed = true; root.dataset.glError = String(e.message || e).slice(0, 300); } if (!g) glFailed = true; }
    let wall = makeCanvas(cw, ch);
    if (g) { try { glBuild(g, wall, paint, wallLin, enLin, col, uD, S, seed); } catch (e) { glFailed = true; root.dataset.glError = String(e.message || e).slice(0, 300); } }
    if (glFailed || !g) flatBuild(wall, paint, col, wallLin);
    wallC = wall;
    plates.forEach((p) => {
      if (!p) return;
      const sh1 = silhouette(p.sprite, 1.2 * uD); const sh2 = silhouette(p.sprite, 9 * uD);
      p.shT = sh1; p.shS = sh2;
    });
    leaves = buildLeaves(cw, ch, uD);
    root.dataset.mode = glFailed ? 'flat' : 'gl';
    // states follow the new sizes
    plates.forEach((p, i) => { if (!p) return; const s = st[i]; if (s.th === null || s.phase === 'rest' || s.phase === 'hung') s.th = s.open ? p.phi : p.rho; });
    syncDom(); draw(); placeButtons(); kick();
  }
  function crackPath(cw, ch, uD) {
    const r = rng(77); const seg = []; const wd = []; const endY = ch * 0.5;
    let x = cw * 0.745; let y = -8 * uD; const a0 = Math.PI / 2 + 0.15; let w = 2.6 * uD; let sign = 1; let i = 0;
    while (y < endY && seg.length < 48) {
      const L = (5 + 20 * r()) * uD; sign = -sign; const a = a0 + sign * (0.25 + 0.55 * r()) + (r() - 0.5) * 0.2;
      const nx = x + Math.cos(a) * L; const ny = y + Math.sin(a) * L;
      let nw = clamp(w + (r() - 0.5) * 1.5 * uD, 0.5 * uD, 3 * uD); nw *= clamp((endY - ny) / (0.16 * ch), 0.25, 1);
      seg.push([x, y, nx, ny]); wd.push([w, nw]);
      if (i === 4 || i === 10 || i === 16) {
        let bx = nx; let by = ny; let ba = a0 + (i === 10 ? -1 : 1) * (0.85 + 0.3 * r()); let bw = 1.5 * uD;
        for (let k = 0; k < 4; k++) { const bl = (6 + 8 * r()) * uD; ba += (r() - 0.5) * 0.7; const bnx = bx + Math.cos(ba) * bl; const bny = by + Math.sin(ba) * bl; const bnw = Math.max(0.3 * uD, bw * 0.6); seg.push([bx, by, bnx, bny]); wd.push([bw, bnw]); bx = bnx; by = bny; bw = bnw; }
      }
      i++;
      if (i === 9 || i === 20) { x = nx + (r() < 0.5 ? -1 : 1) * 6 * uD; y = ny - 3 * uD; } else { x = nx; y = ny; }
      w = nw;
    }
    return { seg, wd };
  }
  function strokeSet(cw, ch, uD) {
    const r = rng(55); const A = []; const B = [];
    for (let i = 0; i < 11; i++) {
      const len = (300 + 380 * r()) * uD; const wid = (60 + 80 * r()) * uD; const ang = (r() - 0.5) * Math.PI; const arc = (r() - 0.5) * 0.14;
      const cx = cw * (0.02 + 0.96 * r()); const cy = ch * (0.02 + 0.96 * r());
      const sgn = (-Math.sin(ang) * 0.97 - Math.cos(ang) * 0.26) >= 0 ? 1 : -1;
      A.push([cx, cy, ang, len / 2]); B.push([wid / 2, arc, 0.75 + 0.6 * r(), sgn]);
    }
    return { A, B };
  }
  function glBuild(G, wall, paint, wallLin, enLin, col, uD, S, seed) {
    const { gl, c: glc } = G; const { cw, ch } = geo;
    const sun = clamp(Number(o.sun) || 0, 0, 100) / 100; const el = lerp(17, 60, sun) * RAD;
    const L = [Math.cos(el) * 0.97, -Math.cos(el) * 0.26, Math.sin(el)];
    const flatW = [0.11 + 0.92, 0.065 + 0.92 * 0.86, 0.04 + 0.92 * 0.62];
    const alb = wallLin.map((v, i) => clamp(v / flatW[i], 0, 1.8));
    glc.width = cw; glc.height = ch; gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND);
    // height field
    const ht = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ht);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ht, 0);
    const cp = crackPath(cw, ch, uD); const ca = new Float32Array(256); const cwv = new Float32Array(128); cp.seg.forEach((q, i) => { ca.set(q, i * 4); cwv.set(cp.wd[i], i * 2); });
    const ss = strokeSet(cw, ch, uD); const sa = new Float32Array(72); const sb = new Float32Array(72); ss.A.forEach((q, i) => sa.set(q, i * 4)); ss.B.forEach((q, i) => sb.set(q, i * 4));
    gl.useProgram(G.h.p); gl.uniform2f(G.h.loc('uRes'), cw, ch); gl.uniform1f(G.h.loc('uPx'), uD); gl.uniform1f(G.h.loc('uSeed'), seed); gl.uniform4fv(G.h.loc('uCrack'), ca); gl.uniform2fv(G.h.loc('uCW'), cwv); gl.uniform1i(G.h.loc('uN'), cp.seg.length);
    gl.uniform4fv(G.h.loc('uStrokeA'), sa); gl.uniform4fv(G.h.loc('uStrokeB'), sb); gl.uniform1i(G.h.loc('uNS'), ss.A.length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // light
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
    const pt = texFrom(gl, 2, paint, true);
    const p0 = new Float32Array(12); const p1 = new Float32Array(12);
    plates.forEach((p, i) => { if (!p) return; p0.set([p.cx, p.cy, p.hs[0], p.hs[1]], i * 4); p1.set([p.rad, p.shape, p.rho, 1], i * 4); });
    gl.useProgram(G.w.p); const wl = G.w.loc;
    gl.uniform1i(wl('uH'), 1); gl.uniform1i(wl('uPaint'), 2); gl.uniform2f(wl('uRes'), cw, ch); gl.uniform1f(wl('uPx'), uD); gl.uniform1f(wl('uRelief'), lerp(1.8, 0.9, sun)); gl.uniform1f(wl('uSeed'), seed);
    gl.uniform3fv(wl('uAlb'), alb); gl.uniform3fv(wl('uLight'), L); gl.uniform4fv(wl('uP0'), p0); gl.uniform4fv(wl('uP1'), p1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const wx = wall.getContext('2d'); wx.drawImage(glc, 0, 0);
    gl.deleteTexture(pt); gl.deleteTexture(ht); gl.deleteFramebuffer(fbo);
    // plates
    plates.forEach((p) => {
      if (!p) return;
      const blue = p.cfg.kind === 'blue'; const base = blue ? enLin : toLin([240, 236, 224]);
      const onBlue = lum(col.enamel) < 0.3 ? toLin([246, 243, 234]) : toLin([20, 16, 14]);
      const ink = blue ? onBlue : toLin([20, 16, 14]);
      const sw = p.sw; const sh = p.sh; glc.width = sw; glc.height = sh; gl.viewport(0, 0, sw, sh);
      const lt = texFrom(gl, 0, p.letters, true);
      gl.useProgram(G.pl.p); const q = G.pl.loc;
      gl.uniform1i(q('uLet'), 0); gl.uniform2f(q('uSize'), sw, sh); gl.uniform2f(q('uOrigin'), p.cx, p.cy); gl.uniform2f(q('uCanvas'), cw, ch);
      gl.uniform4f(q('uShape'), p.hs[0], p.hs[1], p.rad, p.shape); gl.uniform3fv(q('uBase'), base); gl.uniform3fv(q('uInk'), ink); gl.uniform3fv(q('uLight'), L);
      gl.uniform4fv(q('uRefl'), p.cfg.refl); gl.uniform1f(q('uU'), uD); gl.uniform1f(q('uSeed'), 3 + p.i * 5.3); gl.uniform1f(q('uDome'), 0.12); gl.uniform1f(q('uPoolDark'), blue ? 0.24 : 0.09);
      const chips = new Float32Array(32); p.chips.forEach((cc, i) => chips.set(cc, i * 4)); gl.uniform4fv(q('uChip'), chips);
      const holes = new Float32Array(6); p.screws.forEach((s, i) => holes.set([s.x, s.y, p.headR * 0.5], i * 3)); gl.uniform3fv(q('uHole'), holes);
      gl.uniform3f(q('uCal'), 1 / (0.16 + 0.9), 1 / (0.192 + 0.9 * 0.86), 1 / (0.272 + 0.9 * 0.62));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const spr = makeCanvas(sw, sh); spr.getContext('2d').drawImage(glc, 0, 0); p.sprite = spr; gl.deleteTexture(lt);
    });
  }
  function flatBuild(wall, paint, col, wallLin) {
    const { cw, ch, uD } = geo; const x = wall.getContext('2d');
    const gr = x.createLinearGradient(cw, 0, 0, ch); gr.addColorStop(0, rgbCss(col.wall)); gr.addColorStop(1, rgbCss(col.wall.map((v) => Math.round(v * 0.55))));
    x.fillStyle = gr; x.fillRect(0, 0, cw, ch);
    plates.forEach((p) => {
      if (!p) return;
      x.save(); x.translate(p.cx, p.cy); x.rotate(p.rho); x.fillStyle = 'rgba(255,235,190,0.35)';
      x.beginPath(); if (p.shape === 0) x.roundRect(-p.hs[0] - 8 * uD, -p.hs[1] - 8 * uD, p.w + 16 * uD, p.h + 16 * uD, p.rad); else x.ellipse(0, 0, p.hs[0] + 8 * uD, p.hs[1] + 8 * uD, 0, 0, TAU); x.fill(); x.restore();
    });
    x.drawImage(paint, 0, 0);
    plates.forEach((p) => {
      if (!p) return; const c = makeCanvas(p.sw, p.sh); const y = c.getContext('2d'); y.translate(p.sw / 2, p.sh / 2);
      const blue = p.cfg.kind === 'blue'; y.fillStyle = blue ? rgbCss(col.enamel) : '#efebe0';
      y.beginPath(); if (p.shape === 0) y.roundRect(-p.hs[0], -p.hs[1], p.w, p.h, p.rad); else y.ellipse(0, 0, p.hs[0], p.hs[1], 0, 0, TAU); y.fill();
      y.strokeStyle = 'rgba(255,255,255,0.5)'; y.lineWidth = 2 * uD; y.stroke();
      y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-atop'; y.fillStyle = blue ? '#f6f3ea' : '#171210'; y.drawImage(p.letters, 0, 0);
      const t = makeCanvas(p.sw, p.sh); const tx = t.getContext('2d'); tx.drawImage(p.letters, 0, 0); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = blue ? '#f6f3ea' : '#171210'; tx.fillRect(0, 0, p.sw, p.sh);
      y.globalCompositeOperation = 'source-over'; y.drawImage(t, 0, 0);
      p.sprite = c;
    });
  }

  function paintStory(c, p, r, S) {
    const rect = p.rect; if (!p.info.name && !p.info.sentence) return;
    const rw = rect.w; const rh = rect.h; const name = (p.info.name || '').toUpperCase(); const sentence = p.info.sentence || '';
    let fn = Math.min(rh * 0.3, 0.075 * geo.ch, rw * 0.17); const minN = 13 * S; let nl = []; let sl = []; let fs = 0;
    for (let guard = 0; guard < 40; guard++) {
      fs = Math.max(fn * 0.62, 12.5 * S);
      mctx.font = FONT.paintName(fn); nl = name ? wrapLines(mctx, name, rw) : [];
      mctx.font = FONT.paintText(fs); sl = sentence ? wrapLines(mctx, sentence, rw) : [];
      const tot = nl.length * fn * 1.02 + (nl.length && sl.length ? 0.42 * fn : 0) + sl.length * fs * 1.16;
      if (tot <= rh || fn <= minN) {
        if (tot > rh) { const room = Math.max(1, Math.floor((rh - nl.length * fn * 1.02 - 0.42 * fn) / (fs * 1.16))); if (sl.length > room) { sl = sl.slice(0, room); sl[room - 1] = `${sl[room - 1].replace(/[\s,.;:]+$/, '')}…`; } }
        break;
      }
      fn *= 0.93;
    }
    const tot = nl.length * fn * 1.02 + (nl.length && sl.length ? 0.42 * fn : 0) + sl.length * fs * 1.16;
    c.save(); c.translate(p.cx, p.cy); c.rotate(p.rho + (r() - 0.5) * 0.012);
    c.fillStyle = p.paintCss; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    let y = rect.y + Math.max(0, (rh - tot) * 0.25);
    const line = (txt, font, size, track) => {
      c.font = font; y += size * 0.86; let x = rect.x; c.save(); c.translate(0, (r() - 0.5) * size * 0.05);
      for (const ch of txt) { const w = c.measureText(ch).width; c.save(); c.translate(x + w / 2, y); c.rotate((r() - 0.5) * 0.034); const dy = (r() - 0.5) * size * 0.035; c.globalAlpha = 0.5; c.fillText(ch, -w / 2 + (r() - 0.5) * size * 0.03, dy + (r() - 0.5) * size * 0.025); c.globalAlpha = 0.96; c.fillText(ch, -w / 2, dy); c.restore(); x += w + track; }
      c.restore(); y += size * 0.16;
    };
    nl.forEach((t) => line(t, FONT.paintName(fn), fn, fn * 0.035)); if (nl.length && sl.length) y += 0.42 * fn - fn * 0.14;
    sl.forEach((t) => line(t, FONT.paintText(fs), fs * 1.12 > 0 ? fs : fs, 0));
    c.restore();
  }
  function paintRust(c, p, r) {
    const U = p.uD; c.save();
    p.scr.forEach((s, i) => {
      let gr = c.createRadialGradient(s.x, s.y, p.headR * 0.5, s.x, s.y, p.headR * 3.2); gr.addColorStop(0, 'rgba(96,40,12,0.5)'); gr.addColorStop(1, 'rgba(96,40,12,0)'); c.fillStyle = gr; c.beginPath(); c.arc(s.x, s.y, p.headR * 3.2, 0, TAU); c.fill();
      const len = (110 + 140 * r()) * U; const w = p.headR * (0.8 + 0.5 * r()); const sk = (r() - 0.5) * 0.1 * len;
      gr = c.createLinearGradient(0, s.y, 0, s.y + len); gr.addColorStop(0, 'rgba(100,42,14,0.42)'); gr.addColorStop(0.6, 'rgba(100,42,14,0.16)'); gr.addColorStop(1, 'rgba(100,42,14,0)');
      c.fillStyle = gr; c.beginPath(); c.moveTo(s.x - w * 0.5, s.y); c.lineTo(s.x + w * 0.5, s.y); c.lineTo(s.x + sk + w * 0.18, s.y + len); c.lineTo(s.x + sk - w * 0.18, s.y + len); c.closePath(); c.fill();
      void i;
    });
    c.restore();
  }

  // ---- per frame
  function pose(p, i) { const s = st[i]; const th = s.th === null ? p.rho : s.th; const wob = s.tj < 0.5 ? s.jolt * 0.0075 * Math.exp(-s.tj / 0.08) * Math.sin(s.tj * 72) : 0; return th + wob; }
  function draw() {
    if (!wallC || !geo) return;
    const { cw, ch, uD } = geo;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(wallC, 0, 0);
    for (const i of order) {
      const p = plates[i]; if (!p) continue; const s = st[i];
      const th = pose(p, i); const ctr = plateCenter(p, th); const hot = s.hv;
      const open = Math.abs(th - p.rho) > 0.004; const lift = 1 + 0.45 * Math.min(1, Math.abs(s.om) / 3) + (open ? 0.35 : 0) + 0.12 * hot;
      const off = p.stand * lift; const dx = -2.8 * off; const dy = 0.7 * off;
      ctx.globalCompositeOperation = 'multiply';
      for (const [sh, k, a] of [[p.shS, 1.2, 0.3], [p.shT, 1, 0.76]]) {
        ctx.setTransform(Math.cos(th), Math.sin(th), -Math.sin(th), Math.cos(th), ctr.x + dx * k, ctr.y + dy * k);
        ctx.globalAlpha = a; ctx.drawImage(sh.c, -sh.c.width / 2, -sh.c.height / 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(Math.cos(th), Math.sin(th), -Math.sin(th), Math.cos(th), ctr.x, ctr.y); ctx.drawImage(p.sprite, -p.sw / 2, -p.sh / 2);
      // screws
      p.scr.forEach((sc, k) => {
        const looseOne = k === p.loose; const sOut = looseOne ? s.out : 0; const scale = 1 + 0.16 * sOut;
        const standH = (looseOne && open ? 4 * uD : p.stand + 3 * uD) + sOut * 4 * uD; const hx = -2.15 * standH * 0.55; const hy = 0.55 * standH * 0.55;
        ctx.setTransform(1, 0, 0, 1, sc.x + hx * 0.9, sc.y + hy * 0.9); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.8; const dsz = p.headShadow.width * scale; ctx.drawImage(p.headShadow, -dsz / 2, -dsz / 2, dsz, dsz);
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; const bsz = p.screwImg.width * scale; ctx.drawImage(p.screwImg, sc.x - bsz / 2, sc.y - bsz / 2, bsz, bsz);
      });
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const amount = clamp(Number(o.leaves) || 0, 0, 100) / 100;
    if (amount > 0.01) {
      ctx.globalCompositeOperation = 'multiply';
      for (const L of leaves) {
        const t = T; const dx = L.ax * Math.sin(0.31 * t + L.ph) + 1.2 * Math.sin(0.83 * t + 1 + L.ph); const dy = L.ay * Math.sin(0.27 * t + 2 + L.ph) + 0.8 * Math.sin(0.71 * t + L.ph); const rot = L.rot * Math.sin(0.23 * t + L.ph);
        ctx.setTransform(1, 0, 0, 1, cw * 1.05 + dx * uD, dy * uD); ctx.rotate(rot); ctx.translate(-cw * 1.05, 0);
        ctx.globalAlpha = L.alpha * amount * 1.25; ctx.drawImage(L.c, -L.M, -L.M, cw + 2 * L.M, ch + 2 * L.M);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
  function placeButtons() {
    if (!geo) return; const { S } = geo;
    plates.forEach((p, i) => {
      const e = els[i]; if (!e) return;
      if (!p) { e.art.hidden = true; return; }
      e.art.hidden = false; const th = pose(p, i); const c = plateCenter(p, th); const co = Math.abs(Math.cos(th)); const si = Math.abs(Math.sin(th));
      const hx = co * p.hs[0] + si * p.hs[1]; const hy = si * p.hs[0] + co * p.hs[1];
      const st2 = e.hit.style; st2.left = `${(c.x - hx) / S}px`; st2.top = `${(c.y - hy) / S}px`; st2.width = `${(2 * hx) / S}px`; st2.height = `${(2 * hy) / S}px`; e.hit.dataset.shape = String(p.shape);
    });
  }
  function syncDom() {
    const infos = [parsePlate(o.first), parsePlate(o.second), parsePlate(o.third)];
    els.forEach((e, i) => { const inf = infos[i]; e.fig.textContent = inf.num; e.nm.textContent = inf.name; e.story.textContent = inf.sentence; e.hit.setAttribute('aria-expanded', st[i].open ? 'true' : 'false'); });
  }

  // ---- motion
  const DELAY = 0.15;
  function stepPlate(p, i, dt) {
    const s = st[i]; if (s.th === null) s.th = p.rho;
    s.tj += dt; if (s.tj > 0.6) s.jolt = 0;
    s.out += ((s.open ? 1 : 0) - s.out) * Math.min(1, dt * (s.open ? 16 : 6));
    s.hv += ((s.hover ? 1 : 0) - s.hv) * Math.min(1, dt * 10);
    const sag = Math.sign(p.phi - p.rho) * 1.5 * RAD;
    if (s.phase === 'give') {
      s.t += dt; const k = smooth(0, DELAY, s.t); s.th = p.rho + sag * k + Math.sin(s.t * 90) * 0.0025 * k * (1 - k) * 4; s.om = 0;
      if (s.t >= DELAY) { s.phase = 'fall'; s.th = p.rho + sag; s.om = 0; }
    } else if (s.phase === 'fall' || s.phase === 'hung') {
      const w = TAU / (p.cfg.period * Math.sqrt(1 - 0.28 * 0.28)); const c = 2 * 0.28 * w; const n = Math.max(1, Math.ceil(dt / (1 / 240))); const h = dt / n;
      for (let k = 0; k < n; k++) { s.om += (-w * w * Math.sin(s.th - p.phi) - c * s.om) * h; s.th += s.om * h; }
      if (Math.abs(s.th - p.phi) < 0.0008 && Math.abs(s.om) < 0.004) { s.th = p.phi; s.om = 0; s.phase = 'hung'; }
    } else if (s.phase === 'ret') {
      const w = TAU / (0.95 * (p.cfg.period / 1.4) ** 0.5); const near = Math.abs(s.th - p.rho) < 3 * RAD; const kk = near ? 3 : 1; const c = 2 * 0.82 * w; const n = Math.max(1, Math.ceil(dt / (1 / 240))); const h = dt / n;
      for (let k = 0; k < n; k++) { s.om += (-w * w * kk * (s.th - p.rho) - c * s.om) * h; s.th += s.om * h; }
      if (Math.abs(s.th - p.rho) < 0.7 * RAD && Math.abs(s.om) < 0.9) { s.th = p.rho; s.om = 0; s.phase = 'rest'; s.jolt = 1; s.tj = 0; }
    }
  }
  function moving() {
    return plates.some((p, i) => { if (!p) return false; const s = st[i]; return s.phase === 'give' || s.phase === 'ret' || (s.phase === 'fall') || s.tj < 0.6 || Math.abs(s.out - (s.open ? 1 : 0)) > 0.004 || Math.abs(s.hv - (s.hover ? 1 : 0)) > 0.004; });
  }
  function toggle(i) {
    const p = plates[i]; if (!p) return; const s = st[i]; s.open = !s.open;
    order = order.filter((k) => k !== i); order.push(i);
    if (reduceMq.matches) { s.phase = s.open ? 'hung' : 'rest'; s.th = s.open ? p.phi : p.rho; s.om = 0; s.out = s.open ? 1 : 0; s.jolt = 0; }
    else if (s.open) { if (s.phase === 'rest') { s.phase = 'give'; s.t = 0; } else { s.phase = 'fall'; } }
    else { s.phase = 'ret'; }
    els[i].hit.setAttribute('aria-expanded', s.open ? 'true' : 'false');
    draw(); placeButtons(); kick();
  }
  function frame(now) {
    raf = 0; if (!alive) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
    const still = reduceMq.matches; if (!still) T += dt;
    plates.forEach((p, i) => { if (p) stepPlate(p, i, dt); });
    draw(); placeButtons();
    const amount = clamp(Number(o.leaves) || 0, 0, 100);
    if (visible && ((!still && amount > 0) || moving())) raf = requestAnimationFrame(frame); else last = 0;
  }
  function kick() { if (!raf && alive && visible) { last = 0; raf = requestAnimationFrame(frame); } }
  function schedule() { if (!pending && alive) pending = requestAnimationFrame(build); }

  // ---- input
  function localPoint(e) { const r = root.getBoundingClientRect(); const sx = root.offsetWidth / (r.width || 1); return { x: (e.clientX - r.left) * sx * geo.S, y: (e.clientY - r.top) * (root.offsetHeight / (r.height || 1)) * geo.S }; }
  function plateAt(pt) {
    if (!geo) return -1;
    for (let k = order.length - 1; k >= 0; k--) {
      const i = order[k]; const p = plates[i]; if (!p) continue; const th = pose(p, i); const c = plateCenter(p, th); const cs = Math.cos(-th); const sn = Math.sin(-th); const rx = pt.x - c.x; const ry = pt.y - c.y;
      if (sdShapeJS(cs * rx - sn * ry, sn * rx + cs * ry, p.hs[0], p.hs[1], p.rad, p.shape) < 4 * geo.S) return i;
    }
    return -1;
  }
  const onMove = (e) => {
    if (!geo) return; const i = plateAt(localPoint(e));
    if (i !== hoverIdx) { if (hoverIdx >= 0) st[hoverIdx].hover = false; hoverIdx = i; if (i >= 0) st[i].hover = true; root.style.cursor = i >= 0 ? 'pointer' : ''; kick(); }
  };
  const onLeave = () => { if (hoverIdx >= 0) st[hoverIdx].hover = false; hoverIdx = -1; root.style.cursor = ''; kick(); };
  const onClick = (e) => {
    const b = e.target.closest && e.target.closest('.mt-house-numbers__hit');
    if (b && e.detail === 0) { toggle(Number(b.dataset.i)); return; }
    if (!geo) return; const i = plateAt(localPoint(e)); if (i >= 0) toggle(i);
  };
  root.addEventListener('pointermove', onMove, { passive: true });
  root.addEventListener('pointerleave', onLeave);
  root.addEventListener('click', onClick);

  const ro = new ResizeObserver(() => schedule()); ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) kick(); }, { rootMargin: '200px' }); io.observe(root);
  const onFonts = () => schedule(); document.fonts.addEventListener('loadingdone', onFonts);
  const onMq = () => { T = 12.3; schedule(); }; reduceMq.addEventListener('change', onMq);
  if (reduceMq.matches) T = 12.3;
  schedule();

  return {
    update(next) {
      o = { ...o, ...next }; schedule();
    },
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf); if (pending) cancelAnimationFrame(pending);
      ro.disconnect(); io.disconnect(); document.fonts.removeEventListener('loadingdone', onFonts); reduceMq.removeEventListener('change', onMq);
      root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerleave', onLeave); root.removeEventListener('click', onClick);
      root.style.cursor = ''; delete root.dataset.mode; delete root.dataset.glError;
      if (g) { const ext = g.gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); g = null; }
      els.forEach((e, i) => { e.fig.textContent = orig[i].fig; e.nm.textContent = orig[i].nm; e.story.textContent = orig[i].story; e.hit.setAttribute('aria-expanded', orig[i].exp); e.hit.removeAttribute('style'); e.hit.removeAttribute('data-shape'); e.art.hidden = false; });
      const w = canvas.width; canvas.width = w;
    },
  };
}
