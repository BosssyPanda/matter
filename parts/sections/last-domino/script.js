const H = 1;
const T = 0.26;
const G = 9.81;
const FLAT = Math.PI / 2;

/* Planar rigid bodies: every slab turns about its front foot. A slab meets the next one with its top front corner on the next one's back face (no friction, almost no bounce).
   Returns the angle of every slab 120 times a second, and the moments where something hit something. Pure numbers, no DOM. */
function simulate(widths, gap, push = 2.3) {
  const n = widths.length;
  const pitch = T + gap;
  const m = widths.map((w) => w);
  const I = m.map((mm) => (mm * (H * H + T * T)) / 3);
  const P = widths.map((_, i) => i * pitch);
  const th = new Float64Array(n);
  const om = new Float64Array(n);
  const hit = new Array(n).fill(false);
  const floor = new Array(n).fill(false);
  const DT = 1 / 1200;
  const SUB = 10;
  const MAX = 18;
  const samples = widths.map(() => []);
  const events = [];
  let land = -1;
  let calm = 0;
  om[0] = push;
  for (let step = 0; step * DT < MAX; step++) {
    const now = step * DT;
    if (step % SUB === 0) for (let i = 0; i < n; i++) samples[i].push(th[i]);
    for (let i = 0; i < n; i++) {
      const tq = m[i] * G * (0.5 * H * Math.sin(th[i]) - 0.5 * T * Math.cos(th[i]));
      om[i] += (tq / I[i]) * DT;
      om[i] *= 1 - 0.3 * DT;
    }
    for (let it = 0; it < 6; it++) {
      for (let i = 0; i < n - 1; i++) {
        const j = i + 1;
        const si = Math.sin(th[i]); const ci = Math.cos(th[i]); const sj = Math.sin(th[j]); const cj = Math.cos(th[j]);
        const cx = P[i] + H * si; const cy = H * ci;
        const bx = P[j] - T * cj; const by = T * sj;
        const nx = -cj; const ny = sj;
        const s = (cx - bx) * nx + (cy - by) * ny;
        const tt = (cx - bx) * sj + (cy - by) * cj;
        if (s > 0.004 || tt < -0.05 || tt > H + 0.03) continue;
        const armI = cy * nx - (cx - P[i]) * ny;
        const armJ = cy * nx - (cx - P[j]) * ny;
        const vn = om[i] * armI - om[j] * armJ;
        const k = (armI * armI) / I[i] + (armJ * armJ) / I[j];
        const pen = Math.max(0, -s - 0.002);
        const target = Math.min(1.2, (0.2 * pen) / DT);
        const J = (target - vn) / k;
        if (J > 0) {
          if (it === 0 && !hit[i] && vn < -0.3) { hit[i] = true; events.push({ t: now, a: Math.min(1, -vn / 3), i: j }); }
          om[i] += (J * armI) / I[i];
          om[j] -= (J * armJ) / I[j];
        }
      }
    }
    let moving = 0;
    for (let i = 0; i < n; i++) {
      th[i] += om[i] * DT;
      if (th[i] < 0) { th[i] = 0; if (om[i] < 0) om[i] = 0; }
      if (th[i] > FLAT) {
        th[i] = FLAT;
        if (om[i] > 0) {
          if (!floor[i] && om[i] > 0.4 && i === n - 1) { floor[i] = true; land = now; events.push({ t: now, a: Math.min(1, om[i] / 3), i, floor: true }); }
          om[i] = -0.08 * om[i];
        }
      }
      if (Math.abs(om[i]) > 0.02) moving++;
    }
    if (step * DT > 0.8 && moving === 0) calm++; else calm = 0;
    if (calm > 600) break;
  }
  if (land < 0) land = (samples[0].length / 120) * 0.9;
  const len = samples[0].length;
  return { theta: samples.map((a) => Float32Array.from(a)), len, end: (len - 1) / 120, land, events, pitch };
}
const VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aUV;
uniform mat4 uVP; uniform mat4 uM; uniform mat4 uLVP;
out vec3 vW; out vec3 vN; out vec3 vObj; out vec3 vUVF; out vec4 vLS; out vec3 vT; out vec3 vB;
void main(){ vec4 w = uM*vec4(aPos,1.); vW=w.xyz; vN=mat3(uM)*aNrm; vObj=aPos; vUVF=aUV; vT=mat3(uM)*vec3(0.,0.,1.); vB=mat3(uM)*vec3(0.,1.,0.); vLS=uLVP*vec4(w.xyz+normalize(vN)*.014,1.); gl_Position=uVP*w; }`;
const VS_DEPTH = `#version 300 es
layout(location=0) in vec3 aPos; uniform mat4 uVP; uniform mat4 uM; void main(){ gl_Position=uVP*(uM*vec4(aPos,1.)); }`;
const FS_DEPTH = `#version 300 es
precision mediump float; out vec4 o; void main(){ o=vec4(1.); }`;
const COMMON = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec3 vN; in vec3 vObj; in vec3 vUVF; in vec4 vLS; in vec3 vT; in vec3 vB;
uniform vec3 uEye; uniform vec3 uL; uniform vec3 uL2; uniform vec3 uFill; uniform vec3 uGround; uniform vec3 uSlab; uniform vec3 uBone; uniform vec3 uBrass; uniform vec3 uPlateC; uniform vec3 uInk; uniform vec2 uRes; uniform float uSpec;
uniform sampler2DShadow uSh; uniform vec2 uShTexel;
out vec4 outc;
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float hash13(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash12(i),hash12(i+vec2(1.,0.)),f.x), mix(hash12(i+vec2(0.,1.)),hash12(i+vec2(1.,1.)),f.x), f.y); }
float vnoise3(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x), mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y), mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x), mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y), f.z); }
float fbm2(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*vnoise3(p); p=p*2.03+17.1; a*=.5; } return s; }
float box(vec3 r, vec3 d, vec2 hf, float soft){ vec3 s1=normalize(cross(d,vec3(0.,1.,0.))); vec3 s2=cross(s1,d); float c=dot(r,d); if(c<.05) return 0.; vec2 q=vec2(dot(r,s1),dot(r,s2))/c; return smoothstep(hf.x+soft,hf.x-soft,abs(q.x))*smoothstep(hf.y+soft,hf.y-soft,abs(q.y)); }
vec3 envMap(vec3 r, float rough){
  float soft=.03+rough*.8; vec3 col;
  if(r.y<0.) col=uGround*(.5+.3*smoothstep(-.7,0.,r.y)); else col=mix(vec3(.16,.24,.26)*.85, vec3(.025,.032,.04), smoothstep(0.,.7,r.y));
  col += vec3(1.,.94,.84)*box(r,uL,vec2(.30,.19),soft)*(3.4);
  col += vec3(.80,.95,.98)*box(r,uL2,vec2(.22,.9),soft)*1.9;
  return col;
}
vec3 tone(vec3 c){ c=max(c,0.); vec3 hi=max(c-.8,0.); c=min(c,.8)+hi/(1.+hi*1.7); return pow(c,vec3(1./2.2)); }
float shadowAt(vec4 ls, float nl){ vec3 p=ls.xyz/ls.w*.5+.5; if(p.x<0.||p.x>1.||p.y<0.||p.y>1.) return 1.; float b=.0005+.0013*(1.-nl);
  float ang=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853; float ca=cos(ang), sa=sin(ang); float s=0.;
  for(int i=0;i<12;i++){ float r=sqrt((float(i)+.5)/12.)*1.9; float ph=float(i)*2.39996; vec2 o=vec2(cos(ph),sin(ph))*r; o=vec2(ca*o.x-sa*o.y, sa*o.x+ca*o.y);
    s+=texture(uSh, vec3(p.xy+o*uShTexel, p.z-b)); } return s*.0833333; }
float dither(){ return (hash12(gl_FragCoord.xy)-.5)/255.; }
`;
const FS_SLAB = COMMON + `
uniform sampler2D uFace; uniform vec2 uFaceSize; uniform float uSeed;
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(uEye-vW); vec3 T=normalize(vT), B=normalize(vB);
  vec2 uv=vUVF.xy; float bone=0., brassm=0., edge=0.;
  if(vUVF.z<.5){
    vec2 ts=1./vec2(textureSize(uFace,0)); vec2 d=ts*1.6;
    vec4 m=texture(uFace,uv); bone=m.r; brassm=m.g;
    vec2 g=vec2(texture(uFace,uv+vec2(d.x,0.)).r-texture(uFace,uv-vec2(d.x,0.)).r, texture(uFace,uv+vec2(0.,d.y)).r-texture(uFace,uv-vec2(0.,d.y)).r);
    edge=clamp(length(g)*1.5,0.,1.); N=normalize(N-(g.x*T+g.y*B)*.35);
  }
  vec3 o=vObj*vec3(1.,1.,1.);
  float cloud=fbm3(o*vec3(1.5,2.4,1.5)*1.7+uSeed);
  float vein=pow(abs(sin((o.y*2.3+o.z*1.4+cloud*5.5+uSeed)*3.1)),7.);
  vec3 bak=uSlab*(.78+.40*cloud); bak=mix(bak, bak*vec3(.60,.48,.44), .42*vein*smoothstep(.32,.7,cloud));
  float scr=smoothstep(.93,1.,vnoise(vec2(dot(o.yz,vec2(.8,.6))*95.+uSeed, dot(o.yz,vec2(-.6,.8))*2.)));
  vec2 bp=uv*uFaceSize; float gr=fbm2(bp*vec2(34.,7.)+uSeed); float fleck=step(.987,hash12(floor(bp*150.)));
  vec3 boneC=uBone*(.90+.10*gr)*(1.-.42*fleck);
  vec3 alb=mix(bak,boneC,bone); alb=mix(alb,uBrass*.85,brassm); alb*=1.-.62*edge*(1.-brassm);
  float rough=mix(.07,.40,bone); rough=mix(rough,.2,brassm);
  float nl=max(dot(N,uL),0.); float sh=shadowAt(vLS,max(dot(normalize(vN),uL),0.));
  float nf=max(dot(N,uFill),0.);
  vec3 amb=mix(uGround*.5, vec3(.58,.60,.64)*.34, N.y*.5+.5);
  float up=clamp(vW.y/2.2,0.,1.); float side=1.-abs(normalize(vN).y);
  float ground=mix(1.,.46+.54*smoothstep(0.,.75,up),side); vec3 bounce=uGround*.34*side*pow(1.-up,2.)*(.4+.6*nf);
  vec3 diff=alb*(vec3(1.06,.95,.80)*1.02*nl*sh + vec3(1.,.96,.90)*.62*nf*ground + amb*.75*ground + bounce + .02);
  vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.); float fr=pow(1.-nv,5.);
  float F=mix(.062,.04,bone)+(1.-.062)*fr*mix(1.,.35,bone);
  vec3 spec=envMap(R,rough)*F*(.30+.70*sh)*(1.-.55*scr*(1.-bone))*uSpec;
  vec3 col=diff+spec;
  if(brassm>0.){ vec3 f0=uBrass; vec3 fm=f0+(1.-f0)*fr; col=mix(col, envMap(R,.2)*fm*(.4+.6*sh)+f0*(.16+nf*.3+nl*sh*.3), brassm); }
  outc=vec4(tone(col)+dither(),1.);
}`;
const FS_BRASS = COMMON + `
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(uEye-vW);
  float fine=vnoise(vec2(vUVF.x*7.,vUVF.y*11.));
  float rough=.13+.07*fine;
  vec3 T=normalize(vT);
  float nl=max(dot(N,uL),0.); float sh=shadowAt(vLS,nl); float nf=max(dot(N,uFill),0.);
  vec3 R=reflect(-V,N); float nv=max(dot(N,V),0.); float fr=pow(1.-nv,5.);
  vec3 f0=uBrass*(.95+.07*fine); vec3 fm=f0+(1.-f0)*fr;
  vec3 e=envMap(R,rough); e=mix(e,vec3(dot(e,vec3(.3,.6,.1)))*vec3(1.08,1.,.9),.7);
  vec3 col=e*fm*1.25*(.38+.62*sh) + f0*(nl*sh*.34+nf*.26+.08);
  outc=vec4(tone(col)+dither(),1.);
}`;
const FS_FLOOR = COMMON + `
uniform sampler2D uAnswer; uniform sampler2D uRefl; uniform vec4 uPlate; uniform vec4 uAO[12]; uniform int uN; uniform float uRing; uniform vec2 uImp; uniform vec3 uPost; uniform vec2 uPool;
float sdBox(vec2 p, vec2 c, vec2 hs, float r){ vec2 q=abs(p-c)-(hs-r); return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
void main(){
  vec2 p=vW.xz; vec3 N=vec3(0.,1.,0.); vec3 V=normalize(uEye-vW);
  float fp=length(fwidth(p));
  float cloud=fbm2(p*.33+3.), mid=vnoise(p*2.1+9.); float streak=vnoise(vec2(p.x*46.,p.y*1.6));
  float grain=hash12(floor(p*130.))*smoothstep(1.4,.5,fp*150.);
  vec3 alb=uGround*(1.+.10*(cloud-.5)+.05*(mid-.5)+.04*(streak-.5)*smoothstep(1.2,.4,fp*60.)+.05*(grain-.5));
  const float TS=2.0;
  vec2 tid=floor(p/TS); vec2 tf=(p-tid*TS);
  float dx=min(tf.x,TS-tf.x), dz=min(tf.y,TS-tf.y); float de=min(dx,dz);
  float aa=fp*1.2+.0015; float grout=smoothstep(.011+aa,.011-aa,de);
  float tv=hash12(tid+3.); alb*=.965+.07*tv; alb*=1.+.07*(vnoise(tf*2.3+tid*7.1)-.5)+.03*(vnoise(tf*9.+tid*3.7)-.5);
  float t1=clamp((dx-.011)/.06,0.,1.), t2=clamp((dz-.011)/.06,0.,1.);
  float gx=6.*t1*(1.-t1)/.06*(tf.x<TS*.5?1.:-1.), gz=6.*t2*(1.-t2)/.06*(tf.y<TS*.5?1.:-1.);
  N=normalize(vec3(-gx*.011,1.,-gz*.011));
  alb=mix(alb,uGround*vec3(.24,.40,.44),grout);
  vec2 pc=vec2((uPlate.x+uPlate.z)*.5,(uPlate.y+uPlate.w)*.5); vec2 hs=vec2((uPlate.z-uPlate.x)*.5,(uPlate.w-uPlate.y)*.5);
  float d=sdBox(p,pc,hs,.05); float inside=smoothstep(.003,-.003,d);
  float groove=exp(-pow((d+.005)/.0065,2.)); float brassL=exp(-pow((d+.085)/.0055,2.))*inside;
  vec2 bp=p*vec2(1.,1.); float gr=fbm2(bp*vec2(8.,44.)+4.); float fleck=step(.985,hash12(floor(p*110.)))*smoothstep(1.4,.5,fp*110.);
  vec3 boneC=uPlateC*(.92+.09*gr)*(1.-.4*fleck);
  alb=mix(alb,boneC,inside); alb=mix(alb,uBrass*.8,brassL); alb*=1.-.6*groove; N=normalize(mix(N,vec3(0.,1.,0.),inside));
  vec2 auv=vec2((p.y-uPlate.y)/(uPlate.w-uPlate.y),(p.x-uPlate.x)/(uPlate.z-uPlate.x));
  float rd=length(p-uImp); float rw=uRing*4.4; float on=step(.001,uRing);
  float rv=smoothstep(rw,rw-.6,rd)*on;
  vec2 ts=1./vec2(textureSize(uAnswer,0)); float ink=texture(uAnswer,auv).r*inside*rv;
  vec2 ag=vec2(texture(uAnswer,auv+vec2(ts.x*1.5,0.)).r-texture(uAnswer,auv-vec2(ts.x*1.5,0.)).r, texture(uAnswer,auv+vec2(0.,ts.y*1.5)).r-texture(uAnswer,auv-vec2(0.,ts.y*1.5)).r);
  float aedge=clamp(length(ag)*1.5,0.,1.)*inside*rv;
  alb=mix(alb,uInk*(.82+.3*fbm2(p*5.)),ink); alb*=1.-.6*aedge;
  float ringL=exp(-pow((rd-rw)/.14,2.))*smoothstep(1.8,.0,uRing)*on;
  float nl=max(dot(N,uL),0.); float sh=shadowAt(vLS,uL.y);
  float ao=1.;
  for(int i=0;i<12;i++){ if(i>=uN) break; vec4 s=uAO[i]; float xs=vW.x-s.x; float th=s.w; float cz=smoothstep(s.z+.18,s.z-.02,abs(vW.z-s.y));
    float occ=0.; float st=sin(th), ct=cos(th);
    if(xs>=0.){ float dd=xs*ct; occ=exp(-dd/.17)*.62*smoothstep(st+.55,st+.05,xs); }
    else { float inb=-.26*ct; if(xs>inb) occ=.8; else occ=exp(-(inb-xs)/.11)*.5*(1.-smoothstep(.0,1.3,th)); }
    ao*=1.-occ*cz; }
  vec2 pq=p-uPost.xy; ao*=1.-.55*exp(-dot(pq,pq)/(uPost.z*uPost.z));
  vec2 q=(p-uPool)/vec2(7.5,6.); float pool=.60+.50*exp(-dot(q,q)*.8);
  vec3 col=alb*(vec3(.12,.20,.23)+vec3(1.06,.98,.88)*(.92*nl/uL.y)*sh)*pool; col*=mix(1.,ao,.9);
  vec3 R=reflect(-V,N); float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);
  col+=envMap(R,.35)*fr*.8*(.35+.65*sh)*(1.-.6*grout); col+=envMap(R,.08)*.07*ink*(.4+.6*sh);
  vec2 ruv=gl_FragCoord.xy/uRes+N.xz*vec2(.35,.35)*.5; vec3 rf=pow(textureLod(uRefl,ruv,.6).rgb,vec3(2.2)); float mir=.045+.955*pow(1.-max(dot(N,V),0.),4.2); col=mix(col,col*.86,mir*(1.-inside)); col+=rf*mir*1.5*(1.-grout)*(1.-.8*inside);
  col+=ringL*vec3(.9,1.,.94)*.2*pool;
  vec2 sc=gl_FragCoord.xy/uRes-.5; col*=1.-.42*dot(sc,sc);
  outc=vec4(tone(col)+dither(),1.);
}`;
const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, k) => a + (b - a) * k;
const FONT = '"Krona One", sans-serif';
const psiFor = (aspect) => clamp(lerp(37, 43, clamp((aspect - 0.7) / 1.4, 0, 1)), 37, 43);
const TC = 0.27;            // seconds from pressing to the rod touching the first slab
const REWIND = 2.4;         // standing them up again runs this much faster than the fall
const LAMP_TINT = [1, 0.93, 0.82];
const BRASS = [0.78, 0.60, 0.26];
const ROD_LEN = 0.85;
const ROD_R = 0.05;
const ROD_Y = 0.3;
const POST_X = -1.0;
const STROKE = 0.4;

// ---------------------------------------------------------------- small maths
const v3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
const m4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(f, a, n, fr) { const t = 1 / Math.tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, (2 * fr * n) / (n - fr), 0]); },
  ortho(l, r, b, t, n, f) { return new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]); },
  look(e, c, u) { const f = v3.norm(v3.sub(c, e)); const s = v3.norm(v3.cross(f, u)); const w = v3.cross(s, f); return new Float32Array([s[0], w[0], -f[0], 0, s[1], w[1], -f[1], 0, s[2], w[2], -f[2], 0, -v3.dot(s, e), -v3.dot(w, e), v3.dot(f, e), 1]); },
  tip(tx, ty, tz, th) { const s = Math.sin(th); const c = Math.cos(th); return new Float32Array([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1]); },
  apply(m, p) { const x = p[0]; const y = p[1]; const z = p[2]; const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w]; },
};

// ---------------------------------------------------------------- the words
function splitWords(text) {
  const out = [];
  for (const x of text.trim().split(/\s+/).filter(Boolean)) {
    if (x.length > 9) { const parts = Math.ceil(x.length / 7); const sz = Math.ceil(x.length / parts); for (let k = 0; k < parts; k++) out.push(x.slice(k * sz, (k + 1) * sz) + (k < parts - 1 ? '-' : '')); } else out.push(x);
  }
  while (out.length > 8) {
    let best = 0; let bl = 1e9;
    for (let i = 0; i < out.length - 1; i++) { const l = out[i].length + out[i + 1].length; if (l < bl) { bl = l; best = i; } }
    out.splice(best, 2, `${out[best]} ${out[best + 1]}`);
  }
  return out.length ? out : ['\u2026'];
}

// ---------------------------------------------------------------- meshes
function roundedBox(sx, sy, sz, ox, oy, oz, r, K = 7) {
  const h = [sx / 2, sy / 2, sz / 2]; const c = [ox + h[0], oy + h[1], oz + h[2]]; const inner = h.map((v) => v - r);
  const axisSamples = (hh, inn) => { const a = []; for (let k = 0; k <= K; k++) a.push(-(inn + r * Math.tan((Math.PI / 4) * (1 - k / K)))); return a.concat(a.map((v) => -v).reverse()); };
  const samples = h.map((hh, i) => axisSamples(hh, inner[i]));
  const verts = []; const idx = []; const n1 = samples[0].length;
  for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) {
    const u = (ax + 1) % 3; const v = (ax + 2) % 3; const base = verts.length / 9;
    for (let iu = 0; iu < n1; iu++) for (let iv = 0; iv < n1; iv++) {
      const p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = samples[u][iu]; p[v] = samples[v][iv];
      const q = p.map((x, i) => clamp(x, -inner[i], inner[i])); const d = p.map((x, i) => x - q[i]); const l = Math.hypot(d[0], d[1], d[2]) || 1;
      const nn = d.map((x) => x / l); const pos = [c[0] + q[0] + nn[0] * r, c[1] + q[1] + nn[1] * r, c[2] + q[2] + nn[2] * r];
      const back = ax === 0 && sg === -1;
      verts.push(pos[0], pos[1], pos[2], nn[0], nn[1], nn[2], back ? (pos[2] - oz) / sz : 0, back ? (pos[1] - oy) / sy : 0, back ? 0 : 1);
    }
    for (let iu = 0; iu < n1 - 1; iu++) for (let iv = 0; iv < n1 - 1; iv++) { const a = base + iu * n1 + iv; idx.push(a, a + 1, a + n1, a + 1, a + n1 + 1, a + n1); }
  }
  return { verts: new Float32Array(verts), idx: new Uint32Array(idx) };
}
function lathe(profile, seg, axis) {
  const verts = []; const idx = []; const np = profile.length;
  for (let i = 0; i < np; i++) {
    const p0 = profile[Math.max(0, i - 1)]; const p1 = profile[Math.min(np - 1, i + 1)];
    const dr = p1[0] - p0[0]; const da = p1[1] - p0[1]; const l = Math.hypot(dr, da) || 1; const nr = da / l; const na = -dr / l;
    for (let s = 0; s <= seg; s++) {
      const ph = (s / seg) * TAU; const cs = Math.cos(ph); const sn = Math.sin(ph); const r = profile[i][0]; const a = profile[i][1];
      let pos; let nn;
      if (axis === 'x') { pos = [a, r * cs, r * sn]; nn = [na, nr * cs, nr * sn]; } else if (axis === '-x') { pos = [-a, r * cs, r * sn]; nn = [-na, nr * cs, nr * sn]; } else { pos = [r * cs, a, r * sn]; nn = [nr * cs, na, nr * sn]; }
      verts.push(pos[0], pos[1], pos[2], nn[0], nn[1], nn[2], s / seg, a, 2);
    }
  }
  for (let i = 0; i < np - 1; i++) for (let s = 0; s < seg; s++) { const a = i * (seg + 1) + s; idx.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1); }
  return { verts: new Float32Array(verts), idx: new Uint32Array(idx) };
}
function merge(list) {
  let vl = 0; let il = 0; for (const m of list) { vl += m.verts.length; il += m.idx.length; }
  const verts = new Float32Array(vl); const idx = new Uint32Array(il); let vo = 0; let io = 0; let base = 0;
  for (const m of list) { verts.set(m.verts, vo); for (let i = 0; i < m.idx.length; i++) idx[io + i] = m.idx[i] + base; vo += m.verts.length; io += m.idx.length; base += m.verts.length / 9; }
  return { verts, idx };
}
function shift(m, dx, dy, dz) { const v = m.verts.slice(); for (let i = 0; i < v.length; i += 9) { v[i] += dx; v[i + 1] += dy; v[i + 2] += dz; } return { verts: v, idx: m.idx }; }
const brassParts = () => {
  const rr = ROD_R; const e = 0.01;
  const rod = lathe([[0, 0], [rr - e, 0], [rr, e], [rr, 0.26], [rr + 0.012, 0.265], [rr + 0.012, 0.31], [rr, 0.315], [rr, ROD_LEN - 0.02], [rr - e, ROD_LEN], [0, ROD_LEN]], 40, '-x');
  const R = 0.2; const hgt = 0.15; const dome = [[0.001, ROD_LEN - 0.02], [rr + 0.03, ROD_LEN - 0.02]];
  dome.push([R + 0.03, ROD_LEN + 0.03], [R + 0.036, ROD_LEN + 0.045], [R + 0.036, ROD_LEN + 0.07], [R + 0.02, ROD_LEN + 0.082], [R, ROD_LEN + 0.082]);
  for (let k = 1; k <= 14; k++) { const a = (k / 14) * (Math.PI / 2); dome.push([R * Math.cos(a), ROD_LEN + 0.082 + hgt * Math.sin(a)]); }
  dome[dome.length - 1][0] = 0.001;
  const head = lathe(dome, 56, '-x');
  const sleeve = lathe([[0, 0], [0.095, 0], [0.105, 0.012], [0.105, 0.5], [0.095, 0.512], [0.075, 0.512], [0.075, 0.49], [0.062, 0.49], [0.062, 0.02], [0.075, 0.02], [0.075, 0.0]], 40, 'x');
  const post = lathe([[0, 0], [0.24, 0], [0.24, 0.026], [0.2, 0.04], [0.12, 0.06], [0.1, 0.1], [0.1, ROD_Y - 0.085], [0.0, ROD_Y - 0.085]], 44, 'y');
  return { rod: merge([rod, head]), post: merge([shift(post, POST_X, 0, 0), shift(sleeve, POST_X - 0.256, ROD_Y, 0)]) };
};

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { gap: 56, ...options };
  const q = (s) => root.querySelector(s);
  const cv = q('.mt-last-domino__gl'); const h2 = q('.mt-last-domino__sentence'); const answerEl = q('.mt-last-domino__answer');
  const btn = q('.mt-last-domino__go'); const labA = q('.mt-last-domino__a'); const labB = q('.mt-last-domino__b'); const say = q('.mt-last-domino__say');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const on = (e, f, t = root, opt = {}) => t.addEventListener(e, f, { signal: off.signal, ...opt });
  const timers = new Set(); const later = (f, ms) => { const id = setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); return id; };
  const colorCv = document.createElement('canvas'); colorCv.width = 1; colorCv.height = 1; const colorCtx = colorCv.getContext('2d', { willReadFrequently: true });
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });

  let dead = false; let seen = true; let raf = 0; let last = 0;
  let cssW = 0; let cssH = 0; let dpr = 1; let ppu = 0;
  let S = null; let t = 0; let dir = 0; let hold = 0; let landed = false;
  let kicks = []; let hov = 0; let hovGoal = 0; const ptr = { x: 0, y: 0, sx: 0, sy: 0 };
  let col = { ground: [0.1, 0.46, 0.43], slab: [0.6, 0.05, 0.03], bone: [0.86, 0.8, 0.66], rgb: {} };
  let sig = ''; let fontOk = false; let rebuildTimer = 0;
  let flat = null; let G = null; let queued = false;

  // ---------------------------------------------------------------- colours
  function parse(value, fallback) {
    colorCtx.clearRect(0, 0, 1, 1); colorCtx.fillStyle = '#000'; colorCtx.fillStyle = String(value || '').trim() || '#000'; colorCtx.fillRect(0, 0, 1, 1);
    const d = colorCtx.getImageData(0, 0, 1, 1).data; if (!d[3]) return fallback; return [d[0], d[1], d[2]];
  }
  const lin = (c) => c.map((x) => (x / 255) ** 2.2);
  const lum = (c) => { const l = c.map((x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function readColors() {
    root.style.removeProperty('--words'); const cs = getComputedStyle(root); const word = parse(cs.color, [23, 17, 13]);
    const ground = parse(cs.getPropertyValue('--ground'), [25, 181, 176]); const slab = parse(cs.getPropertyValue('--slab'), [196, 24, 15]);
    const raw = parse(cs.getPropertyValue('--bone'), [241, 233, 214]); const pale = [243, 236, 220]; const dark = [23, 17, 13];
    const best = (on) => (contrast(pale, on) >= contrast(dark, on) ? pale : dark);
    const letter = contrast(raw, slab) < 3 ? best(slab) : raw; const ink = contrast(slab, raw) >= 3 ? slab : best(raw);
    col = { ground: lin(ground), slab: lin(slab), bone: lin(letter), plate: lin(raw), ink: lin(ink), rgb: { ground, slab, bone: letter } };
    if (contrast(word, ground) < 5) root.style.setProperty('--words', `rgb(${best(ground).join(' ')})`);
  }

  // ---------------------------------------------------------------- the model of the row
  const meas = document.createElement('canvas').getContext('2d');
  const adv = (word) => { meas.font = `400 100px ${FONT}`; return meas.measureText(word).width / 100; };
  function layout() {
    const title = (h2.textContent || '').trim(); const answer = (answerEl.textContent || '').trim();
    const words = splitWords(title); const n = words.length; const gap = clamp(o.gap, 30, 60) / 100;
    const pad = 0.17; const wMax = 2.3; const wMin = 1.15;
    const adv0 = words.map((x) => Math.max(adv(x), 0.4));
    const fs = Math.min(n <= 2 ? 0.52 : 0.42, (wMax - pad * 2) / Math.max(...adv0));
    const slabs = words.map((word, i) => ({ word, w: clamp(adv0[i] * fs + pad * 2, wMin, wMax), fs, i, seed: i * 7.31 + 1.7 }));
    const sim = simulate(slabs.map((s) => s.w), gap);
    const pitch = sim.pitch; const lastP = (n - 1) * pitch;
    const psi = (psiFor(cssW / cssH) * Math.PI) / 180; const zs = [0];
    for (let i = 1; i < n; i++) { const hw2 = (slabs[i - 1].w + slabs[i].w) / 2; zs.push(zs[i - 1] + clamp(Math.max((1.02 * pitch) / Math.tan(psi), hw2 - pitch * Math.tan(psi) + 0.32), 0.3, hw2 - 0.4)); }
    const zc = zs[n - 1];
    // the landing place: a bone plate in the floor, long enough for the fallen slab and for the answer beside it
    let af = 0.46; let lines = [];
    const maxLine = 5.2;
    for (let tries = 0; tries < 6; tries++) {
      meas.font = `400 100px ${FONT}`; const ws = answer.split(/\s+/).filter(Boolean); lines = []; let cur = '';
      for (const w of ws) { const tryLine = cur ? `${cur} ${w}` : w; if (meas.measureText(tryLine).width / 100 * af > maxLine && cur) { lines.push(cur); cur = w; } else cur = tryLine; }
      if (cur) lines.push(cur);
      const widest = Math.max(0, ...lines.map((l) => (meas.measureText(l).width / 100) * af));
      if (lines.length <= 2 && widest <= maxLine) break; af *= 0.86;
    }
    const lineH = af * 1.5; const textH = lines.length * lineH;
    const lastW = slabs[n - 1].w; const widest = Math.max(0.5, ...lines.map((l) => (meas.measureText(l).width / 100) * af));
    const px0 = lastP - 0.1; const px1 = lastP + 1 + 0.2 + textH + 0.34;
    const hw = clamp(Math.max(lastW / 2 + 0.34, widest / 2 + 0.38), 0.8, 2.8);
    const plate = { x0: px0, x1: px1, z0: zc - hw, z1: zc + hw, af, lines, lineH, textTop: px1 - 0.2 };
    const zlo = Math.min(plate.z0, ...slabs.map((s, i) => zs[i] - s.w / 2)); const zhi = Math.max(plate.z1, ...slabs.map((s, i) => zs[i] + s.w / 2));
    const xs = slabs.map((s, i) => i * pitch);
    return { slabs, sim, n, gap, pitch, lastP, plate, zlo, zhi, zs, zc, xs, words, answer, tEnd: Math.max(TC + sim.end + 0.25, TC + sim.land + 1.7), tLand: TC + sim.land };
  }

  // ---------------------------------------------------------------- GL
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
  function prog(vs, fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const loc = {}; return { p, u: (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) }; }
  function mesh(m) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, m.verts, gl.STATIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 36, k * 12); }
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null); return { vao, vb, ib, n: m.idx.length };
  }
  function freeMesh(m) { if (!m) return; gl.deleteVertexArray(m.vao); gl.deleteBuffer(m.vb); gl.deleteBuffer(m.ib); }
  function texture(c, mip = true) {
    const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = G.aniso; if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    return tx;
  }
  function initGL() {
    G = { aniso: gl.getExtension('EXT_texture_filter_anisotropic') };
    G.slab = prog(VS, FS_SLAB); G.floor = prog(VS, FS_FLOOR); G.brass = prog(VS, FS_BRASS); G.depth = prog(VS_DEPTH, FS_DEPTH);
    const SH = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE)); G.SH = SH;
    G.shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, G.shTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SH, SH, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    G.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, G.shTex, 0);
    gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const b = brassParts(); G.rod = mesh(b.rod); G.post = mesh(b.post);
    const big = 90; G.floorMesh = mesh({ verts: new Float32Array([-big, 0, -big, 0, 1, 0, 0, 0, 1, big, 0, -big, 0, 1, 0, 0, 0, 1, big, 0, big, 0, 1, 0, 0, 0, 1, -big, 0, big, 0, 1, 0, 0, 0, 1]), idx: new Uint32Array([0, 2, 1, 0, 3, 2]) });
    G.slabMeshes = []; G.faceTex = []; G.ansTex = null; G.rw = 0; G.rh = 0;
    G.rTex = gl.createTexture(); G.rFbo = gl.createFramebuffer(); G.mCol = gl.createRenderbuffer(); G.mDepth = gl.createRenderbuffer(); G.mFbo = gl.createFramebuffer();
  }
  function sizeRefl() {
    const rw = Math.max(2, Math.round(cv.width * 0.85)); const rh = Math.max(2, Math.round(cv.height * 0.85)); if (rw === G.rw && rh === G.rh) return; G.rw = rw; G.rh = rh;
    gl.bindTexture(gl.TEXTURE_2D, G.rTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, rw, rh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const ms = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, G.mCol); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.RGBA8, rw, rh);
    gl.bindRenderbuffer(gl.RENDERBUFFER, G.mDepth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, ms, gl.DEPTH_COMPONENT24, rw, rh);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.mFbo); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, G.mCol); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, G.mDepth);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.rFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, G.rTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function freeBuilt() { if (!G) return; for (const m of G.slabMeshes) freeMesh(m); for (const x of G.faceTex) gl.deleteTexture(x); if (G.ansTex) gl.deleteTexture(G.ansTex); G.slabMeshes = []; G.faceTex = []; G.ansTex = null; }

  // face of a slab: red = bone inlay (letters, pips, rule), green = brass pin
  const faceCv = document.createElement('canvas'); const fctx = faceCv.getContext('2d', { willReadFrequently: false });
  const PIPS = [[], [[0, 0]], [[-1, 1], [1, -1]], [[-1, 1], [0, 0], [1, -1]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]];
  function drawFace(s, wpx, hpx) {
    faceCv.width = wpx; faceCv.height = hpx; const c = fctx; const u = hpx; // pixels per world unit
    c.fillStyle = '#000'; c.fillRect(0, 0, wpx, hpx);
    const X = (z) => (z + s.w / 2) * u; const Y = (y) => hpx - y * u;
    c.fillStyle = '#f00';
    c.fillRect(X(-s.w / 2 + 0.075), Y(0.71), (s.w - 0.15) * u, 0.016 * u);
    const pat = PIPS[(s.i % 6) + 1]; const sp = 0.082;
    for (const [px, py] of pat) { c.beginPath(); c.arc(X(px * sp), Y(0.85 + py * sp * 0.9), 0.024 * u, 0, TAU); c.fill(); }
    c.font = `400 ${s.fs * u}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    const capH = c.measureText('H').actualBoundingBoxAscent || s.fs * 0.7 * u;
    c.fillText(s.word, X(0), Y(0.355) + capH / 2);
    c.fillStyle = '#000'; c.beginPath(); c.arc(X(0), Y(0.71), 0.062 * u, 0, TAU); c.fill();
    c.fillStyle = '#0f0'; c.beginPath(); c.arc(X(0), Y(0.71), 0.04 * u, 0, TAU); c.fill();
  }
  const ansCv = document.createElement('canvas'); const actx = ansCv.getContext('2d');
  function drawAnswer(L) {
    const pl = L.plate; const pw = pl.z1 - pl.z0; const ph = pl.x1 - pl.x0; const u = clamp(ppu * 0.9, 220, 640);
    ansCv.width = Math.round(pw * u); ansCv.height = Math.round(ph * u); actx.fillStyle = '#000'; actx.fillRect(0, 0, ansCv.width, ansCv.height);
    actx.fillStyle = '#f00'; actx.font = `400 ${pl.af * u}px ${FONT}`; actx.textAlign = 'center'; actx.textBaseline = 'alphabetic';
    const capH = actx.measureText('H').actualBoundingBoxAscent || pl.af * 0.7 * u;
    pl.lines.forEach((ln, k) => { actx.fillText(ln, ansCv.width / 2, (pl.x1 - pl.textTop + (k + 0.5) * pl.lineH) * u + capH / 2); });
  }

  function build() {
    if (!G || !cssW) return;
    freeBuilt(); readColors();
    const L = layout(); S = L; ppu = clamp(Math.round(cv.height * 0.62), 320, 760);
    S.slabs.forEach((s) => {
      const m = roundedBox(T_THICK, 1, s.w, -T_THICK, 0, -s.w / 2, 0.034, 7); G.slabMeshes.push(mesh(m));
      drawFace(s, Math.round(s.w * ppu), ppu); G.faceTex.push(texture(faceCv));
    });
    drawAnswer(L); G.ansTex = texture(ansCv);
    fitCamera();
    if (landed) t = S.tEnd; else t = clamp(t, 0, S.tEnd);
    sync(); draw();
    if (queued) { queued = false; press(); }
  }
  const T_THICK = 0.26;

  // ---------------------------------------------------------------- camera
  let C = null;
  function camBasis(psi, el) {
    const ps = (psi * Math.PI) / 180; const e = (el * Math.PI) / 180;
    const vh = [Math.cos(ps), 0, -Math.sin(ps)]; const fwd = v3.norm([vh[0] * Math.cos(e), -Math.sin(e), vh[2] * Math.cos(e)]);
    const right = v3.norm(v3.cross(fwd, [0, 1, 0])); const up = v3.cross(right, fwd); return { vh, fwd, right, up };
  }
  function fitFor(psi, el, pts, fov, aspect, seed) {
    const b = camBasis(psi, el); const mx = 0.015; const my = 0.05; const bias = [0, -0.02];
    let target = seed; let dist = 24;
    for (let k = 0; k < 7; k++) {
      const eye = v3.sub(target, v3.mul(b.fwd, dist)); const vp = m4.mul(m4.persp(fov, aspect, 1, 120), m4.look(eye, target, [0, 1, 0]));
      let a = 9; let bb = -9; let c = 9; let d = -9; for (const p of pts) { const n = m4.apply(vp, p); a = Math.min(a, n[0]); bb = Math.max(bb, n[0]); c = Math.min(c, n[1]); d = Math.max(d, n[1]); }
      const sc = Math.max((bb - a) / (2 * (1 - mx)), (d - c) / (2 * (1 - my)));
      const tx = Math.tan(fov / 2) * aspect * dist; const ty = Math.tan(fov / 2) * dist;
      target = v3.add(target, v3.add(v3.mul(b.right, ((a + bb) / 2 - bias[0]) * tx), v3.mul(b.up, ((c + d) / 2 - bias[1]) * ty)));
      dist *= sc;
    }
    return { psi, el, dist, target };
  }
  function fitCamera() {
    const aspect = cssW / cssH; const psi = psiFor(aspect); const el = 25; const fov = (21 * Math.PI) / 180;
    const b = camBasis(psi, el);
    const L0 = v3.norm(v3.add(v3.add(v3.mul(b.right, -0.7), v3.mul(b.vh, 0.35)), [0, 0.46, 0]));
    const x0 = -1.75; const x1 = S.plate.x1 + 0.1; const z0 = S.zs[0];
    const zmid = (S.zlo + S.zhi) / 2;
    const stud = [[-1.62, 0, z0 + 1.35], [-1.62, 0, z0 + 0.3], [-1.62, 0.5, z0 - 0.3], [-1.62, 0, z0 - 0.3]]; const studFull = [[-1.75, 0, z0 + 1.35], [-1.75, 0, z0 + 0.3], [-1.75, 0.5, z0 - 0.3], [-1.75, 0, z0 - 0.3]];
    const row = []; const reach = [];
    S.slabs.forEach((s, i) => { const x = S.xs[i]; for (const zz of [S.zs[i] - s.w / 2, S.zs[i] + s.w / 2]) { row.push([x, 0, zz], [x, 1, zz], [x - 0.26, 1, zz]); reach.push([x + 1, 0.3, zz]); } });
    const plate = []; for (const x of [S.plate.x0, S.plate.x1]) for (const zz of [S.plate.z0, S.plate.z1]) plate.push([x, 0, zz]);
    const seed = [(x0 + x1) / 2, 0.4, zmid];
    // A: the sentence, close, with the landing place cropped by the frame. B: after the fall, higher and nearer the plate, so the answer reads.
    const A = fitFor(psi, el, [...stud, ...row], fov, aspect, seed);
    const B = fitFor(psi - 13, 37, [...studFull, ...row, ...reach, ...plate], fov, aspect, seed);
    C = { A, B, psi, el, fov, aspect, dist: A.dist, target: A.target };
    // the lamp stays where it is: top left, a little behind the row, so that shadows lie long towards the lower right
    const L2 = v3.norm(v3.add(v3.add(v3.mul(b.right, 0.8), v3.mul(b.vh, 0.5)), [0, 0.35, 0]));
    const F = v3.norm(v3.add(v3.add(v3.mul(b.vh, -0.8), v3.mul(b.right, -0.2)), [0, 0.5, 0]));
    C.L = L0; C.L2 = L2; C.F = F;
    const ctr = [(x0 + x1) / 2, 0.3, zmid]; const eyeL = v3.add(ctr, v3.mul(L0, 30)); const lv = m4.look(eyeL, ctr, [0, 1, 0]);
    let mnx = 99; let mxx = -99; let mny = 99; let mxy = -99; let mnz = 99; let mxz = -99;
    for (const x of [x0 - 0.6, x1 + 2.2]) for (const y of [0, 1.2]) for (const zz of [S.zlo - 1.0, S.zhi + 3.0]) { const p = m4.apply(lv, [x, y, zz]); mnx = Math.min(mnx, p[0]); mxx = Math.max(mxx, p[0]); mny = Math.min(mny, p[1]); mxy = Math.max(mxy, p[1]); mnz = Math.min(mnz, p[2]); mxz = Math.max(mxz, p[2]); }
    C.lvp = m4.mul(m4.ortho(mnx, mxx, mny, mxy, -mxz - 1, -mnz + 1), lv);
    C.pool = [(x0 + x1) / 2 - 1, zmid - 1];
  }
  function camera() {
    const f = calm.matches ? 0 : 1; const k = ease((t - TC) / Math.max(0.5, S.tLand + 0.7 - TC));
    const psi = lerp(C.A.psi, C.B.psi, k) + ptr.sx * 2.2 * f; const el = lerp(C.A.el, C.B.el, k) - ptr.sy * 1.2 * f; const dist = C.A.dist * (C.B.dist / C.A.dist) ** k;
    const b = camBasis(psi, el); let target = [0, 1, 2].map((j) => lerp(C.A.target[j], C.B.target[j], k));
    const age = performance.now(); let shake = 0; for (const kk of kicks) { const a = (age - kk.t0) / 1000; shake += kk.a * Math.exp(-a / 0.2) * Math.sin(a * 42); }
    target = v3.add(target, v3.add(v3.mul(b.up, shake * 0.018), v3.mul(b.right, shake * 0.006)));
    const eye = v3.sub(target, v3.mul(b.fwd, dist)); const view = m4.look(eye, target, [0, 1, 0]);
    return { vp: m4.mul(m4.persp(C.fov, C.aspect, 1, 140), view), eye, b };
  }
  function toCss(vp, p) { const n = m4.apply(vp, p); return [(n[0] * 0.5 + 0.5) * cssW, (1 - (n[1] * 0.5 + 0.5)) * cssH]; }

  // ---------------------------------------------------------------- the state of things at time t
  const ease = (x) => { const k = clamp(x, 0, 1); return k * k * (3 - 2 * k); };
  function angle(i) { const st = t - TC; if (st <= 0) return 0; const a = S.sim.theta[i]; const f = st * 120; const k = Math.floor(f); if (k >= a.length - 1) return a[a.length - 1]; return lerp(a[k], a[k + 1], f - k); }
  function rodTip() { const push = ease(t / TC); return -T_THICK - 0.42 + 0.42 * push + hov * 0.035 * (1 - push); }

  function draw() {
    if (!G || !S || !C || gl.isContextLost()) return;
    const cm = camera(); const th = S.xs.map((_, i) => angle(i));
        // shadows
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fbo); gl.viewport(0, 0, G.SH, G.SH); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3);
    gl.useProgram(G.depth.p); gl.uniformMatrix4fv(G.depth.u('uVP'), false, C.lvp);
    const casters = () => {
      S.slabs.forEach((s, i) => { gl.uniformMatrix4fv(G.depth.u('uM'), false, m4.tip(S.xs[i], 0, S.zs[i], th[i])); gl.bindVertexArray(G.slabMeshes[i].vao); gl.drawElements(gl.TRIANGLES, G.slabMeshes[i].n, gl.UNSIGNED_INT, 0); });
      gl.uniformMatrix4fv(G.depth.u('uM'), false, m4.tip(rodTip(), ROD_Y, S.zs[0], 0)); gl.bindVertexArray(G.rod.vao); gl.drawElements(gl.TRIANGLES, G.rod.n, gl.UNSIGNED_INT, 0);
      gl.uniformMatrix4fv(G.depth.u('uM'), false, m4.tip(0, 0, S.zs[0], 0)); gl.bindVertexArray(G.post.vao); gl.drawElements(gl.TRIANGLES, G.post.n, gl.UNSIGNED_INT, 0);
    };
    casters(); gl.disable(gl.POLYGON_OFFSET_FILL);
    // what the glazed floor mirrors: the same objects seen from below the floor, half size
    sizeRefl();
    const objects = (vp, eye, mirror) => {
      const common = (p) => {
        gl.useProgram(p.p); gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniformMatrix4fv(p.u('uLVP'), false, C.lvp);
        gl.uniform3fv(p.u('uEye'), eye); gl.uniform3fv(p.u('uL'), C.L); gl.uniform3fv(p.u('uL2'), C.L2); gl.uniform3fv(p.u('uFill'), C.F);
        gl.uniform3fv(p.u('uGround'), col.ground); gl.uniform3fv(p.u('uSlab'), col.slab); gl.uniform3fv(p.u('uBone'), col.bone); gl.uniform3fv(p.u('uPlateC'), col.plate); gl.uniform3fv(p.u('uInk'), col.ink); gl.uniform3fv(p.u('uBrass'), BRASS);
        gl.uniform2f(p.u('uRes'), cv.width, cv.height); gl.uniform1f(p.u('uSpec'), mirror ? 0.3 : 1); gl.uniform1i(p.u('uSh'), 1); gl.uniform2f(p.u('uShTexel'), 1 / G.SH, 1 / G.SH);
      };
      const sl = G.slab; common(sl); gl.uniform1i(sl.u('uFace'), 0);
      S.slabs.forEach((s, i) => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.faceTex[i]);
        gl.uniformMatrix4fv(sl.u('uM'), false, m4.tip(S.xs[i], 0, S.zs[i], th[i])); gl.uniform2f(sl.u('uFaceSize'), s.w, 1); gl.uniform1f(sl.u('uSeed'), s.seed);
        gl.bindVertexArray(G.slabMeshes[i].vao); gl.drawElements(gl.TRIANGLES, G.slabMeshes[i].n, gl.UNSIGNED_INT, 0);
      });
      const br = G.brass; common(br);
      gl.uniformMatrix4fv(br.u('uM'), false, m4.tip(rodTip(), ROD_Y, S.zs[0], 0)); gl.bindVertexArray(G.rod.vao); gl.drawElements(gl.TRIANGLES, G.rod.n, gl.UNSIGNED_INT, 0);
      gl.uniformMatrix4fv(br.u('uM'), false, m4.tip(0, 0, S.zs[0], 0)); gl.bindVertexArray(G.post.vao); gl.drawElements(gl.TRIANGLES, G.post.n, gl.UNSIGNED_INT, 0);
    };
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.shTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.mFbo); gl.viewport(0, 0, G.rw, G.rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    objects(m4.mul(cm.vp, flip), [cm.eye[0], -cm.eye[1], cm.eye[2]], true);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, G.mFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, G.rFbo); gl.blitFramebuffer(0, 0, G.rw, G.rh, 0, 0, G.rw, G.rh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, G.rTex); gl.generateMipmap(gl.TEXTURE_2D);
    // the picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.shTex);
    const I = m4.tip(0, 0, 0, 0);
    const fl = G.floor; gl.useProgram(fl.p); gl.uniformMatrix4fv(fl.u('uVP'), false, cm.vp); gl.uniformMatrix4fv(fl.u('uLVP'), false, C.lvp);
    gl.uniform3fv(fl.u('uEye'), cm.eye); gl.uniform3fv(fl.u('uL'), C.L); gl.uniform3fv(fl.u('uL2'), C.L2); gl.uniform3fv(fl.u('uFill'), C.F);
    gl.uniform3fv(fl.u('uGround'), col.ground); gl.uniform3fv(fl.u('uSlab'), col.slab); gl.uniform3fv(fl.u('uBone'), col.bone); gl.uniform3fv(fl.u('uPlateC'), col.plate); gl.uniform3fv(fl.u('uInk'), col.ink); gl.uniform3fv(fl.u('uBrass'), BRASS);
    gl.uniform2f(fl.u('uRes'), cv.width, cv.height); gl.uniform1f(fl.u('uSpec'), 1); gl.uniform1i(fl.u('uSh'), 1); gl.uniform2f(fl.u('uShTexel'), 1 / G.SH, 1 / G.SH);
    gl.uniformMatrix4fv(fl.u('uM'), false, I);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, G.ansTex); gl.uniform1i(fl.u('uAnswer'), 2); gl.uniform1i(fl.u('uRefl'), 3);
    const pl = S.plate; gl.uniform4f(fl.u('uPlate'), pl.x0, pl.z0, pl.x1, pl.z1);
    const ao = new Float32Array(48); S.xs.forEach((x, i) => { ao[i * 4] = x; ao[i * 4 + 1] = S.zs[i]; ao[i * 4 + 2] = S.slabs[i].w / 2; ao[i * 4 + 3] = th[i]; });
    gl.uniform4fv(fl.u('uAO'), ao); gl.uniform1i(fl.u('uN'), S.n);
    gl.uniform1f(fl.u('uRing'), t >= S.tLand ? (t - S.tLand) : 0); gl.uniform2f(fl.u('uImp'), S.lastP + 0.5, S.zc); gl.uniform3f(fl.u('uPost'), POST_X, S.zs[0], 0.3); gl.uniform2f(fl.u('uPool'), C.pool[0], C.pool[1]);
    gl.bindVertexArray(G.floorMesh.vao); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_INT, 0);
    objects(cm.vp, cm.eye, false);
    gl.bindVertexArray(null);
    place(cm.vp);
  }
  // the button sits over the brass stud and its words lie on the floor beside it
  let placed = '';
  function place(vp) {
    const d = toCss(vp, [-T_THICK - 0.42 - ROD_LEN - 0.08, ROD_Y, S.zs[0]]); const d2 = toCss(vp, [-T_THICK - 0.42 - ROD_LEN - 0.08, ROD_Y + 0.2, S.zs[0]]);
    const r = Math.max(14, Math.hypot(d2[0] - d[0], d2[1] - d[1]) * 1.15); const key = `${d[0].toFixed(0)},${d[1].toFixed(0)},${r.toFixed(0)}`; if (key === placed) return; placed = key;
    btn.style.setProperty('--bx', `${(d[0] - r - 6).toFixed(1)}px`); btn.style.setProperty('--br', `${(r * 2 + 12).toFixed(1)}px`); btn.style.setProperty('--cy', `${d[1].toFixed(1)}px`);
  }

  // ---------------------------------------------------------------- doing things
  function sync() {
    const fallen = t >= S.tLand - 1e-6; const resting = dir === 0 && t <= 0; const showA = dir < 0 || resting;
    labA.hidden = !showA; labB.hidden = showA;
    if (fallen !== landed) { landed = fallen; answerEl.setAttribute('aria-hidden', landed ? 'false' : 'true'); say.textContent = landed ? `${S.words.join(' ')} \u2013 ${S.answer}` : ''; }
    root.dataset.state = dir > 0 ? 'falling' : dir < 0 ? 'rising' : t > 0 ? 'down' : 'up';
  }
  function press() {
    if (!S) { queued = true; return; }
    if (calm.matches) { dir = 0; t = t > 0 ? 0 : S.tEnd; kicks = []; sync(); draw(); return; }
    if (dir > 0) dir = -1; else if (dir < 0) dir = 1; else dir = t > 0 ? -1 : 1;
    sync(); kick0(); run();
  }
  function kick0() { last = performance.now(); }
  function frame(ts) {
    raf = 0; if (dead) return; const dt = Math.min(0.25, Math.max(0, (ts - last) / 1000)); last = ts;
    if (dir !== 0) {
      if (hold > 0) hold -= dt;
      else {
        const prev = t; t += dir * dt * (dir < 0 ? REWIND : 1);
        if (dir > 0) for (const e of S.sim.events) { const at = TC + e.t; if (prev < at && t >= at) { kicks.push({ t0: ts, a: (e.floor ? 1.3 : 0.25 + e.a * 0.55) * (calm.matches ? 0 : 1) }); if (e.floor) hold = 0.05; } }
        if (t >= S.tEnd) { t = S.tEnd; dir = 0; } else if (t <= 0) { t = 0; dir = 0; }
        sync();
      }
    }
    hov += (hovGoal - hov) * Math.min(1, dt * 12); if (Math.abs(hovGoal - hov) < 0.002) hov = hovGoal;
    ptr.sx += (ptr.x - ptr.sx) * Math.min(1, dt * 4); ptr.sy += (ptr.y - ptr.sy) * Math.min(1, dt * 4);
    kicks = kicks.filter((k) => ts - k.t0 < 900);
    draw();
    if (dir !== 0 || kicks.length || hov !== hovGoal || Math.abs(ptr.x - ptr.sx) > 0.002 || Math.abs(ptr.y - ptr.sy) > 0.002) run();
  }
  function run() { if (!raf && !dead && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  // ---------------------------------------------------------------- listening
  function size() {
    const w = Math.max(1, root.offsetWidth); const h = Math.max(1, root.offsetHeight);
    const d = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h))); if (w === cssW && h === cssH && d === dpr) return false;
    cssW = w; cssH = h; dpr = d; cv.width = Math.round(w * d); cv.height = Math.round(h * d); return true;
  }
  function startGL() {
    try { initGL(); } catch (e) { G = null; fail(); return; }
    cv.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal: off.signal });
    on('webglcontextrestored', () => { if (dead) return; G = null; try { initGL(); build(); } catch (e) { G = null; fail(); } }, cv);
    const ready = () => { if (dead || fontOk) return; fontOk = true; build(); run(); };
    if (document.fonts && document.fonts.load) document.fonts.load(`400 64px ${FONT}`).then(ready, ready); else ready();
    if (size()) build();
  }
  function fail() { buildFlat(); }
  function buildFlat() {
    if (flat) return; flat = document.createElement('div'); flat.className = 'mt-last-domino__flat'; flat.setAttribute('aria-hidden', 'true');
    for (const w of splitWords(h2.textContent || '')) { const i = document.createElement('i'); i.textContent = w; flat.appendChild(i); }
    cv.hidden = true; root.insertBefore(flat, cv);
    on('click', () => { const down = root.dataset.state !== 'down'; root.dataset.state = down ? 'down' : 'up'; labA.hidden = down; labB.hidden = !down; }, btn);
  }

  readColors();
  root.dataset.live = ''; root.dataset.state = 'up'; answerEl.setAttribute('aria-hidden', 'true');
  if (!gl) buildFlat();
  else {
    on('click', press, btn);
    on('pointerenter', () => { hovGoal = 1; run(); }, btn); on('pointerleave', () => { hovGoal = 0; run(); }, btn);
    on('pointermove', (e) => { if (e.pointerType === 'touch') return; const r = root.getBoundingClientRect(); ptr.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); ptr.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1); run(); });
    on('pointerleave', () => { ptr.x = 0; ptr.y = 0; run(); });
    const ro = new ResizeObserver(() => { if (!size()) return; if (rebuildTimer) clearTimeout(rebuildTimer); rebuildTimer = later(() => { rebuildTimer = 0; build(); }, 120); if (C) { fitCamera(); draw(); } });
    ro.observe(root);
    const io = new IntersectionObserver((en) => { seen = en[en.length - 1].isIntersecting; if (seen) { draw(); run(); } }); io.observe(root);
    startGL();
    var stop = () => { ro.disconnect(); io.disconnect(); };
  }

  return {
    update(next) {
      o = { ...o, ...next };
      if (!gl || !G) return;
      const s = `${(h2.textContent || '').trim()}|${(answerEl.textContent || '').trim()}|${o.gap}`;
      if (s !== sig) { sig = s; build(); } else { readColors(); draw(); }
      if (S) sync();
    },
    destroy() {
      dead = true; off.abort(); if (raf) cancelAnimationFrame(raf); for (const id of timers) clearTimeout(id); timers.clear();
      if (stop) stop(); if (gl && G) { freeBuilt(); freeMesh(G.rod); freeMesh(G.post); freeMesh(G.floorMesh); gl.deleteTexture(G.shTex); gl.deleteFramebuffer(G.fbo); gl.deleteTexture(G.rTex); gl.deleteRenderbuffer(G.mCol); gl.deleteRenderbuffer(G.mDepth); gl.deleteFramebuffer(G.mFbo); gl.deleteFramebuffer(G.rFbo); G = null; }
      if (gl) { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); const fresh = cv.cloneNode(false); fresh.hidden = false; fresh.removeAttribute('width'); fresh.removeAttribute('height'); cv.replaceWith(fresh); }
      if (flat) flat.remove(); cv.hidden = false; delete root.dataset.live; delete root.dataset.state; answerEl.removeAttribute('aria-hidden'); say.textContent = ''; labA.hidden = false; labB.hidden = true;
      for (const k of ['--bx', '--br', '--cy']) btn.style.removeProperty(k);
    },
    replay() { if (!S) return; t = 0; dir = 1; landed = false; sync(); run(); },
  };
}
