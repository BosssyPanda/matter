// Steamed window. The steam is made of single droplets (a jittered grid, each one a little lens that shows the garden upside down).
// A "wetness picture" remembers when every spot of the glass was last wiped: droplets grow back from nothing, so the mist returns unevenly.
// Bigger drops are real particles: they gather at the lower edge of a wiped track, run when heavy, swallow the small ones and leave a clear trail.
const TM = 55;                       // seconds until a wiped spot is fully misted again
const DMAX = 300;

const VIEWS = {
  'Evening garden': { sky0: '#0c2a27', sky1: '#4a7a66', tree: '#123b2a', hedge: '#0b2a1b', fence: '#2b4a3f', wall: '#1d3135', win: '#ff8a2a', rim: '#ff9a3c' },
  'Blue hour': { sky0: '#0a1a38', sky1: '#5479a0', tree: '#10303a', hedge: '#0c2630', fence: '#2a4150', wall: '#1b2b3d', win: '#ffb040', rim: '#ffc060' },
  'Grey morning': { sky0: '#4d605a', sky1: '#8fa198', tree: '#355244', hedge: '#243e30', fence: '#4f6459', wall: '#7d8a84', win: '#ffe2a0', rim: '#e8d8a0' },
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mulberry = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => [...String(s)].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : 0; return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
/** The size in the layout, also while the block around it flies in or turns. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };

/** Where the frame stands, in px of the window; everything scales with the smaller of width and height. */
function geometry(w, h) {
  const k = clamp(Math.min(w / 1440, h / 900), 0.3, 1.6);
  const L1 = 46 * k, M0 = Math.round(w * 0.335 - 15 * k), M1 = M0 + 30 * k, T = 30 * k, gB = h - 118 * k;
  return { k, L1, M0, M1, T, gB };
}

const HASH = `
float hash11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float hash21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 hash42(vec2 p){ vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
vec2 hash22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+17.1; a*=.5; } return s; }
float box(vec2 p, vec2 h){ vec2 d=abs(p)-h; return length(max(d,0.))+min(max(d.x,d.y),0.); }
`;
const VS_FULL = `#version 300 es
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); gl_Position=vec4(p*2.-1.,0.,1.); }`;

// ---- The garden behind the glass: drawn once, then only looked through ----
const FS_SCENE = `#version 300 es
precision highp float;
uniform vec2 uRes,uWc; uniform float uAsp,uWs;
uniform vec3 uSky0,uSky1,uTree,uHedge,uFence,uWall,uWin,uRim;
out vec4 o;
${HASH}
vec2 vor(vec2 g){ vec2 i=floor(g),f=fract(g); float b=9.,id=0.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=vec2(float(x),float(y)); vec2 r=hash22(i+c); vec2 d=c+r-f; float m=dot(d,d); if(m<b){ b=m; id=hash21(i+c+7.3); } } return vec2(sqrt(b),id); }
void main(){
  vec2 q=vec2(gl_FragCoord.x/uRes.x*uAsp, 1.-gl_FragCoord.y/uRes.y);
  float A=uAsp;
  vec2 wc=uWc;
  vec2 dw=(q-wc)*vec2(1.,1.15);
  float glow=exp(-length(dw)*3.2);
  // sky with a few long clouds
  float sy=clamp(q.y/.6,0.,1.);
  vec3 col=mix(uSky0,uSky1,pow(sy,1.5));
  float cl=fbm(q*vec2(1.3,4.5)+vec2(3.,1.));
  col*=1.+.22*smoothstep(.5,.85,cl)*(1.-sy*.6)-.06;
  // far trees
  float th=.36+.10*fbm(vec2(q.x*1.9,2.3))+.035*sin(q.x*5.2+1.3);
  vec2 lv=vor(q*34.);
  float edge=(fbm(q*19.)-.5)*.055+(lv.x-.45)*.035+(fbm(q*70.)-.5)*.02;
  float tm=smoothstep(th-.004+edge,th+.004+edge,q.y);
  vec3 tc=uTree*.8*(.7+.6*fbm(q*vec2(12.,9.)+5.))*(.78+.5*(1.-smoothstep(th,th+.22,q.y)));
  tc=mix(tc,uSky1*.5,.22*(1.-smoothstep(th,th+.10,q.y)));
  col=mix(col,tc,tm);
  // the neighbour's house, left, with the one lit window
  float wx=.335*A+(fbm(vec2(q.y*3.,9.))-.5)*.006;
  float roof=.215;
  float wm=step(q.x,wx)*step(.18,q.y);
  vec3 w3=uWall*(.85+.3*fbm(q*vec2(6.,30.)));
  w3*=mix(.72,1.,smoothstep(0.,.14,fract(q.y/.0135)));
  w3+=uWin*.2*exp(-dot(dw,dw)*34.)*(.7+.3*fbm(q*40.));
  w3=mix(w3,uWall*.28,step(q.y,roof)*step(.18,q.y));
  vec2 wp=(q-wc)/uWs; vec2 hs=vec2(.068,.095);
  float wb=box(wp,hs+.008), wg=box(wp,hs);
  vec3 lit=mix(uWin*1.25,uWin*.78,clamp(wp.y/hs.y*.5+.5,0.,1.));
  float ce=-hs.x*.08+.012*sin(wp.y*60.);
  float cur=1.-smoothstep(ce-.003,ce+.003,wp.x);
  vec3 curtain=lit*.42*(.8+.3*sin(wp.x*170.));
  vec3 win=mix(lit,curtain,cur);
  win+=uWin*1.3*exp(-dot(wp-vec2(.035,-.03),wp-vec2(.035,-.03))*900.);
  float bar=max(step(abs(wp.x-.012),.0035),step(abs(wp.y+.025),.0035));
  win=mix(win,vec3(.05,.06,.06),bar);
  w3=mix(w3,vec3(.07,.09,.09),smoothstep(.002,-.002,wb));
  w3=mix(w3,win,smoothstep(.002,-.002,wg));
  col=mix(col,w3,wm);
  col+=uWin*.10*glow*(1.-wm);
  // hedge, leaf by leaf, warmed on the side that faces the window
  float yh=.585+.05*fbm(vec2(q.x*2.6,4.1))+.02*sin(q.x*9.);
  vec2 lh=vor(q*vec2(80.,105.));
  float eh=(fbm(q*23.)-.5)*.05+(lh.x-.42)*.02+(fbm(q*90.)-.5)*.012;
  float hm=smoothstep(yh-.004+eh,yh+.004+eh,q.y);
  vec2 lh2=vor(q*vec2(190.,230.)+3.);
  vec3 hc=uHedge*(.62+.6*lh.y)*(.7+.55*fbm(q*vec2(7.,5.)))*(.8+.3*lh2.y);
  hc*=1.1-.75*smoothstep(.25,.6,lh.x);
  float wl=exp(-length((q-wc)*vec2(1.,1.2))*2.8);
  hc+=uRim*wl*(.15+.9*lh2.y)*(1.-smoothstep(.15,.55,lh.x))*.32;
  hc+=uSky1*.16*(1.-smoothstep(yh,yh+.07,q.y))*lh.y;
  col=mix(col,hc,hm);
  // picket fence in front of it, one plank short
  float pw=.036; float fx=q.x/pw; float pid=floor(fx); float fu=fract(fx);
  float ph=hash11(pid*1.7);
  float topY=.655+.02*ph-.013*(1.-abs(fu-.5)*2.)+step(abs(mod(pid,13.)-5.),.5)*.06;
  float inP=step(.06,fu)*step(fu,.94);
  float fm=inP*step(topY,q.y);
  vec3 fc=uFence*.62*(.6+.45*vnoise(vec2(q.x*310.+pid*13.,q.y*9.)))*(.8+.3*ph);
  fc+=uRim*.1*exp(-length(q-wc)*3.)*(.5+ph);
  fc*=1.+.4*smoothstep(.018,0.,q.y-topY);
  col*=mix(1.,.55,step(topY,q.y)*(1.-inP));
  col=mix(col,fc,fm);
  // big leaves of a plant in the bottom left, cropped by the frame
  for(int i=0;i<4;i++){
    float fi=float(i);
    vec2 c=vec2(.16+.13*fi*(1.+.2*fi),.86+.04*fi)*vec2(1.,1.);
    c=i==0?vec2(.16,.86):(i==1?vec2(.30,.95):(i==2?vec2(.02,.78):vec2(.43,1.0)));
    float ang=i==0?-.5:(i==1?-1.05:(i==2?.35:-1.35));
    float la=i==0?.30:(i==1?.34:(i==2?.22:.30));
    float lb=i==0?.085:(i==1?.09:(i==2?.07:.08));
    vec2 d=q-c; float cs=cos(ang),sn=sin(ang);
    vec2 u=vec2(d.x*cs+d.y*sn,-d.x*sn+d.y*cs);
    float wd=lb*pow(max(1.-(u.x/la)*(u.x/la),0.),.8);
    float m=smoothstep(.006,-.006,abs(u.y)-wd)*step(abs(u.x),la);
    vec3 lc=uHedge*.36*(.85+.4*vnoise(q*60.+fi*9.));
    float vein=smoothstep(.09,.0,abs(fract(u.x*26.-abs(u.y)*20.)-.5)-.4);
    lc*=1.+.09*vein;
    lc=mix(lc,uHedge*.85,smoothstep(.003,0.,abs(u.y)-.0022));
    lc+=uRim*.22*smoothstep(.6,1.,abs(u.y)/max(wd,.001))*wl;
    col=mix(col,lc,m);
  }
  o=vec4(col*1.05,1.);
}`;

// ---- Stamps into the wetness picture: a segment of finger, cloth or running drop ----
const VS_STAMP = `#version 300 es
precision highp float;
layout(location=0) in vec4 aSeg;
layout(location=1) in vec4 aPar;     // radius, seed, value r, value g
uniform vec2 uRes;
out vec2 vP; flat out vec4 vSeg; flat out vec4 vPar;
void main(){
  vec2 c=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1));
  vec2 mn=min(aSeg.xy,aSeg.zw)-aPar.x-3., mx=max(aSeg.xy,aSeg.zw)+aPar.x+3.;
  vec2 p=mix(mn,mx,c);
  vP=p; vSeg=aSeg; vPar=aPar;
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);
}`;
const FS_STAMP = `#version 300 es
precision highp float;
in vec2 vP; flat in vec4 vSeg; flat in vec4 vPar;
out vec4 o;
${HASH}
void main(){
  vec2 a=vSeg.xy,b=vSeg.zw; vec2 ab=b-a; float l=dot(ab,ab);
  float t=l>.0001?clamp(dot(vP-a,ab)/l,0.,1.):0.;
  float d=length(vP-a-ab*t);
  d+=(vnoise(vP*.33+vPar.y*17.)-.5)*1.6*min(1.,vPar.x/4.)+(vnoise(vP*.045+vPar.y*9.)-.5)*.42*vPar.x*step(8.,vPar.x);
  if(d>vPar.x) discard;
  o=vec4(vPar.z,vPar.w,0.,1.);
}`;
const FS_TITLE = `#version 300 es
precision highp float;
uniform sampler2D uMask; uniform vec2 uSize; uniform vec2 uVal;
out vec4 o;
void main(){ float m=texture(uMask,vec2(gl_FragCoord.x/uSize.x,1.-gl_FragCoord.y/uSize.y)).a; if(m<.5) discard; o=vec4(uVal,0.,1.); }`;
const FS_REBASE = `#version 300 es
precision highp float;
uniform sampler2D uW; uniform float uBy;
out vec4 o;
void main(){ vec4 v=texelFetch(uW,ivec2(gl_FragCoord.xy),0); o=vec4(max(v.r-uBy,-100.),v.g,0.,1.); }`;

// ---- Big drops: one lens each, stored as "where in the drop" so the glass can refract ----
const VS_DROP = `#version 300 es
precision highp float;
layout(location=0) in vec4 aA;      // x, y, rx, ry
uniform vec2 uRes;
out vec2 vL; out float vR;
void main(){
  vec2 c=vec2(float(gl_VertexID&1),float((gl_VertexID>>1)&1))*2.-1.;
  vec2 L=c*1.15; vL=L; vR=aA.z;
  vec2 p=aA.xy+L*aA.zw;
  gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);
}`;
const FS_DROP = `#version 300 es
precision highp float;
in vec2 vL; in float vR; uniform float uS; out vec4 o;
void main(){
  float d=length(vL); float c=clamp((1.-d)*vR*uS+.5,0.,1.); if(c<=0.) discard;
  o=vec4(vec3(vL*.5+.5,clamp(vR/16.,0.,1.))*c,c);
}`;

// ---- The glass, the steam on it, the drops and the painted frame ----
const FS_MAIN = `#version 300 es
precision highp float;
uniform sampler2D uScene,uW,uDrops;
uniform vec2 uRes; uniform float uS,uK,uNow,uTm,uSteam,uDrop;
uniform vec3 uPaint,uWinC; uniform vec2 uWinP; uniform float uWinS;
uniform vec4 uFr; uniform float uGB;
out vec4 o;
${HASH}
float sdGlass(vec2 P){
  float cy=(uFr.w+uGB)*.5, hy=(uGB-uFr.w)*.5;
  float e=uRes.x+80.;
  return min(box(P-vec2((uFr.x+uFr.y)*.5,cy),vec2((uFr.y-uFr.x)*.5,hy)), box(P-vec2((uFr.z+e)*.5,cy),vec2((e-uFr.z)*.5,hy)));
}
const vec3 LD=vec3(-.55,-.6,.58);
vec2 uvOf(vec2 P){ return vec2(P.x,uRes.y-P.y)/uRes; }

// chipped paint: coverage of the chips, which coat lies under (x) and a tangent
float chips(vec2 P, out float lay){
  float cs=64.*uK; vec2 ig=floor(P/cs); float cov=0.; lay=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 cid=ig+vec2(float(i),float(j));
    vec3 h=vec3(hash21(cid+3.1),hash21(cid+11.7),hash21(cid+29.3));
    vec2 ctr=(cid+.15+.7*h.yz)*cs;
    float dc=sdGlass(ctr);
    float prob=.5*(1.-smoothstep(1.*uK,24.*uK,dc))+.03;
    if(dc<-1.||h.x>prob) continue;
    vec2 e=vec2(.8,0.);
    vec2 g=vec2(sdGlass(ctr+e.xy)-sdGlass(ctr-e.xy),sdGlass(ctr+e.yx)-sdGlass(ctr-e.yx));
    vec2 tg=normalize(vec2(-g.y,g.x)+1e-5);
    vec2 dv=P-ctr;
    float ra=cs*(.05+.2*h.y*h.y)*(h.z>.92?2.3:1.);
    float rb=ra*(.3+.45*h.z);
    float a=dot(dv,tg), b=dot(dv,vec2(-tg.y,tg.x));
    float r=length(vec2(a/ra,b/rb))+(vnoise(P*.5/uK)-.5)*.7;
    float c=smoothstep(1.,.78,r);
    if(c>cov){ cov=c; lay=h.z; }
  }
  // one old scar where the mullion meets the sill
  vec2 sc=vec2(uFr.y+15.*uK, uGB-150.*uK); vec2 dv=P-sc;
  vec2 rot=vec2(dv.x*.985+dv.y*.17,-dv.x*.17+dv.y*.985);
  float r=length(vec2(rot.x/(9.*uK),rot.y/(46.*uK)))+(vnoise(P*.35/uK)-.5)*.9;
  float c=smoothstep(1.,.8,r); if(c>cov){ cov=c; lay=.2; }
  return cov;
}

vec3 frameCol(vec2 P, float d){
  float k=uK;
  vec2 e=vec2(.75,0.);
  vec2 gr=vec2(sdGlass(P+e.xy)-sdGlass(P-e.xy),sdGlass(P+e.yx)-sdGlass(P-e.yx));
  vec2 ou=normalize(gr+1e-5);
  float bw=9.*k;
  float t=clamp(d/bw,0.,1.);
  float s=1.-smoothstep(0.,1.,t);
  vec3 n=normalize(vec3(-ou*.85*s,.6+.4*(1.-s)));
  float y0=uGB+48.*k, y1=y0+52.*k;
  float lam; vec3 tone=vec3(1.);
  float sillAO=0.;
  if(P.y>y0){
    float u=clamp((P.y-y0)/(52.*k),0.,1.);
    if(P.y<y1){ n=vec3(0.,-.25*(1.-u),1.); tone=vec3(1.03,1.,.95)*(.94+.14*u); }
    else { n=vec3(0.,.35,.94); tone=vec3(.9,.91,.94); }
    sillAO=.34*exp(-(P.y-y0)/(5.*k))*step(P.y,y1);
    n=normalize(n);
  }
  lam=max(dot(n,normalize(LD)),0.);
  float fall=1.-.3*smoothstep(0.,1.3,length((P/uRes-vec2(.02,0.))*vec2(1.5,1.)));
  vec3 lit=vec3(.40,.43,.48)+vec3(1.08,.98,.84)*lam*1.12*fall;
  bool vert=abs(ou.x)>.7;
  float ps=vert?vnoise(vec2(P.x*.9,P.y*.02)):vnoise(vec2(P.x*.02,P.y*.9));
  vec3 base=uPaint*(1.+.028*(ps-.5)*2.+.02*(hash21(floor(P*uS))-.5))*tone;
  vec3 col=base*lit;
  if(P.y>y1) col=base*vec3(.7,.66,.62)*(1.-.4*clamp((P.y-y1)/(20.*k),0.,1.));
  // chips: old green coat or bare wood underneath, a dark wall on the side away from the lamp
  float lay; float c0=chips(P,lay); float lay1; float c1=chips(P+vec2(1.3,1.3),lay1);
  vec2 tg=vec2(-ou.y,ou.x);
  vec3 wood=mix(vec3(.30,.24,.18),vec3(.55,.46,.36),vnoise(vec2(dot(P,tg)*.05,dot(P,vec2(-tg.y,tg.x))*.6)));
  vec3 oldp=vec3(.58,.67,.58)*(.85+.3*vnoise(P*.2));
  vec3 under=mix(oldp,wood,step(.55,lay))*lit*.82;
  col=mix(col,under,c0);
  col*=1.-.55*clamp(c1-c0,0.,1.)*(1.-c0);
  col+=.2*clamp(c0-c1,0.,1.)*lit;
  // dirt at the glass, water stain below the glass, shadow under the rail
  col*=.86+.14*smoothstep(0.,3.*k,d);
  float st=(1.-smoothstep(0.,22.*k,P.y-uGB))*step(uGB,P.y)*step(P.y,y0)*(.3+.7*fbm(P*.03));
  col=mix(col,col*vec3(.78,.76,.66),st*.75);
  col*=1.-sillAO;
  col+=vec3(1.,.97,.9)*.16*smoothstep(1.6*k,0.,abs(P.y-(y1-1.*k)))*step(y0,P.y);
  return col;
}

void dropsLayer(vec2 P,float cell,float seed,float keepP,float rA,float rB,float a,float gh,inout float bc,inout vec2 bl,inout float br,inout vec2 bctr){
  vec2 ig=floor(P/cell); float aa=1./uS;
  float rm=min((rA+rB)*uDrop*(1.+.5*gh)*1.02,5.); float rm2=rm*rm;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 cid=ig+vec2(float(i),float(j))+seed;
    vec4 h=hash42(cid);
    vec2 ctr=(cid-seed+.15+.7*h.xy)*cell;
    vec2 dv=P-ctr;
    if(dot(dv,dv)>rm2) continue;
    float keep=step(gh*.8,fract(h.w*13.7+h.x))*step(h.w,keepP);
    float r0=(rA+rB*h.z*h.z)*uDrop*(1.+.5*gh);
    float gr=smoothstep(.03+.45*h.y,.43+.45*h.y,a);
    float r=min(r0*pow(gr,.55),5.);
    float c=clamp((r-length(dv))/aa+.5,0.,1.)*keep;
    if(c>bc){ bc=c; bl=dv/max(r,.001); br=r; bctr=ctr; }
  }
}
float hzAt(vec2 uvx){
  vec4 v=texture(uW,uvx); float age=uNow-v.r;
  return smoothstep(.02,.72,age/uTm)*mix(1.,.12,v.g*exp(-max(age-uTm,0.)/400.));
}
vec3 glassCol(vec2 P, vec2 uv){
  vec4 wv=texture(uW,uv);
  float age=uNow-wv.r;
  float a=age/uTm;
  float gh=wv.g*exp(-max(age-uTm,0.)/400.);
  float patchy=vnoise(P*.018)*.65+vnoise(P*.05)*.35-.5;
  float hz=smoothstep(.02,.72,a+patchy*.3);
  hz*=mix(1.,.12,gh);
  float H=hz*uSteam*(.9+.2*vnoise(P*.007+4.));
  vec3 sharp=texture(uScene,uv).rgb;
  vec3 soft=textureLod(uScene,uv,4.2).rgb;
  float lamp=1.-smoothstep(0.,1.25,length((P/uRes-vec2(.05,0.))*vec2(1.6,1.)));
  vec3 steam=mix(vec3(.70,.76,.75),vec3(.96,.95,.90),lamp);
  vec3 fogL=soft*.3*vec3(1.05,1.,.98)+steam*.8;
  vec2 hd=(P-uWinP)/(vec2(210.,250.)*uK*max(uWinS,.4));
  fogL+=uWinC*exp(-dot(hd,hd)*1.7)*.26;
  vec3 col=mix(sharp,fogL,H);
  // the steam itself: a field of droplets, each a tiny lens
  float bc=0., br=1.; vec2 bl=vec2(0.), bctr=P;
  dropsLayer(P,3.4,0.,.82,.5,.9,a,gh,bc,bl,br,bctr);
  dropsLayer(P,8.6,31.,.58,1.3,2.0,a,gh,bc,bl,br,bctr);
  if(bc>0.){
    vec2 sp=bctr-(P-bctr)*1.1;
    vec3 lensBG=textureLod(uScene,uvOf(sp),2.2-.6*smoothstep(1.,4.,br)).rgb;
    float dl=length(bl);
    vec3 n3=normalize(vec3(bl*.92,sqrt(max(1.-dl*dl*.85,.05))));
    vec3 hv=normalize(normalize(LD)+vec3(0.,0.,1.));
    float sp1=pow(max(dot(n3,hv),0.),38.);
    float rim=smoothstep(.55,1.,dl);
    vec3 lensC=lensBG*.85+steam*(.3+.45*rim)+vec3(1.,.97,.9)*sp1*1.3;
    col=mix(col,mix(col,lensC,.55),bc);
  }
  // the ridge of water a finger pushes up: bright along the lower edge of a clear track, a thin dark line along the upper edge
  float cl0=1.-hz;
  if(cl0>.01){
    float clD=1.-hzAt(uvOf(P+vec2(0.,3.2)));
    float clU=1.-hzAt(uvOf(P+vec2(0.,-3.2)));
    float clD2=1.-hzAt(uvOf(P+vec2(0.,10.*uK)));
    float clU2=1.-hzAt(uvOf(P+vec2(0.,-10.*uK)));
    // clear glass still throws back a little of the kitchen light, so a track is glass and not a hole
    col+=steam*(.012+.028*lamp)*cl0;
    // water banks up along the lower edge of every track: a wide soft sheen and a narrow bright ridge; the upper edge is thin and dark
    col+=steam*.2*clamp(cl0-clD2,0.,1.)*cl0;
    col*=1.-.2*clamp(cl0-clU2,0.,1.)*cl0;
    col+=steam*.7*clamp(cl0-clD,0.,1.)*cl0;
    col*=1.-.4*clamp(cl0-clU,0.,1.)*cl0;
  }
  // big drops
  vec2 sh=P-vec2(1.4,2.1);
  float sa=texture(uDrops,uvOf(sh)).a;
  vec4 db=texture(uDrops,uv);
  col*=1.-.3*sa*(1.-db.a)*(.3+.7*H);
  if(db.a>.004){
    vec3 dd=db.rgb/db.a; vec2 l=(dd.xy-.5)*2.; float rp=dd.z*16.; vec2 dv=l*rp;
    vec3 lensBG=textureLod(uScene,uvOf(P-dv*1.75),.5).rgb;
    float dl=length(l);
    float thick=sqrt(max(1.-dl*dl,0.));
    vec2 dirn=l/max(dl,.001);
    vec3 dc=lensBG*(1.05+.3*thick)+steam*.10;
    dc*=1.-.5*smoothstep(.5,1.,dl)*max(dot(dirn,normalize(vec2(.6,.8))),0.);
    dc+=steam*smoothstep(.6,1.,dl)*max(-dot(dirn,normalize(vec2(.62,.78))),0.)*.75;
    vec3 n3=normalize(vec3(l*.95,sqrt(max(1.-dl*dl*.9,.05))));
    vec3 hv=normalize(normalize(LD)+vec3(0.,0.,1.));
    dc+=vec3(1.,.97,.9)*pow(max(dot(n3,hv),0.),60.)*1.8;
    dc+=vec3(1.,.85,.62)*exp(-dot(l-vec2(.35,.4),l-vec2(.35,.4))*9.)*.22*thick;
    col=mix(col,dc,db.a);
  }
  return col;
}

void main(){
  vec2 P=vec2(gl_FragCoord.x,uRes.y*uS-gl_FragCoord.y)/uS;
  vec2 uv=gl_FragCoord.xy/(uRes*uS);
  float d=sdGlass(P);
  vec3 col;
  if(d<1.){
    col=glassCol(P,uv);
    col*=1.-.4*exp(-max(-d,0.)/(7.*uK));
  } else col=vec3(0.);
  if(d>-1.){
    float cover=clamp(d*uS+.5,0.,1.);
    col=mix(col,frameCol(P,max(d,0.)),cover);
  }
  o=vec4(col,1.);
}`;

export function mount(root, options = {}) {
  let o = { steam: 88, drops: 100, view: 'Evening garden', ...options };
  const off = new AbortController();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'mt-steamed-window__glass';
  canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);
  const finger = document.createElement('div');
  finger.className = 'mt-steamed-window__finger'; finger.hidden = true;
  root.append(finger);
  const wipeBtn = root.querySelector('.mt-steamed-window__wipe');
  let dead = false, raf = 0, timer = 0;
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  const floatOk = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const undo = () => { dead = true; off.abort(); cancelAnimationFrame(raf); clearTimeout(timer); canvas.remove(); finger.remove(); root.classList.remove('mt-steamed-window--still'); for (const v of ['--wipe-x', '--wipe-y', '--wipe-b']) root.style.removeProperty(v); };
  if (!floatOk) { root.classList.add('mt-steamed-window--still'); return { update() {}, destroy: undo, replay() {} }; }

  // ---- WebGL plumbing ----
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); p.u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); p.u[a.name] = gl.getUniformLocation(p, a.name); } return p; };
  const set = (p, v) => { for (const k in v) { const l = p.u[k]; if (l == null) continue; const x = v[k]; if (typeof x === 'number') gl.uniform1f(l, x); else if (x.length === 2) gl.uniform2fv(l, x); else if (x.length === 3) gl.uniform3fv(l, x); else gl.uniform4fv(l, x); } };
  const texture = (tw, th, internal, format, type, filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, internal, tw, th, 0, format, type, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const target = (t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };

  let P;
  try {
    P = { scene: prog(VS_FULL, FS_SCENE), stamp: prog(VS_STAMP, FS_STAMP), title: prog(VS_FULL, FS_TITLE), rebase: prog(VS_FULL, FS_REBASE), drop: prog(VS_DROP, FS_DROP), main: prog(VS_FULL, FS_MAIN) };
  } catch (e) {
    root.setAttribute('data-gl-error', String(e.message || e).slice(0, 300));
    root.classList.add('mt-steamed-window--still'); return { update() {}, destroy: undo, replay() {} };
  }
  const stampBuf = gl.createBuffer(), dropBuf = gl.createBuffer();
  const vaoStamp = gl.createVertexArray(); gl.bindVertexArray(vaoStamp); gl.bindBuffer(gl.ARRAY_BUFFER, stampBuf);
  for (const [loc, off2] of [[0, 0], [1, 16]]) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 32, off2); gl.vertexAttribDivisor(loc, 1); }
  const vaoDrop = gl.createVertexArray(); gl.bindVertexArray(vaoDrop); gl.bindBuffer(gl.ARRAY_BUFFER, dropBuf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(0, 1);
  const vaoNone = gl.createVertexArray();
  const maskCanvas = document.createElement('canvas'), mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  const smallCanvas = document.createElement('canvas'), sctx = smallCanvas.getContext('2d', { willReadFrequently: true });
  const colorCtx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const maskTex = gl.createTexture();
  const half = gl.HALF_FLOAT;

  // ---- State ----
  let w = 0, h = 0, S = 1, cw = 0, ch = 0, g = geometry(300, 300);
  let sceneTex = null, sceneFbo = null, Wt = [null, null], Wf = [null, null], wi = 0, dropTex = null, dropFbo = null;
  let T = 0, last = 0, lastDraw = 0, lastFresh = -1e9, dirty = true, seen = true, ready = false, titleKey = '', fontWait = false;
  const fresh = []; let drops = []; let sweep = null; let down = null; let fpos = null;
  const GRID = 8; let gw = 1, gh = 1, tw = new Float32Array(1), gg = new Uint8Array(1);
  let rnd = mulberry(0x5eed1e);

  const colorOf = (css, fallback) => { colorCtx.fillStyle = fallback; colorCtx.fillStyle = css; colorCtx.fillRect(0, 0, 1, 1); const d = colorCtx.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; };
  let paint = hex('#e9e5da');
  const readPaint = () => { const v = getComputedStyle(root).getPropertyValue('--ground').trim(); paint = v ? colorOf(v, '#e9e5da') : hex('#e9e5da'); };
  const titleText = () => { const el = root.querySelector('[data-text="title"]'); return (el ? el.textContent : '').trim().slice(0, 60); };
  const finR = () => clamp(13 * g.k, 9, 17);

  // CPU copy of the wetness, coarse: drops need to know where the glass is steamed
  const fogAt = (x, y) => { const i = clamp(Math.floor(y / GRID), 0, gh - 1) * gw + clamp(Math.floor(x / GRID), 0, gw - 1); const f = smooth(0.02, 0.72, (T - tw[i]) / TM); return f * (gg[i] ? 0.25 : 1); };
  const mirror = (x0, y0, x1, y1, r, t, gv) => {
    const ax = Math.max(0, Math.floor((Math.min(x0, x1) - r) / GRID)), bx = Math.min(gw - 1, Math.ceil((Math.max(x0, x1) + r) / GRID));
    const ay = Math.max(0, Math.floor((Math.min(y0, y1) - r) / GRID)), by = Math.min(gh - 1, Math.ceil((Math.max(y0, y1) + r) / GRID));
    const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy;
    for (let j = ay; j <= by; j++) for (let i = ax; i <= bx; i++) {
      const px = (i + 0.5) * GRID, py = (j + 0.5) * GRID; const u = l > 1e-4 ? clamp(((px - x0) * dx + (py - y0) * dy) / l, 0, 1) : 0;
      if (Math.hypot(px - x0 - dx * u, py - y0 - dy * u) < r + GRID * 0.35) { tw[j * gw + i] = t; gg[j * gw + i] = gv; }
    }
  };
  /** Wipe a segment: finger (ghost stays, oily), cloth (clean) or a running drop's trail (already half misted, ghost). */
  const stamp = (x0, y0, x1, y1, r, kind) => {
    const val = kind === 'trail' ? [T - TM, 1] : [T, kind === 'finger' ? 1 : 0];
    fresh.push(x0, y0, x1, y1, r, rnd() * 50, val[0], val[1]);
    mirror(x0, y0, x1, y1, r, val[0], val[1]);
    if (kind !== 'trail') lastFresh = T;
  };

  // ---- Drops ----
  const beadR = () => (1.3 + 3.6 * rnd() ** 2.4) * (0.75 + 0.25 * (o.drops / 100));
  const addDrop = (x, y, r, k = 0) => {
    if (x < g.L1 + 2 || y < g.T + 2 || y > g.gB - 1) return null;
    if (x > g.M0 - 2 && x < g.M1 + 2) return null;
    if (drops.length >= DMAX) { let m = -1, mr = 1e9; drops.forEach((d, i) => { if (d.k === 0 && d.r < mr) { mr = d.r; m = i; } }); if (m < 0) return null; drops.splice(m, 1); }
    const d = { x, y, r, k, v: 0, vx: 0, pause: 0, rc: 4.8 + rnd() * 2.2, px: x, py: y };
    drops.push(d); return d;
  };
  const wipeDrops = (x0, y0, x1, y1, r) => {
    const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy;
    drops = drops.filter((d) => { const u = l > 1e-4 ? clamp(((d.x - x0) * dx + (d.y - y0) * dy) / l, 0, 1) : 0; return Math.hypot(d.x - x0 - dx * u, d.y - y0 - dy * u) > r + d.r * 0.3; });
  };
  let rimAcc = 0;
  const rim = (x0, y0, x1, y1, r) => {
    const dist = Math.hypot(x1 - x0, y1 - y0); rimAcc += dist;
    while (rimAcc > 6) {
      rimAcc -= 5.5 * (0.5 + rnd() * 1.5); const u = dist > 0 ? rnd() : 0; const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
      const low = rnd() < 0.7; addDrop(x + (rnd() - 0.5) * r * 1.4, low ? y + r + 1 + rnd() * 2 : y - r - 1, low ? beadR() * 1.2 + 0.4 : beadR() * 0.6);
    }
  };
  const step = (dt) => {
    T += dt;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      if (d.k === 0) {
        const f = fogAt(d.x, d.y);
        let a = d.r * d.r;
        if (f > 0.5) a += dt * 0.9 * f; else if (f < 0.3) a -= dt * 0.6;
        if (a < 0.7) { drops.splice(i, 1); continue; }
        d.r = Math.sqrt(a);
        if (d.r >= d.rc && !reduce.matches) { d.k = 1; d.v = 18; }
      } else if (d.k === 1) {
        if (d.pause > 0) { d.pause -= dt; d.v *= 0.8; } else {
          d.v += (Math.max(48, (62 + 40 * (d.r - 4)) * (0.7 + 0.5 * Math.sin(T * 1.7 + d.rc * 9))) - d.v) * Math.min(1, dt * 3);
          if (rnd() < dt * 1.1) d.pause = 0.08 + rnd() * 0.7;
        }
        d.vx += (rnd() - 0.5) * dt * 190; d.vx *= 0.9;
        d.px = d.x; d.py = d.y; d.y += d.v * dt; d.x += d.vx * dt;
        const moved = Math.hypot(d.x - d.px, d.y - d.py);
        const f = fogAt(d.x, d.y);
        let a = d.r * d.r - moved * (0.12 + 0.2 * f);
        if (moved > 0.01) stamp(d.px, d.py, d.x, d.y, Math.max(0.9, d.r * 0.36), 'trail');
        if (rnd() < moved * 0.02) addDrop(d.px + (rnd() - 0.5) * 2, d.py - d.r * 0.5, 0.9 + rnd() * 0.5);
        for (let j = drops.length - 1; j >= 0; j--) {
          const b = drops[j]; if (b === d || b.dead) continue;
          const dx = b.x - d.x, dy = b.y - d.y; if (dy < -d.r * 1.2 - b.r) continue;
          if (Math.hypot(dx, dy) < d.r * 0.9 + b.r * 0.6 + 1) { a += b.r * b.r * 0.92; d.v += 12; b.dead = true; }
        }
        d.r = Math.sqrt(Math.max(a, 0));
        if (d.y + d.r * 0.8 >= g.gB - 0.5) { d.k = 2; d.y = g.gB - d.r * 0.8; d.v = 0; }
        else if (d.r < 3.5) { d.k = 0; d.v = 0; }
      } else {
        let a = d.r * d.r - dt * 1.4; if (a < 1) { d.dead = true; continue; } d.r = Math.min(Math.sqrt(a), 9.5);
      }
    }
    // beads that touch each other flow together
    for (let i = 0; i < drops.length; i++) {
      const a = drops[i]; if (a.dead || a.k === 1) continue;
      for (let j = i + 1; j < drops.length; j++) {
        const b = drops[j]; if (b.dead || b.k === 1) continue;
        const dx = b.x - a.x; if (dx > 14 || dx < -14) continue;
        if (Math.hypot(dx, b.y - a.y) < (a.r + b.r) * 0.72) { const m = a.r * a.r + b.r * b.r, big = a.r >= b.r ? a : b, small = big === a ? b : a; big.x = (a.x * a.r * a.r + b.x * b.r * b.r) / m; big.y = (a.y * a.r * a.r + b.y * b.r * b.r) / m; big.r = Math.sqrt(m); small.dead = true;}
      }
    }
    if (drops.some((d) => d.dead)) drops = drops.filter((d) => !d.dead);
  };
  const natural = () => {
    for (let n = 0; n < 14; n++) {
      const x = g.L1 + 10 + rnd() * (w - g.L1 - 20), y = g.T + 14 + rnd() * (g.gB - g.T) * 0.5;
      if (x > g.M0 - 8 && x < g.M1 + 8) continue;
      if (fogAt(x, y) > 0.85) { const d = addDrop(x, y, 5.0 + rnd(), 0); if (d) { d.rc = d.r - 0.1; } return; }
    }
  };
  const schedule = () => {
    clearTimeout(timer);
    if (dead || reduce.matches) return;
    timer = setTimeout(() => { if (seen && ready && !document.hidden) { natural(); wake(); } schedule(); }, 9000 + rnd() * 9000);
  };

  // ---- Words written by finger ----
  // An alphabet of single strokes, the way a fingertip writes them. First the letter, then how far the next one stands away, then the way of the finger.
  const HAND = Object.fromEntries(`a44M32 40C24 30 6 34 6 54C6 74 28 74 32 50L33 38C32 56 34 68 42 70|b42M9 2C8 26 8 48 9 69C9 44 34 32 36 52C37 72 14 74 9 62|c38M32 42C22 30 6 38 6 55C6 72 24 74 34 64|d44M33 42C24 30 5 36 6 55C7 75 30 70 33 48C34 30 34 16 34 2C33 30 34 56 39 70|e39M7 54C18 54 32 50 31 42C29 32 6 34 6 54C7 74 26 72 35 62|f30M30 8C22 -2 14 6 14 22C14 40 14 56 13 71M3 36C12 35 20 34 28 34|g42M32 41C23 31 5 36 6 54C7 72 30 68 33 42C34 62 34 78 30 88C24 98 10 96 6 88|h42M8 2C8 26 8 48 8 70C9 46 30 30 32 46C33 54 32 62 35 70|i20M9 37C9 48 9 60 11 70M9 20L9.5 22|j22M14 37C14 56 16 78 10 88C6 94 0 90 -2 86M14 20L14.5 22|k38M8 2C8 26 8 48 8 70M30 36C22 46 14 50 9 53C18 56 26 64 33 70|l20M9 2C8 26 8 50 11 70|m57M7 37C8 48 8 60 8 70C9 50 24 30 27 44C28 54 28 62 28 70C29 50 44 30 47 45C48 54 47 62 50 70|n42M7 37C8 48 8 60 8 70C9 50 28 28 32 45C33 54 32 62 35 70|o42M22 35C8 34 4 50 7 60C11 74 32 73 35 56C37 42 30 34 18 36|p42M8 37C9 56 9 78 8 96C8 70 8 56 10 48C16 30 36 34 35 54C34 74 14 74 9 62|q42M32 41C23 31 5 36 6 54C7 72 30 68 33 42C33 62 33 82 34 96|r30M7 37C8 48 8 60 8 70C9 50 16 36 28 39|s35M29 41C20 32 8 36 9 44C11 54 30 52 29 62C27 73 12 72 5 64|t33M15 14C14 36 12 54 15 64C17 72 26 71 30 65M3 35C13 34 20 34 29 33|u44M7 37C6 52 6 70 18 70C28 70 32 54 33 38C32 52 33 64 38 70|v37M5 37C10 50 14 60 18 70C22 58 27 48 32 36|w53M5 37C8 50 11 60 14 70C19 60 23 50 26 42C29 52 32 62 35 70C40 58 45 48 48 36|x37M6 37C16 48 25 60 32 70M31 36C22 48 13 60 5 71|y38M6 37C8 50 14 60 20 62M33 36C28 56 20 82 8 95|z39M6 38C14 38 22 37 31 37C22 48 13 58 5 69C15 70 24 69 34 69|A54M4 71C14 46 22 24 28 2C34 24 42 48 50 70M12 48C22 46 32 46 42 46|B46M9 3C9 26 9 48 9 70M9 4C32 -2 42 26 12 33C44 30 46 70 9 69|C50M45 14C32 -4 6 6 6 38C6 72 34 76 47 60|D57M9 3C9 26 9 48 10 70M8 4C42 -2 58 24 50 46C44 66 26 72 9 69|E45M40 4C28 4 18 4 9 5C9 26 9 48 9 69C20 69 30 69 42 68M9 36C18 36 26 35 35 35|F42M40 4C28 4 18 4 9 5C9 26 9 48 9 71M9 37C18 37 26 36 34 36|G54M46 14C32 -5 6 6 6 38C6 74 44 78 47 44C42 44 36 44 30 44|H56M9 3C9 26 9 48 9 71M46 2C46 26 46 48 47 70M9 38C22 37 34 36 46 36|I19M9 3C10 26 9 48 10 70|J38M30 3C31 26 32 46 28 60C23 74 8 72 5 58|K48M9 3C9 26 9 48 9 71M42 3C32 18 20 30 10 38C22 46 34 58 45 70|L43M9 3C9 26 9 48 9 69C20 69 30 69 41 68|M67M7 71C9 46 11 24 13 3C20 24 27 40 33 54C39 38 45 22 52 3C55 24 57 48 60 70|N55M9 71C9 46 9 24 9 4C22 26 34 48 46 69C46 46 46 24 46 2|O60M30 3C10 2 4 24 7 44C11 76 46 76 52 46C57 18 44 0 24 5|P43M9 3C9 26 9 48 9 71M8 5C36 -4 48 30 11 40|Q60M30 3C10 2 4 24 7 44C11 76 46 76 52 46C57 18 44 0 24 5M34 52C42 60 48 68 55 76|R47M9 3C9 26 9 48 9 71M8 5C38 -4 46 32 11 37C22 46 32 58 44 70|S47M40 12C30 -3 8 2 10 18C12 36 42 34 42 52C41 74 14 74 5 58|T52M3 6C18 4 34 4 50 4M26 5C26 26 26 48 25 71|U56M8 3C7 30 4 70 27 70C48 70 47 30 47 3|V53M4 3C12 28 20 50 27 70C34 48 42 26 50 2|W75M4 3C9 28 15 50 20 70C26 50 32 32 37 16C42 34 48 52 53 70C60 48 66 26 71 2|X51M6 3C20 26 34 48 47 70M45 2C32 24 18 48 4 71|Y50M4 3C12 18 18 28 26 38M48 2C38 26 28 48 20 71|Z52M7 5C20 4 32 4 45 4C32 26 18 48 5 68C20 69 34 69 48 68|047M24 3C8 3 4 30 8 50C13 76 38 74 41 44C43 16 34 0 19 5|132M8 16C14 12 18 8 21 3C21 26 21 48 21 70|246M7 16C14 -4 42 0 38 22C34 42 16 56 6 68C18 69 30 69 42 68|346M8 8C20 -2 40 4 36 20C34 30 24 34 16 34C34 32 46 44 39 58C33 74 12 74 5 60|449M28 3C20 22 12 36 5 48C18 49 32 48 46 47M32 30C32 44 32 58 32 71|546M38 4C28 4 20 4 12 5C11 16 10 24 10 33C26 24 44 34 41 52C38 74 14 74 6 60|646M34 4C16 14 4 38 8 56C12 76 40 72 40 52C39 34 14 34 9 52|744M5 6C18 5 30 5 42 4C32 26 22 48 17 71|846M36 12C28 -4 6 4 12 20C16 34 42 36 40 54C37 76 6 74 7 54C8 38 36 30 37 14|945M38 20C34 -2 8 0 8 20C8 40 36 38 38 18C38 38 36 56 28 71|.18M8 67L9 69|,17M10 66C10 72 8 78 4 82|!19M9 3C9 20 9 34 9 50M9 67L9.5 69|?38M6 14C12 -4 38 2 32 20C28 32 18 34 18 50M18 67L18.5 69|'14M8 2C8 8 7 12 6 16|-36M6 44C14 43 22 43 30 42|:17M8 42L8.5 44M8 66L8.5 68|&50M46 70C32 56 14 36 14 18C14 0 36 0 34 16C32 32 6 38 7 56C8 76 38 74 44 42|+44M22 28L22 58M7 43L38 43|/40M34 2L6 74`.split('|').map((v) => [v[0], [parseInt(v.slice(1), 10), v.slice(v.indexOf('M', 1))]]));
  const MARK = { '\u0308': 'M-8 0L-7.5 1M8 -1L8.5 0', '\u0301': 'M-4 4L6 -7', '\u0300': 'M4 4L-6 -7', '\u0302': 'M-9 4L0 -6L9 4', '\u0303': 'M-10 1C-5 -7 5 7 10 -2', '\u030a': 'M0 -7C-8 -7 -8 5 0 5C8 5 8 -7 0 -7' };
  const spell = (txt) => [...txt.replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014]/g, '-').normalize('NFD')].reduce((l, c) => { if (MARK[c] && l.length) l[l.length - 1].mark = MARK[c]; else l.push({ c }); return l; }, []);
  const wide = (txt, F) => spell(txt).reduce((sum, { c }) => sum + (HAND[c] ? HAND[c][0] * F / 100 : c === ' ' ? F * 0.26 : mctx.measureText(c).width), 0);
  const drawTitle = () => {
    mctx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
    const txt = titleText(); if (!txt) return false;
    const k = g.k; const narrow = w - g.M1 < 220 * k;
    const x0 = (narrow ? g.L1 : g.M1) + 34 * k, x1 = w - 40 * k, y0 = g.T + 30 * k, y1 = Math.min(g.gB - 38 * k, g.T + (g.gB - g.T) * 0.66);
    const aw = Math.max(40, x1 - x0), ah = Math.max(40, y1 - y0);
    const face = (F) => `200 ${F}px "Mona Sans", sans-serif`;
    const wrap = (F) => {
      mctx.font = face(F); const lines = []; let cur = ''; lines.broke = false;
      for (const word of txt.split(/\s+/)) {
        let rest = word;
        while (wide(rest, F) > aw) { lines.broke = true; let n = rest.length; while (n > 1 && wide(rest.slice(0, n), F) > aw) n--; if (cur) { lines.push(cur); cur = ''; } lines.push(rest.slice(0, n)); rest = rest.slice(n); }
        const t = cur ? `${cur} ${rest}` : rest;
        if (wide(t, F) > aw) { lines.push(cur); cur = rest; } else cur = t;
      }
      if (cur) lines.push(cur); return lines;
    };
    let F = Math.min(ah * 0.5, 320), lines = wrap(F);
    while (F > 18 && (lines.length * F * 1.08 > ah || lines.length > 4 || (lines.broke && F > 26))) { F *= 0.93; lines = wrap(F); }
    // one short line is written large, not lost in a corner of the pane
    if (lines.length === 1) { const cap = Math.min(ah * 0.5, 360); while (F * 1.05 <= cap) { mctx.font = face(F * 1.05); if (wide(lines[0], F * 1.05) > aw * 0.96) break; F *= 1.05; } }
    const r = mulberry(hash(txt));
    mctx.save();
    mctx.translate(x0 + aw * 0.5, y0 + ah * 0.46); mctx.rotate(-0.035); mctx.translate(-(x0 + aw * 0.5), -(y0 + ah * 0.46));
    mctx.font = face(F); mctx.lineJoin = 'round'; mctx.lineCap = 'round'; mctx.fillStyle = mctx.strokeStyle = '#fff'; mctx.lineWidth = F * 0.08; mctx.textBaseline = 'alphabetic';
    const top = y0 + (ah - lines.length * F * 1.08) * 0.3;
    lines.forEach((line, li) => {
      let x = x0 + (li ? F * 0.07 * (1 + r()) : 0), y = top + (li + 0.82) * F * 1.08 + (r() - 0.5) * F * 0.04;
      for (const { c, mark } of spell(line)) {
        const own = HAND[c], adv = own ? own[0] * F / 100 : c === ' ' ? F * 0.26 : mctx.measureText(c).width; const sc = 0.93 + r() * 0.13;
        mctx.save(); mctx.translate(x + adv / 2, y + (r() - 0.5) * F * 0.06); mctx.rotate((r() - 0.5) * 0.12); mctx.scale(sc, sc);
        if (own) {
          // no two letters are alike: every point of the way is a little off
          const way = own[1].replace(/-?[\d.]+/g, (v) => (+v + (r() - 0.5) * 3.6).toFixed(1)); mctx.scale(F / 100, F / 100); mctx.translate(-own[0] / 2, -70); mctx.lineWidth = 11 + r() * 2.6; mctx.stroke(new Path2D(way));
          if (mark) { mctx.translate(own[0] / 2 - 2, /[a-z]/.test(c) ? 20 : -12); mctx.stroke(new Path2D(mark)); }
        } else if (c !== ' ') { mctx.fillText(c, -adv / 2, 0); mctx.strokeText(c, -adv / 2, 0); }
        mctx.restore(); x += adv;
      }
    });
    mctx.restore();
    return true;
  };

  // ---- Building and drawing ----
  const sceneUniforms = () => { const v = VIEWS[o.view] || VIEWS['Evening garden']; return { uSky0: hex(v.sky0), uSky1: hex(v.sky1), uTree: hex(v.tree), uHedge: hex(v.hedge), uFence: hex(v.fence), uWall: hex(v.wall), uWin: hex(v.win), uRim: hex(v.rim) }; };
  /** The lit window stands in the middle of the narrow pane and shrinks with it. */
  const win = () => ({ x: (g.L1 + g.M0) / 2, y: 0.42 * h, s: Math.min(1, ((g.M0 - g.L1) * 0.36) / (0.068 * h)) });
  const renderScene = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneFbo); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND); gl.useProgram(P.scene);
    set(P.scene, { uRes: [cw, ch], uAsp: w / h, uWc: [win().x / h, 0.42], uWs: win().s, ...sceneUniforms() }); gl.bindVertexArray(vaoNone); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex); gl.generateMipmap(gl.TEXTURE_2D);
  };
  const clearW = () => { for (const f of Wf) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearBufferfv(gl.COLOR, 0, [-100, 0, 0, 1]); } };
  const allocate = () => {
    for (const t of [sceneTex, ...Wt, dropTex]) if (t) gl.deleteTexture(t);
    for (const f of [sceneFbo, ...Wf, dropFbo]) if (f) gl.deleteFramebuffer(f);
    sceneTex = texture(cw, ch, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR_MIPMAP_LINEAR); sceneFbo = target(sceneTex);
    Wt = [0, 1].map(() => texture(cw, ch, gl.RGBA16F, gl.RGBA, half, gl.LINEAR)); Wf = Wt.map(target); wi = 0;
    dropTex = texture(cw, ch, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); dropFbo = target(dropTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, Wf[0]);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('float target');
  };
  const flush = () => {
    if (!fresh.length) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, Wf[wi]); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND); gl.useProgram(P.stamp); set(P.stamp, { uRes: [w, h] });
    gl.bindVertexArray(vaoStamp); gl.bindBuffer(gl.ARRAY_BUFFER, stampBuf);
    for (let i = 0; i < fresh.length; i += 2048) { const part = new Float32Array(fresh.slice(i, i + 2048)); gl.bufferData(gl.ARRAY_BUFFER, part, gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, part.length / 8); }
    fresh.length = 0;
  };
  const stampTitle = (ok) => {
    if (!ok) return;
    gl.bindTexture(gl.TEXTURE_2D, maskTex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, maskCanvas);
    for (const f of Wf) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND); gl.useProgram(P.title); set(P.title, { uSize: [cw, ch], uVal: [T - TM, 1] }); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(P.title.u.uMask, 0); gl.bindVertexArray(vaoNone); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    // the coarse copy and the drops that collect under the letters
    const sw = Math.max(8, Math.round(w / 4)), shh = Math.max(8, Math.round(h / 4));
    smallCanvas.width = sw; smallCanvas.height = shh; sctx.clearRect(0, 0, sw, shh); sctx.drawImage(maskCanvas, 0, 0, sw, shh);
    const px = sctx.getImageData(0, 0, sw, shh).data; const ink = (x, y) => x >= 0 && y >= 0 && x < sw && y < shh && px[(y * sw + x) * 4 + 3] > 110;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (ink(Math.floor((i + 0.5) * GRID / 4), Math.floor((j + 0.5) * GRID / 4))) { tw[j * gw + i] = T - TM; gg[j * gw + i] = 1; }
    const rr = mulberry(hash(titleText()) ^ 0x51ed);
    for (let x = 0; x < sw; x++) for (let y = 0; y < shh - 1; y++) if (ink(x, y) && !ink(x, y + 1) && rr() < 0.09) { const big = rr() < 0.16; const d = addDrop(x * 4 + 2, y * 4 + 6, big ? 5.2 + rr() * 1.5 : 1.6 + rr() * 2.6, 0); if (d && big) d.rc = d.r - 0.1; }
  };
  const build = () => {
    const wasReady = ready; ready = false;
    const box = boxOf(root); const nw = Math.round(box.width), nh = Math.round(box.height);
    if (nw < 20 || nh < 20) return;
    w = nw; h = nh; g = geometry(w, h);
    S = Math.max(1, Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h)))); cw = Math.round(w * S); ch = Math.round(h * S); S = cw / w;
    canvas.width = cw; canvas.height = ch;
    root.style.setProperty('--wipe-x', `${(g.L1 + 16 * g.k).toFixed(1)}px`);
    root.style.setProperty('--wipe-y', `${Math.min(g.gB + 54 * g.k, h - 46).toFixed(1)}px`); root.style.setProperty('--wipe-b', 'auto');
    maskCanvas.width = w; maskCanvas.height = h;
    gw = Math.ceil(w / GRID) + 1; gh = Math.ceil(h / GRID) + 1; tw = new Float32Array(gw * gh).fill(-100); gg = new Uint8Array(gw * gh);
    readPaint(); allocate(); renderScene(); reset();
    ready = true; void wasReady; seen && requestDraw();
  };
  /** Fresh steam on the whole pane with the words already written in it and a few drops already on their way down. */
  const reset = () => {
    drops = []; fresh.length = 0; sweep = null; clearW(); tw.fill(-100); gg.fill(0); lastFresh = -1e9; rnd = mulberry(0x5eed1e ^ hash(titleText()));
    const ok = drawTitle(); titleKey = titleText();
    fonts();
    const n = Math.round(((w - g.L1) * (g.gB - g.T)) / 15000);
    for (let i = 0; i < n; i++) { const big = rnd() < 0.05; const d = addDrop(g.L1 + 6 + rnd() * (w - g.L1 - 12), g.T + 6 + rnd() * (g.gB - g.T - 12), big ? 5.3 + rnd() : 1.4 + 2.2 * rnd() ** 1.8, 0); if (d && big) d.rc = d.r - 0.1; }
    // two wipes somebody made earlier: a peephole on the lit window and a swoosh across the lower pane (dried to a ghost, so they hold still)
    const old = (pts, r) => { rimAcc = 0; for (let i = 1; i < pts.length; i++) { stamp(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], r, 'trail'); rim(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], r); } };
    const wx = win().x, wy = win().y, pr = 0.05 * h * win().s;
    const loop = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * 6.6 + 0.6; loop.push([wx + Math.cos(a) * pr * 1.25 + (rnd() - 0.5) * 8 * g.k, wy + Math.sin(a) * pr * 1.6 + (rnd() - 0.5) * 8 * g.k]); }
    old(loop, pr);
    if (w - g.M1 > 260 * g.k) old([[0.6 * w, 0.735 * h], [0.73 * w, 0.705 * h], [0.86 * w, 0.695 * h], [0.95 * w, 0.68 * h]], Math.max(16, 26 * g.k));
    stampTitle(ok);
    if (!reduce.matches) for (let i = 0; i < 270; i++) step(1 / 60);
    for (const d of drops) if (d.k === 1) d.v = Math.min(d.v, 60);
    lastFresh = -1e9; flush();
  };
  const fonts = () => {
    const txt = titleText(); if (!txt || fontWait || !document.fonts || document.fonts.check('200 40px "Mona Sans"', txt)) return;
    fontWait = true; document.fonts.load('200 40px "Mona Sans"', txt).then(() => { fontWait = false; if (!dead && ready) { reset(); requestDraw(); } }, () => { fontWait = false; });
  };
  const drawDrops = () => {
    const arr = new Float32Array(drops.length * 4);
    drops.forEach((d, i) => { const run = d.k === 1 ? Math.min(1, d.v / 140) : 0; arr.set([d.x, d.y, d.r, d.r * (1.04 + 0.08 * Math.min(d.r / 6, 1) + 0.55 * run)], i * 4); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, dropFbo); gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (!drops.length) return;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.drop); set(P.drop, { uRes: [w, h], uS: S });
    gl.bindVertexArray(vaoDrop); gl.bindBuffer(gl.ARRAY_BUFFER, dropBuf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drops.length); gl.disable(gl.BLEND);
  };
  const rebase = () => {
    const by = 250; const to = 1 - wi;
    gl.bindFramebuffer(gl.FRAMEBUFFER, Wf[to]); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND); gl.useProgram(P.rebase); set(P.rebase, { uBy: by });
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, Wt[wi]); gl.uniform1i(P.rebase.u.uW, 0); gl.bindVertexArray(vaoNone); gl.drawArrays(gl.TRIANGLES, 0, 3);
    wi = to; T -= by; lastFresh -= by; for (let i = 0; i < tw.length; i++) tw[i] = Math.max(tw[i] - by, -100);
  };
  const draw = () => {
    if (!ready) return;
    if (T > 300) rebase();
    flush(); drawDrops();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND); gl.useProgram(P.main);
    set(P.main, { uRes: [w, h], uS: S, uK: g.k, uNow: T, uTm: TM, uSteam: (o.steam / 100) * 0.97, uDrop: o.drops / 100, uPaint: paint, uWinC: hex((VIEWS[o.view] || VIEWS['Evening garden']).win), uWinP: [win().x, win().y], uWinS: win().s, uFr: [g.L1, g.M0, g.M1, g.T], uGB: g.gB });
    for (const [i, name, t] of [[0, 'uScene', sceneTex], [1, 'uW', Wt[wi]], [2, 'uDrops', dropTex]]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.main.u[name], i); }
    gl.bindVertexArray(vaoNone); gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false; lastDraw = performance.now();
  };

  // ---- The loop: runs while something moves, and slowly while the mist comes back ----
  const wake = () => { if (!raf && !dead && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const requestDraw = () => { dirty = true; wake(); };
  const advanceSweep = (dt) => {
    sweep.s += dt * sweep.speed; const pts = sweep.pts; let s = sweep.s, i = 1;
    while (i < pts.length - 1 && s > pts[i].l) i++;
    const a = pts[i - 1], b = pts[i]; const u = clamp((s - a.l) / Math.max(b.l - a.l, 1e-3), 0, 1);
    const x = a.x + (b.x - a.x) * u, y = a.y + (b.y - a.y) * u;
    if (sweep.at) { stamp(sweep.at[0], sweep.at[1], x, y, sweep.r, 'cloth'); wipeDrops(sweep.at[0], sweep.at[1], x, y, sweep.r); }
    sweep.at = [x, y]; if (sweep.s >= pts[pts.length - 1].l) sweep = null;
  };
  const wipeAll = () => {
    const r = clamp(h * 0.085, 36, 80);
    if (reduce.matches) { stamp(-50, h / 2, w + 50, h / 2, h, 'cloth'); drops = []; requestDraw(); return; }
    const pts = []; let l = 0; let dirn = 1;
    for (let y = g.T + r * 0.6; y < g.gB + r * 0.5; y += r * 1.5) { const xa = dirn > 0 ? g.L1 - r * 0.5 : w + r, xb = dirn > 0 ? w + r : g.L1 - r * 0.5; for (const x of [xa, xb]) { if (pts.length) l += Math.hypot(x - pts[pts.length - 1].x, y - pts[pts.length - 1].y); pts.push({ x, y, l }); } dirn = -dirn; }
    sweep = { pts, s: 0, r, speed: Math.max(1, l) / 0.95, at: null }; wake();
  };
  const frame = (ts) => {
    raf = 0; if (dead || !seen || !ready) return;
    const dt = Math.min((ts - last) / 1000, 1 / 20); last = ts;
    if (sweep) advanceSweep(dt);
    const running = drops.some((d) => d.k === 1) && !reduce.matches;
    step(dt);
    const recovering = !reduce.matches && T - lastFresh < TM * 1.25;
    const busy = running || sweep || down || keysHeld;
    if (busy || dirty || ts - lastDraw > 80) draw();
    if (busy || recovering || drops.some((d) => d.k === 1) || dirty) raf = requestAnimationFrame(frame);
  };
  let keysHeld = false;

  // ---- Pointer and keys ----
  const local = (e) => { const r = root.getBoundingClientRect(); const sx = r.width / (root.offsetWidth || 1), sy = r.height / (root.offsetHeight || 1); return [(e.clientX - r.left) / sx, (e.clientY - r.top) / sy]; };
  const write = (x0, y0, x1, y1) => { const r = finR(); stamp(x0, y0, x1, y1, r, 'finger'); wipeDrops(x0, y0, x1, y1, r); rim(x0, y0, x1, y1, r); wake(); };
  const inGlass = (x, y) => y > g.T && y < g.gB && x > g.L1 && !(x > g.M0 && x < g.M1);
  root.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('button') || !ready) return;
    const [x, y] = local(e); down = { id: e.pointerId, x, y }; rimAcc = 0;
    try { root.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer */ }
    write(x, y, x + 0.01, y + 0.01);
  }, { signal: off.signal });
  root.addEventListener('pointermove', (e) => {
    if (!down || e.pointerId !== down.id) return; const [x, y] = local(e);
    write(down.x, down.y, x, y); down.x = x; down.y = y;
  }, { signal: off.signal });
  const lift = (e) => {
    if (!down || (e && e.pointerId !== down.id)) return;
    const { x, y } = down; down = null; const r = finR();
    for (let n = 0; n < 2; n++) addDrop(x + (rnd() - 0.5) * r, y + r + 2 + rnd() * 3, 3.2 + rnd() * 2.2);
    wake();
  };
  root.addEventListener('pointerup', lift, { signal: off.signal });
  root.addEventListener('pointercancel', lift, { signal: off.signal });
  root.addEventListener('lostpointercapture', lift, { signal: off.signal });
  wipeBtn?.addEventListener('click', wipeAll, { signal: off.signal });
  root.addEventListener('keydown', (e) => {
    const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0, dy = { ArrowUp: -1, ArrowDown: 1 }[e.key] || 0;
    if ((!dx && !dy) || e.target.closest('button') || !ready) return;
    e.preventDefault();
    if (!fpos) fpos = [w * 0.6, h * 0.4];
    const nx = clamp(fpos[0] + dx * 16, g.L1 + 2, w - 2), ny = clamp(fpos[1] + dy * 16, g.T + 2, g.gB - 2);
    if (!e.shiftKey && inGlass(nx, ny)) write(fpos[0], fpos[1], nx, ny);
    fpos = [nx, ny]; finger.hidden = false; finger.style.transform = `translate(${nx}px, ${ny}px)`;
  }, { signal: off.signal });
  root.addEventListener('blur', () => { finger.hidden = true; }, { signal: off.signal });

  // ---- Start ----
  const size = new ResizeObserver(() => { const b = boxOf(root); if (Math.round(b.width) !== w || Math.round(b.height) !== h) { try { build(); } catch (e) { root.setAttribute('data-gl-error', String(e.message || e).slice(0, 300)); } } });
  const io = new IntersectionObserver((en) => { seen = en[en.length - 1].isIntersecting; if (seen) { if (ready) requestDraw(); } else { cancelAnimationFrame(raf); raf = 0; } });
  try { build(); } catch (e) { root.setAttribute('data-gl-error', String(e.message || e).slice(0, 300)); root.classList.add('mt-steamed-window--still'); }
  size.observe(root); io.observe(root); schedule();
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; }, { signal: off.signal });
  canvas.addEventListener('webglcontextrestored', () => { try { build(); } catch { /* stays still */ } }, { signal: off.signal });

  return {
    update(next = {}) {
      o = { ...o, ...next };
      if (!ready) return;
      readPaint();
      if (titleText() !== titleKey) { reset(); }
      renderScene(); requestDraw();
    },
    destroy() {
      undo(); size.disconnect(); io.disconnect();
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    },
    replay() { wipeAll(); },
  };
}
