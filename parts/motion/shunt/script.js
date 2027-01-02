const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const PICS = '/assets/pictures/';
const SAMPLE = 'Enamel pots / Enamel / / #enamel-pots, Citrus / Peel / citrus / #citrus, Pocket radio / Bakelite / pocket-radio / #pocket-radio, Tube chair / Chrome / tube-chair / #tube-chair, Staircase / Plaster / staircase / #staircase, Leaf shadow / Sun / leaf-shadow / #leaf-shadow';
const COLOURS = ['#D63B22', '#1F49C8', '#2C7A48', '#F0BC3E', '#EDE6D6'];
const FOCUS = { citrus: [0.5, 0.5], 'enamel-pots': [0.45, 0.5], 'leaf-shadow': [0.42, 0.5], 'pocket-radio': [0.55, 0.52], staircase: [0.5, 0.45], 'tube-chair': [0.5, 0.58] };
const CUTS = [[0.5, 0.5, 1], [0.24, 0.4, 1.7], [0.74, 0.62, 1.5], [0.4, 0.74, 2], [0.66, 0.3, 1.35], [0.3, 0.62, 1.8], [0.82, 0.45, 1.6], [0.5, 0.22, 2.1], [0.2, 0.78, 1.4]];
const PW = 358, PH = 330, TOP = 38, GC = 62, M = 72, PITCH = PW + GC, DH = 532, FX = 24, FY = 8, FW = PW + 48, FH = 374;
const WIN = [30, 34, 298, 198], WR = 36, WCY = 358, RT = TOP + WCY + WR, RH = 22, BTN = 52, EYE_Y = 352;
const RHO = 5.2, SHX = 30, SHY = 30, SHW = PW + 200, SHH = 520, SLAB_W = 94, SLAB_H = 82, WHF = 36, WHP = TAU / 8;

// ---------------------------------------------------------------- colour and words
const probeCv = document.createElement('canvas'); probeCv.width = probeCv.height = 1;
const probeCx = probeCv.getContext('2d', { willReadFrequently: true });
function rgbOf(str, fb) {
  try { probeCx.clearRect(0, 0, 1, 1); probeCx.fillStyle = '#000'; probeCx.fillStyle = str; probeCx.fillRect(0, 0, 1, 1); const d = probeCx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fb; }
}
const lin = (c) => Math.pow(c / 255, 2.2);
const lum = (c) => (0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]));
function parseList(text) {
  const out = [];
  for (const part of String(text || '').split(',')) {
    const f = /\s\/(?=\s|$)/.test(part) ? part.split(/\s\/(?=\s|$)/) : part.split('/');
    const b = f.map((s) => s.trim()); if (!b[0]) continue;
    out.push({ name: b[0], tag: b[1] || '', pic: b[2] || '', link: b[3] || '' });
    if (out.length === 9) break;
  }
  return out;
}
const picUrl = (s) => (!s ? '' : /^[\w-]+$/.test(s) ? `${PICS}${s}-800.webp` : s);
const safeHref = (s) => { s = String(s || '').trim(); return !s ? '#' : /^(https?:|mailto:|tel:|\/|#|\.|[\w-]+(\/|$|\.|\?))/i.test(s) && !/^javascript:/i.test(s) ? s : '#'; };
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };

// ---------------------------------------------------------------- the shader
const VS = '#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}';
const FS = `#version 300 es
precision highp float;
uniform vec2 uRes,uOrg,uPl; uniform float uS,uPic,uSeed,uWt; uniform int uMode;
uniform vec3 uAlb,uG; uniform vec4 uWin,uCrop; uniform sampler2D uTex;
out vec4 oc;
const vec3 LD=vec3(-.5,-.62,.6);
float sm(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float sdb(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float bxs(float a0,float a1,float e0,float e1,float s,float az,float el){return sm(a0-s,a0+s,az)*(1.-sm(a1-s,a1+s,az))*sm(e0-s,e0+s,el)*(1.-sm(e1-s,e1+s,el));}
vec3 envW(vec3 r,float wk){
  float el=asin(clamp(-r.y,-1.,1.)),az=atan(r.x,r.z);
  float t=sm(-.1,.1,el),c=.17+.42*sm(0.,1.15,max(el,0.)),k=.3+.2*sm(0.,-1.,min(el,0.));
  vec3 col=mix(.03+uG*k,vec3(c*1.04,c,c*.93),t);
  col+=wk*bxs(-1.1,-.5,.3,1.,.08,az,el)*vec3(1.,.97,.9);
  col+=.5*bxs(.62,.95,-.2,.9,.06,az,el)*vec3(.8,.92,1.1);
  col*=1.-.93*bxs(.12,.46,-.3,.5,.05,az,el);
  col+=.8*bxs(-.3,.05,-.62,-.2,.05,az,el)*vec3(.9,.7,.5);
  return col;
}
vec3 env(vec3 r){return envW(r,7.);}
vec3 tone(vec3 c){return pow(1.-exp(-1.35*c),vec3(1./2.2));}
vec3 metal(vec3 n,vec3 base,float refl){
  vec3 Ld=normalize(LD),R=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  float nl=max(dot(n,Ld),0.),fr=pow(1.-max(n.z,0.),4.);
  vec3 f0=vec3(.72,.74,.78)*refl;
  return base*(.3+1.1*nl)+env(R)*(f0+(1.-f0)*fr)*(.8+.2*n.z)*.9+pow(max(dot(R,Ld),0.),180.)*3.*f0;
}
float sdP(vec2 p){return sdb(p-.5*uPl,.5*uPl,uMode==2?12.:20.);}
float sdW(vec2 p){return sdb(p-uWin.xy-.5*uWin.zw,.5*uWin.zw,5.);}
vec2 gP(vec2 p){vec2 e=vec2(.35,0.);return normalize(vec2(sdP(p+e.xy)-sdP(p-e.xy),sdP(p+e.yx)-sdP(p-e.yx))+1e-5);}
vec2 gW(vec2 p){vec2 e=vec2(.35,0.);return normalize(vec2(sdW(p+e.xy)-sdW(p-e.xy),sdW(p+e.yx)-sdW(p-e.yx))+1e-5);}
float pw(){return .8/uS;}
vec4 plate(vec2 p){
  float sd=sdP(p),cov=clamp(.5-sd/pw(),0.,1.);
  if(cov<=0.)return vec4(0.);
  float d=max(-sd,0.);vec2 gd=-gP(p);
  float rb=uMode==2?5.:5.5+3.5*uWt;
  vec3 n=vec3(0.,0.,1.);
  if(d<rb){float xi=1.-d/rb;n=normalize(vec3(-xi*gd,sqrt(max(1.-xi*xi,1e-4))));}
  else if(d<rb+6.){float t=(d-rb)/6.;n=normalize(vec3(2.6*t*(1.-t)*gd,1.));}
  float face=sm(rb+2.,rb+10.,d);
  vec2 q=p/uPl-.5;
  float dm=uMode==2?16.:48.;
  vec2 nb=n.xy+(2.*dm*q/uPl)*face;
  vec2 nxy=nb+.011*(vec2(vn(p*.05+uSeed),vn(p*.05+17.3+uSeed))-.5)*2.*face+.008*(vec2(vn(p*1.7),vn(p*1.7+9.1))-.5)*2.;
  n=normalize(vec3(nxy,n.z));
  vec3 alb=uAlb;float sh=1.,ao=1.;
  float thick=exp(-d/5.5);
  alb*=1.-.22*thick;alb*=1.-.09*sin(clamp((d-rb)/6.,0.,1.)*3.1416)*step(rb,d);
  if(uMode==0){
    float dw=-sdW(p);vec2 gw=-gW(p);
    float wall=sm(-.2,.3,dw)*(1.-sm(2.3,2.9,dw));
    n=normalize(vec3(n.xy+.8*gw*wall,n.z));
    float lipd=.8*exp(-pow((dw+1.6)/1.1,2.))*(-2.*(dw+1.6)/1.21);
    n=normalize(vec3(n.xy-lipd*gw*(1.-sm(0.,.4,dw)),n.z));
    float shd=sm(0.,.45,-dot(normalize(LD.xy),gw))*step(0.,dw)*exp(-max(dw,0.)/2.4);
    sh=1.-.8*shd;ao*=1.-.25*exp(-max(dw,0.)/3.)*step(0.,dw);
    float pm=sm(2.3,3.1,dw);
    if(pm>0.){vec2 uv=uCrop.xy+(p-uWin.xy)/uWin.zw*uCrop.zw;vec3 pc=pow(texture(uTex,uv).rgb,vec3(2.2))*.94;if(uPic<.5)pc=uAlb*1.12+.02;alb=mix(alb,pc,pm);}
  }
  vec3 Ld=normalize(LD);
  float nl=max(dot(n,Ld),0.),amb=.34+.16*clamp(-n.y,-1.,1.);
  ao*=1.-.28*sm(rb,rb+2.,d)*(1.-sm(rb+3.,rb+9.,d));
  vec3 R=vec3(2.*n.z*n.xy,2.*n.z*n.z-1.);
  float F=.045+.955*pow(1.-max(n.z,0.),5.);
  float gl=pow(max(dot(R,Ld),0.),320.)*16.;
  vec3 col=alb*(amb*ao+1.5*nl*sh)*(1.-.7*F)+F*(envW(R,0.)+gl);
  { // a clear window mirrored in the enamel: two panes, crisp edges, tinted by the colour, weak
    float nbz=sqrt(max(1.-dot(nb,nb),.05));vec3 Rb=vec3(2.*nbz*nb,2.*nbz*nbz-1.);
    float el=asin(clamp(-Rb.y,-1.,1.)),az=atan(Rb.x,Rb.z);
    float wn=(bxs(-.235,-.125,-.5,.5,.004,az,el)+bxs(-.1,-.04,-.5,.5,.004,az,el))*(1.-.9*(uMode==0?sm(2.3,3.1,-sdW(p)):0.));
    col+=F*3.1*wn*mix(vec3(1.),min(uAlb*2.4,vec3(1.)),.7);
  }
  if(uMode==0){
    for(int k=0;k<4;k++){
      vec2 rc=vec2(k==0||k==2?20.:uPl.x-20.,k<2?20.:uPl.y-20.);vec2 dv=p-rc;float rd=length(dv);
      if(rd<7.){col*=mix(.5,1.,sm(5.,7.,rd));vec3 rn=vec3(dv/5.2,sqrt(max(1.-rd*rd/27.04,.02)));col=mix(col,metal(normalize(rn),vec3(.3),.85),1.-sm(4.8,5.3,rd));}
    }
  }
  return vec4(tone(col)*cov,cov);
}
vec4 steelBox(vec2 p,vec2 mn,vec2 mx,float rr,vec3 base,float refl,float fl){
  vec2 c=.5*(mn+mx),h=.5*(mx-mn);float sd=sdb(p-c,h,rr),cov=clamp(.5-sd/pw(),0.,1.);
  if(cov<=0.)return vec4(0.);
  float ty=p.y-mn.y,hy=mx.y-mn.y,a=0.;
  if(ty<fl)a=mix(-1.2,.3,ty/fl);else if(ty>hy-fl)a=mix(-.3,1.2,(ty-(hy-fl))/fl);
  float web=sm(fl,fl+3.,ty)*(1.-sm(hy-fl-3.,hy-fl,ty));
  vec3 n=vec3(0.,sin(a),cos(a));
  float dxe=min(p.x-mn.x,mx.x-p.x);
  if(dxe<rr){float t=1.-dxe/rr,s=p.x<c.x?-1.:1.;n=normalize(vec3(s*t*.9,n.y,n.z*(1.-.5*t)+.05));}
  vec3 col=metal(n,base,refl*(1.-.35*web))*(1.-.28*web)*(1.+.12*(vn(vec2(p.x*.07,p.y*2.7))-.5)*2.);
  return vec4(tone(col)*cov,cov);
}
vec4 steelCyl(vec2 p,float cy,float r,float x0,float x1,float bs,float rf){
  float sd=sdb(p-vec2(.5*(x0+x1),cy),vec2(.5*(x1-x0),r),2.),cov=clamp(.5-sd/pw(),0.,1.);
  if(cov<=0.)return vec4(0.);
  float t=clamp((p.y-cy)/r,-1.,1.);vec3 n=vec3(0.,t,sqrt(1.-t*t));
  float dxe=min(p.x-x0,x1-p.x);if(dxe<2.){float u=1.-dxe/2.,s=p.x<.5*(x0+x1)?-1.:1.;n=normalize(vec3(s*u*.8,n.y,n.z*(1.-.6*u)+.05));}
  vec3 col=metal(n,vec3(bs),rf)*(1.+.1*(vn(vec2(p.x*.2,p.y*3.))-.5)*2.);
  return vec4(tone(col)*cov,cov);
}
vec4 bolt(vec2 p,vec2 c,float r){
  vec2 d=p-c;float rd=length(d),cov=clamp(.5-(rd-r)/pw(),0.,1.);
  if(cov<=0.)return vec4(0.);
  vec3 n=normalize(vec3(d/r,sqrt(max(1.-rd*rd/(r*r),.03))));
  return vec4(tone(metal(n,vec3(.22),.8))*cov,cov);
}
vec4 eye(vec2 p,vec2 c){
  vec2 d=p-c;float rd=length(d),s=(rd-3.6)/1.5,cov=clamp(.5-(abs(s)-1.)*1.5/pw()*.5,0.,1.);
  if(cov<=0.||abs(s)>1.3)return vec4(0.);
  s=clamp(s,-1.,1.);vec3 n=normalize(vec3(s*d/max(rd,.01),sqrt(1.-s*s)));
  return vec4(tone(metal(n,vec3(.2),.8))*cov,cov);
}
vec4 over(vec4 t,vec4 b){return t+b*(1.-t.a);}
vec4 face(vec2 p){
  vec4 c=plate(p);
  c=over(steelBox(p,vec2(-8.,322.),vec2(uPl.x+8.,358.),5.,vec3(.03),.55,9.),c);
  for(int k=0;k<4;k++){float bx=k==0?30.:k==1?uPl.x*.5-60.:k==2?uPl.x*.5+60.:uPl.x-30.;c=over(bolt(p,vec2(bx,340.),3.4),c);}
  c=over(steelCyl(p,336.,11.,uPl.x+7.,uPl.x+18.,.05,.7),c);c=over(steelCyl(p,336.,13.,uPl.x+7.,uPl.x+11.,.05,.7),c);
  c=over(steelCyl(p,336.,11.,-18.,-7.,.05,.7),c);c=over(steelCyl(p,336.,13.,-11.,-7.,.05,.7),c);
  c=over(eye(p,vec2(uPl.x+10.,352.)),c);
  c=over(eye(p,vec2(-10.,352.)),c);
  return c;
}
vec4 slab(vec2 p){
  vec4 c=steelBox(p,vec2(0.),vec2(78.,82.),5.,vec3(.035),.6,10.);
  c=over(bolt(p,vec2(39.,33.),4.),c);c=over(bolt(p,vec2(39.,62.),4.),c);
  return over(steelCyl(p,24.,10.,78.,94.,.05,.7),c);
}
float sdS(vec2 p){return min(sdb(p-.5*uPl,.5*uPl,20.),sdb(p-vec2(.5*uPl.x,340.),vec2(.5*uPl.x+8.,18.),5.));}
vec4 shadow(vec2 p){
  float a1=sm(8.5,-8.5,sdS(p-vec2(8.,6.)))*.4,a2=sm(40.,-40.,sdS(p-vec2(38.,30.)))*.27,a3=sm(66.,-66.,sdS(p-vec2(76.,58.)))*.13;
  float a=1.-(1.-a1*(.6+.8*uWt))*(1.-a2*(.6+.8*uWt))*(1.-a3*(.6+.8*uWt));
  return vec4(uAlb*a,a);
}
void main(){
  vec4 acc=vec4(0.);
  for(int k=0;k<4;k++){
    vec2 f=gl_FragCoord.xy+vec2((k&1)==0?-.25:.25,(k>>1)==0?-.25:.25);
    vec2 p=uOrg+vec2(f.x,uRes.y-f.y)/uS;
    acc+=uMode==0?face(p):uMode==1?slab(p):uMode==2?plate(p):shadow(p);
  }
  oc=acc*.25;
}`;

function makeGL() {
  const cv = document.createElement('canvas');
  let gl = null;
  try { gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true }); } catch { gl = null; }
  if (!gl) return null;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return null;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog); gl.disable(gl.BLEND);
  const loc = {}; const L = (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(prog, n)));
  const mk = (img) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    try {
      if (img) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); }
    } catch { gl.deleteTexture(t); return null; }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const dummy = mk(null), texs = new Map();
  return {
    cv,
    tex(img) { if (!img) return dummy; if (texs.has(img)) return texs.get(img); const t = mk(img); texs.set(img, t); return t; },
    draw(w, h, s, org, mode, u) {
      cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); gl.useProgram(prog);
      gl.uniform2f(L('uRes'), w, h); gl.uniform1f(L('uS'), s); gl.uniform2f(L('uOrg'), org[0], org[1]); gl.uniform1i(L('uMode'), mode);
      gl.uniform3fv(L('uAlb'), u.alb || [0.5, 0.5, 0.5]); gl.uniform3fv(L('uG'), u.g || [0.5, 0.5, 0.5]);
      gl.uniform4fv(L('uWin'), WIN); gl.uniform4fv(L('uCrop'), u.crop || [0, 0, 1, 1]);
      gl.uniform2fv(L('uPl'), u.pl || [PW, PH]); gl.uniform1f(L('uPic'), u.crop ? 1 : 0); gl.uniform1f(L('uSeed'), u.seed || 0); gl.uniform1f(L('uWt'), u.wt || 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, u.tex || dummy); gl.uniform1i(L('uTex'), 0);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
      return cv;
    },
    lose() { try { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); } catch { /* gone anyway */ } },
  };
}

// ---------------------------------------------------------------- a small renderer for steel, in the same room as the shader
function envCol(x, y, z, G) {
  const el = Math.asin(clamp(-y, -1, 1)), az = Math.atan2(x, z);
  const box = (a0, a1, e0, e1, s) => sm(a0 - s, a0 + s, az) * (1 - sm(a1 - s, a1 + s, az)) * sm(e0 - s, e0 + s, el) * (1 - sm(e1 - s, e1 + s, el));
  const t = sm(-0.1, 0.1, el), c = 0.17 + 0.42 * sm(0, 1.15, Math.max(el, 0)), k = 0.3 + 0.2 * sm(0, -1, Math.min(el, 0));
  let r = lerp(0.03 + G[0] * k, c * 1.04, t), g = lerp(0.03 + G[1] * k, c, t), b = lerp(0.03 + G[2] * k, c * 0.93, t);
  const a1 = 7 * box(-1.1, -0.5, 0.3, 1.0, 0.08); r += a1; g += a1 * 0.97; b += a1 * 0.9;
  const a2 = 0.5 * box(0.62, 0.95, -0.2, 0.9, 0.06); r += a2 * 0.8; g += a2 * 0.92; b += a2 * 1.1;
  const dk = 1 - 0.93 * box(0.12, 0.46, -0.3, 0.5, 0.05); r *= dk; g *= dk; b *= dk;
  const a3 = 0.8 * box(-0.3, 0.05, -0.62, -0.2, 0.05); r += a3 * 0.9; g += a3 * 0.7; b += a3 * 0.5;
  return [r, g, b];
}
const F0 = [0.72, 0.74, 0.78];
function metalPx(n0, n1, n2, G, k, out, o) {
  const rx = 2 * n2 * n0, ry = 2 * n2 * n1, rz = 2 * n2 * n2 - 1, e = envCol(rx, ry, rz, G), e2 = envCol(rx * 0.97 + 0.04, ry * 0.97, rz, G), fr = Math.pow(1 - n2, 4);
  for (let i = 0; i < 3; i++) { const f0 = F0[i] * k, c = (e[i] * 0.6 + e2[i] * 0.4) * (f0 + (1 - f0) * fr) * (0.8 + 0.2 * n2); out[o + i] = Math.round(255 * Math.pow(1 - Math.exp(-1.7 * c), 1 / 2.2)); }
}
function steel(shapes, wCss, hCss, ox, oy, R, G, dim) {
  const S = R * 2, w = Math.ceil(wCss * S), h = Math.ceil(hCss * S), zb = new Float32Array(w * h).fill(-1e9);
  const nx = new Float32Array(w * h), ny = new Float32Array(w * h), nz = new Float32Array(w * h), tg = new Uint8Array(w * h), dm = new Float32Array(w * h).fill(1);
  for (const sh of shapes) {
    if (sh.disc) {
      const R0 = sh.disc * S, cx = -ox * S, cy = -oy * S, cz = sh.z * S;
      for (let yy = Math.max(0, Math.floor(cy - R0)); yy <= Math.min(h - 1, Math.ceil(cy + R0)); yy++) for (let xx = Math.max(0, Math.floor(cx - R0)); xx <= Math.min(w - 1, Math.ceil(cx + R0)); xx++) {
        const dx = xx + 0.5 - cx, dy = yy + 0.5 - cy, d = Math.hypot(dx, dy); if (d > R0) continue; const i = yy * w + xx;
        if (cz > zb[i]) { const tl = sh.dish * (d / R0), k = d || 1; zb[i] = cz; nx[i] = (dx / k) * tl; ny[i] = (dy / k) * tl; nz[i] = Math.sqrt(1 - tl * tl); tg[i] = 1; dm[i] = sh.dm; }
      }
      continue;
    }
    const rs = sh.r * S, ri = Math.ceil(rs);
    for (const p of sh.pts) {
      const cx = (p[0] - ox) * S, cy = (p[1] - oy) * S, cz = p[2] * S;
      for (let yy = Math.max(0, Math.floor(cy) - ri); yy <= Math.min(h - 1, Math.floor(cy) + ri); yy++) {
        for (let xx = Math.max(0, Math.floor(cx) - ri); xx <= Math.min(w - 1, Math.floor(cx) + ri); xx++) {
          const dx = xx + 0.5 - cx, dy = yy + 0.5 - cy, d2 = dx * dx + dy * dy; if (d2 > rs * rs) continue;
          const q = Math.sqrt(rs * rs - d2), zz = cz + q, i = yy * w + xx;
          if (zz > zb[i]) { zb[i] = zz; nx[i] = dx / rs; ny[i] = dy / rs; nz[i] = q / rs; tg[i] = 1; dm[i] = sh.dm || 1; }
        }
      }
    }
  }
  const dF = new ImageData(w, h), px = [0, 0, 0];
  for (let i = 0; i < w * h; i++) {
    if (!tg[i]) continue;
    metalPx(nx[i], ny[i], nz[i], G, 1, px, 0); const o = i * 4;
    const k = dim * dm[i]; dF.data[o] = Math.min(255, px[0] * k); dF.data[o + 1] = Math.min(255, px[1] * k); dF.data[o + 2] = Math.min(255, px[2] * k); dF.data[o + 3] = 255;
  }
  const a = canvasOf(w, h); a.getContext('2d').putImageData(dF, 0, 0);
  const b = canvasOf(wCss * R, hCss * R), c = b.getContext('2d'); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(a, 0, 0, b.width, b.height);
  return b;
}
const arcPts = (cx, cy, r, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); o.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0]); } return o; };
const densify = (pts, step) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), k = Math.max(1, Math.ceil(l / step)); for (let j = 0; j < k; j++) { const t = j / k; o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]); } } o.push(pts[pts.length - 1]); return o; };
const ringAt = (r, n) => { const o = []; for (let i = 0; i < n; i++) { const t = (i / n) * TAU; o.push([r * Math.cos(t), r * Math.sin(t), 0]); } o.push(o[0]); return o; };

function wheelFrame(f, s, G) {
  const phi = (f / WHF) * WHP, shapes = [{ disc: 27.5, z: -2.5, dish: 0.3, dm: 0.5 }, { pts: densify(ringAt(31.2, 150), 0.4), r: 4.8, dm: 1.32 }, { pts: densify(ringAt(24.6, 120), 0.4), r: 2.6, dm: 0.72 }, { pts: [[0, 0, 0]], r: 9.5, dm: 0.8 }, { pts: [[0, 0, 7.5]], r: 4.8, dm: 1.1 }];
  for (let k = 0; k < 8; k++) { const a = phi + k * WHP; shapes.push({ pts: densify([[8 * Math.cos(a), 8 * Math.sin(a), 0], [26 * Math.cos(a), 26 * Math.sin(a), 0]], 0.35), r: 3, dm: 0.78 }); }
  return steel(shapes, 80, 80, -40, -40, s, G, 0.7);
}
function linkFrame(type, f, ell, s, G) {
  const rho = RHO, hl = Math.max(0, (ell - 2 * rho) / 2), phi = (f / 24) * Math.PI, ca = Math.cos(phi), sa = Math.sin(phi);
  const cl = [[-hl, -rho, 0], [hl, -rho, 0]].concat(arcPts(hl, 0, rho, -Math.PI / 2, Math.PI / 2, 14).slice(1), [[hl, rho, 0], [-hl, rho, 0]], arcPts(-hl, 0, rho, Math.PI / 2, Math.PI * 1.5, 14).slice(1));
  const pts = densify(cl, 0.3).map((p) => { const x = type ? p[0] : p[0], y = type ? 0 : p[1], z = type ? p[1] : 0; return [x * ca - y * sa, x * sa + y * ca, z]; });
  const B = ell / 2 + rho + 3.5;
  return steel([{ pts, r: 2.3 }], B * 2, B * 2, -B, -B, s, G, 0.62);
}
function headFrame(dir, s, G) {
  const w = Math.ceil(22 * s), h = Math.ceil(32 * s), cv = canvasOf(w, h), cx = cv.getContext('2d'), id = cx.createImageData(w, h), px = [0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let i = 0; i < 9; i++) {
        const xl = dir > 0 ? -12 + (x + ((i % 3) + 0.5) / 3) / s : 10 - (x + ((i % 3) + 0.5) / 3) / s, yy = (y + (((i / 3) | 0) + 0.5) / 3) / s - 16;
        let n0 = 0, n1 = 0, n2 = 0, k = 1, hit = false;
        if (xl < 0) { if (Math.abs(yy) < 4.2) { const t = yy / 4.2; n1 = t; n2 = Math.sqrt(1 - t * t); hit = true; k = 0.7; } }
        else if (xl < 2.5) { if (Math.abs(yy) < 14.5) { const t = yy / 14.5; n1 = t; n2 = Math.sqrt(1 - t * t); hit = true; } }
        else { const xx = (xl - 2.5) / 5.5, rad = 1 - xx * xx - (yy / 14.5) * (yy / 14.5); if (xx <= 1 && rad > 0) { const z = 14.5 * Math.sqrt(rad), nl = Math.hypot((xl - 2.5) / 30.25, yy / 210.25, z / 210.25); n0 = (xl - 2.5) / 30.25 / nl; n1 = yy / 210.25 / nl; n2 = z / 210.25 / nl; hit = true; } }
        if (!hit) continue;
        metalPx(n0 * dir, n1, n2, G, 1.1 * k, px, 0); r += px[0]; g += px[1]; b += px[2]; a++;
      }
      if (!a) continue; const o = (y * w + x) * 4; id.data[o] = r / a; id.data[o + 1] = g / a; id.data[o + 2] = b / a; id.data[o + 3] = (a / 9) * 255;
    }
  }
  cx.putImageData(id, 0, 0); return cv;
}
function railSprite(W, s, G) {
  const w = Math.ceil(W * s), h = Math.ceil((RH + 44) * s), cv = canvasOf(w, h), cx = cv.getContext('2d'), id = cx.createImageData(w, h), px = [0, 0, 0], row = new Float32Array(w);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let y = 0; y < h; y++) {
    const yd = (y + 0.5) / s; let acc = 0;
    for (let x = 0; x < w; x++) { acc = acc * 0.985 + (rnd() - 0.5) * 0.2; row[x] = acc; }
    let n1 = 0, n2 = 1, mul = 1, a = 255, pad = false;
    if (yd < 8) { const th = lerp(-1.3, 0.5, yd / 8); n1 = Math.sin(th); n2 = Math.cos(th); mul = (1 - 0.35 * sm(6.4, 8, yd)) * (0.55 + 0.45 * sm(0, 1.6, yd)); }
    else if (yd < 14) { mul = 0.7 + 0.3 * sm(8, 9.2, yd) * (1 - sm(12.8, 14, yd)); }
    else if (yd < RH) { const th = lerp(-0.6, 1.3, (yd - 14) / 8); n1 = Math.sin(th); n2 = Math.cos(th); mul = 0.8 + 0.2 * sm(14, 15, yd); }
    else { a = 0; }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4, xd = x / s;
      if (a) { metalPx(0, n1, n2, G, 1.05, px, 0); const v = (1 + row[x] * 0.22) * mul; id.data[o] = clamp(px[0] * v, 0, 255); id.data[o + 1] = clamp(px[1] * v, 0, 255); id.data[o + 2] = clamp(px[2] * v, 0, 255); id.data[o + 3] = 255; }
      else {
        { const t = (yd - RH) / 16; const al = 0.26 * Math.pow(Math.max(0, 1 - t), 2); id.data[o] = G[0] ** (1 / 2.2) * 255 * 0.3; id.data[o + 1] = G[1] ** (1 / 2.2) * 255 * 0.34; id.data[o + 2] = G[2] ** (1 / 2.2) * 255 * 0.4; id.data[o + 3] = al * 255; }
      }
    }
  }
  cx.putImageData(id, 0, 0); return cv;
}

function bracketSprite(s, G, gc) {
  const SW = 80, SH = 62, OX = -34, OY = -4, w = Math.ceil(SW * s), h = Math.ceil(SH * s), cv = canvasOf(w, h), cx = cv.getContext('2d'), id = cx.createImageData(w, h), px = [0, 0, 0];
  const poly = [[-12.5, 5, 0], [12.5, 5, 0], [7, 35, 0], [-7, 35, 0]];
  const pn = poly.map((a, i) => { const b = poly[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [dy / l, -dx / l]; });
  const sdBody = (x, y) => {
    const qx = Math.abs(x) - 21 + 1.6, qy = Math.abs(y - 2.7) - 3.4 + 1.6, dc = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 1.6;
    let dg = -1e9; for (let i = 0; i < 4; i++) dg = Math.max(dg, pn[i][0] * (x - poly[i][0]) + pn[i][1] * (y - poly[i][1]));
    const k = 1.4; return -k * Math.log(Math.exp(-dc / k) + Math.exp(-dg / k));
  };
  const BX = 0, BY = 19.5, hash = (a, b) => { const t = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return t - Math.floor(t); };
  const sc = gc.map((v) => v * 0.3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let i = 0; i < 4; i++) {
      const X = (x + ((i & 1) + 0.5) / 2) / s + OX, Y = (y + ((i >> 1) + 0.5) / 2) / s + OY, d = sdBody(X, Y);
      if (d < 0) {
        const bd = Math.hypot(X - BX, Y - BY);
        let n0 = 0, n1 = 0, n2 = 1, k = 0.9, mul = 0.5;
        if (bd < 5.6) { mul = 0.9; k = 1.1; if (bd > 4.3) { n0 = ((X - BX) / bd) * 0.55; n1 = ((Y - BY) / bd) * 0.55; n2 = Math.sqrt(1 - 0.3); mul = 0.7; } else { n0 = ((X - BX) / 4.3) * 0.95; n1 = ((Y - BY) / 4.3) * 0.95; n2 = Math.sqrt(Math.max(0.02, 1 - n0 * n0 - n1 * n1)); } }
        else {
          const e = 0.35, gx = sdBody(X + e, Y) - sdBody(X - e, Y), gy = sdBody(X, Y + e) - sdBody(X, Y - e), gl = Math.hypot(gx, gy) || 1, t = 1 - clamp(-d / 2.4, 0, 1), tl = t * 0.92;
          n0 = (gx / gl) * tl; n1 = (gy / gl) * tl; n2 = Math.sqrt(1 - tl * tl);
          mul = 0.5 * (1 + (hash(Math.floor(X * 3.1), Math.floor(Y * 3.1)) - 0.5) * 0.2) * (0.86 + 0.14 * sm(-1.4, -3, d) + 0.1 * (1 - t));
        }
        metalPx(n0, n1, n2, G, k, px, 0); r += px[0] * mul; g += px[1] * mul; b += px[2] * mul; a += 1;
      } else {
        const ds = sdBody(X - 8, Y - 7), al = 0.4 * (1 - sm(-2, 11, ds)); if (al > 0) { r += sc[0] * al; g += sc[1] * al; b += sc[2] * al; a += al; }
      }
    }
    const o = (y * w + x) * 4; if (a > 0) { id.data[o] = clamp(r / a, 0, 255); id.data[o + 1] = clamp(g / a, 0, 255); id.data[o + 2] = clamp(b / a, 0, 255); }
    id.data[o + 3] = clamp((a / 4) * 255, 0, 255);
  }
  cx.putImageData(id, 0, 0); return cv;
}

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  const P = 'mt-shunt__';
  const q = (c) => root.querySelector('.' + P + c);
  const back = q('back'), ul = q('train'), live = q('live'), srcImg = root.querySelector('img[data-image="image"]');
  if (!back || !ul) return { update() {}, destroy() {} };
  let fadeT = null, fadeB = null, bkc = null;
  const bctx = back.getContext('2d'), btns = Array.from(root.querySelectorAll('.' + P + 'btn'));
  const origNodes = Array.from(ul.childNodes);
  const probe = document.createElement('span'); probe.className = P + 'probe'; root.appendChild(probe);
  const reduceMq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let o = { list: '', colours: '', slack: 22, weight: 55, size: 100, ...options };
  const ls = []; const on = (t, ev, fn, op) => { t.addEventListener(ev, fn, op); ls.push([t, ev, fn, op]); };
  const gx = makeGL();
  if (!gx) root.dataset.gl = '0';

  let alive = true, raf = 0, last = 0, acc = 0, tNow = 0, visible = true, reduced = !!reduceMq.matches, pumpRaf = 0, gen = 0, tasks = [];
  let W = 0, H = 0, u = 1, R = 1, oy = 0, K = 1, sig = '', lastSize = '';
  let items = [], N = 0, enamel = [], gcol = [199, 216, 218], G = [0.5, 0.6, 0.62], first = null;
  const S = { faces: [], shadow: null, rail: null, wheel: null, links: [[], []], headL: null, headR: null, slab: null, btn: null, ell: 0 };
  const pics = new Map(); const DT = 1 / 480;
  let X = new Float64Array(0), V = new Float64Array(0), F = new Float64Array(0), CP = new Float64Array(0), CH = new Float64Array(0);
  let m = 1.6, SL = 22, kGoal = 0, kRest = 0, engine = null, grab = null, stopUp = false, phase = 2, tHit = 0, tPost = -1, postT = 1, CW = 0, isRest = true, chainQuiet = 0, blockClick = false;
  let KB = 1600, KBW = 1600, CB = 20, CBW = 30, KH = 12000, KC = 6400, CC = 60, CT = 14;
  const AE = 1500, AC = 200, KV = 2.6, KDR = 420;
  const cache = new Map();


  const readColours = () => {
    gcol = rgbOf(getComputedStyle(probe).color, gcol); G = [lin(gcol[0]), lin(gcol[1]), lin(gcol[2])];
    const toks = String(o.colours || '').split(/[,;\s]+/).filter(Boolean).slice(0, 5).map((t) => rgbOf(t, null)).filter(Boolean);
    enamel = toks.length ? toks : COLOURS.map((c) => rgbOf(c, [200, 60, 40]));
  };
  const getPic = (url) => {
    if (!url) return null; let p = pics.get(url); if (p) return p;
    p = { url, img: new Image(), ok: false }; p.img.crossOrigin = 'anonymous'; p.img.decoding = 'async';
    p.img.onload = () => { p.ok = true; if (alive) queue(() => items.forEach((it, i) => { if (it.picUrl === url) drawFace(i); }), 'pic'); };
    p.img.src = url; pics.set(url, p); return p;
  };
  const picOf = (it) => { if (it.picUrl) { const p = getPic(it.picUrl); return p && p.ok ? p.img : null; } return srcImg && srcImg.complete && srcImg.naturalWidth ? srcImg : null; };
  const colOf = (i) => enamel[i % enamel.length];
  const hex = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  const inkOf = (c) => (lum(c) > 0.3 ? '#17130F' : '#F4EEDE');

  function buildItems() {
    const list = parseList(o.list), use = list.length ? list : parseList(SAMPLE);
    ul.textContent = ''; items = [];
    use.forEach((r, i) => {
      const li = document.createElement('li'); li.className = P + 'panel'; li.dataset.i = String(i);
      const hl = document.createElement('canvas'), hr = document.createElement('canvas'), face = document.createElement('canvas');
      hl.className = hr.className = P + 'head'; hl.dataset.s = 'l'; hr.dataset.s = 'r'; face.className = P + 'face';
      [hl, hr, face].forEach((c) => c.setAttribute('aria-hidden', 'true'));
      const a = document.createElement('a'); a.className = P + 'link'; a.draggable = false; a.setAttribute('href', safeHref(r.link || '#' + r.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')));
      const n = document.createElement('span'); n.className = P + 'name'; n.textContent = r.name; a.appendChild(n);
      if (r.tag) { const t = document.createElement('span'); t.className = P + 'tag'; t.textContent = r.tag; a.appendChild(t); }
      li.append(hl, hr, face, a); ul.appendChild(li);
      items.push({ ...r, li, hl, hr, face, a, picUrl: picUrl(r.pic), tx: null, hlT: '', hrT: '' });
      if (r.pic) getPic(picUrl(r.pic));
    });
    N = items.length; if (kGoal >= N) kGoal = N - 1; if (kRest >= N) kRest = N - 1;
    paintColours();
  }
  function paintColours() {
    items.forEach((it, i) => { const c = colOf(i); it.li.style.setProperty('--c', hex(c)); it.li.style.setProperty('--ink', inkOf(c)); });
    const c0 = colOf(0); root.style.setProperty('--c0', hex(c0)); root.style.setProperty('--bink', inkOf(c0));
  }
  const meas = document.createElement('span'); meas.className = P + 'probe'; meas.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-family:"Saira",sans-serif;font-size:100px;width:auto;height:auto;overflow:visible'; root.appendChild(meas);
  const wid = (t, wt, ls) => { meas.style.fontWeight = wt; meas.style.letterSpacing = ls; meas.style.textTransform = wt === '800' ? 'uppercase' : 'none'; meas.textContent = t; return meas.offsetWidth / 100; };
  function fit() {
    let sg = '', one = 60, most = 13, two = 36;
    items.forEach((it) => {
      const em = wid(it.name, '800', '.005em') * 1.02, tw = it.tag ? wid(it.tag, '600', '0') * 17 : 0, avail = 282 - (tw ? tw + 12 : 0);
      const word = Math.max(...it.name.split(/\s+/).map((x) => wid(x, '800', '.005em') * 1.02), 0.1), cap = Math.min(60, avail / Math.max(0.1, em));
      one = Math.min(one, cap); most = Math.max(most, cap); two = Math.min(two, avail / word, (1.7 * avail) / Math.max(0.1, em)); sg += Math.round(em * 100) + ',';
    });
    one = clamp(one, 13, 60); two = clamp(two, 13, 36);
    const wrap = one < 0.6 * most && two > one * 1.15, fs = wrap ? two : one;
    root.dataset.wrap = wrap ? '2' : ''; if (!wrap) delete root.dataset.wrap;
    items.forEach((it) => it.li.style.setProperty('--fs', fs.toFixed(2)));
    return sg + (wrap ? 'w' : '');
  }


  function queue(fn, key) { tasks.push([gen, fn, key]); if (!pumpRaf) pumpRaf = requestAnimationFrame(pump); }
  function pump() {
    pumpRaf = 0; if (!alive) return; const t0 = performance.now();
    while (tasks.length && performance.now() - t0 < 7) { const [g, fn] = tasks.shift(); if (g === gen) fn(); }
    if (!raf) drawNow(); if (tasks.length) pumpRaf = requestAnimationFrame(pump);
  }
  function cropFor(i, img) {
    const it = items[i]; if (!img) return null;
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!iw || !ih) return null;
    const wa = WIN[2] / WIN[3]; let c = [0.5, 0.5, 1];
    if (it.picUrl) { const f = FOCUS[/^[\w-]+$/.test(it.pic) ? it.pic : '']; if (f) c = [f[0], f[1], 1]; } else if (items.length > 1 || i) c = CUTS[i % CUTS.length];
    const z = c[2]; let vw, vh; if (iw / ih > wa) { vh = 1 / z; vw = (vh * ih * wa) / iw; } else { vw = 1 / z; vh = (vw * iw) / (wa * ih); }
    return [clamp(c[0] - vw / 2, 0, 1 - vw), clamp(c[1] - vh / 2, 0, 1 - vh), vw, vh];
  }
  function drawFace(i) {
    const it = items[i]; if (!it || !gx || !W) return;
    const s = u * R, w = Math.ceil(FW * s), h = Math.ceil(FH * s), img = picOf(it), crop = cropFor(i, img); let tex = null;
    if (img && crop) { tex = gx.tex(img); if (!tex) { tex = null; } }
    const c = colOf(i), cv = gx.draw(w, h, w / FW, [-FX, -FY], 0, { alb: [lin(c[0]), lin(c[1]), lin(c[2])], g: G, crop: tex ? crop : null, tex, seed: i * 7.3 + 1.7, wt: clamp(o.weight, 0, 100) / 100 });
    it.face.width = w; it.face.height = h; const x = it.face.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(cv, 0, 0); it.li.dataset.ready = '1';
  }
  function drawHeads() {
    if (!S.headL) return;
    items.forEach((it) => [[it.hl, S.headL], [it.hr, S.headR]].forEach(([cv, src]) => { cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); }));
  }
  function buildAll() {
    gen++; tasks = []; if (!gx || !W) { drawNow(); return; }
    const s = u * R, order = items.map((_, i) => i).sort((a, b) => Math.abs(a - kRest) - Math.abs(b - kRest));
    order.forEach((i) => queue(() => drawFace(i)));
    queue(() => {
      const c = rgbOf(`rgb(${gcol.map((v) => v * 0.34 | 0)})`, [40, 50, 56]), w = Math.ceil(SHW * s * 0.5), h = Math.ceil(SHH * s * 0.5);
      const cv = gx.draw(w, h, (w / SHW), [-SHX, -SHY], 3, { alb: [c[0] / 255, c[1] / 255, c[2] / 255], pl: [PW, PH], wt: clamp(o.weight, 0, 100) / 100 });
      const t = canvasOf(w, h); t.getContext('2d').drawImage(cv, 0, 0); S.shadow = t;
    });
    queue(() => { const w = Math.ceil(btnPx() * R * 1.154); const c = colOf(0), cv = gx.draw(w, w, (w / (BTN * 1.154)), [-BTN * 0.077, -BTN * 0.077], 2, { alb: [lin(c[0]), lin(c[1]), lin(c[2])], g: G, pl: [BTN, BTN], seed: 3 }); const t = canvasOf(w, w); t.getContext('2d').drawImage(cv, 0, 0); S.btn = t; btns.forEach((b) => { const cc = b.querySelector('canvas'); cc.width = w; cc.height = w; cc.getContext('2d').drawImage(t, 0, 0); }); });
    queue(() => { const w = Math.ceil(SLAB_W * s), h = Math.ceil(SLAB_H * s), cv = gx.draw(w, h, w / SLAB_W, [0, 0], 1, { g: G }); const t = canvasOf(w, h); t.getContext('2d').drawImage(cv, 0, 0); S.slab = t; });
    queue(() => { S.rail = railSprite(W / u + 2, s, G); });
    queue(() => { S.bracket = bracketSprite(s, G, gcol); });
    queue(() => { const side = Math.ceil(100 * s), t = canvasOf(side, side), x = t.getContext('2d'), g = x.createRadialGradient(side / 2, side / 2, 0, side / 2, side / 2, side / 2); const c = gcol.map((v) => v * 0.3 | 0).join(); g.addColorStop(0, `rgba(${c},.6)`); g.addColorStop(0.5, `rgba(${c},.5)`); g.addColorStop(1, `rgba(${c},0)`); x.fillStyle = g; x.fillRect(0, 0, side, side); S.wsh = t; });
    queue(() => { S.headL = headFrame(-1, s, G); S.headR = headFrame(1, s, G); drawHeads(); });
    const side = Math.ceil(80 * s); S.wheel = { cv: canvasOf(side * WHF, side), side };
    for (let f = 0; f < WHF; f++) queue(() => { S.wheel.cv.getContext('2d').drawImage(wheelFrame(f, s, G), f * side, 0, side, side); });
    buildLinks(s);
  }
  function buildLinks(s) {
    S.ell = (GC - 20 + SL) / 3; S.links = [[], []]; const ell = S.ell, gn = gen;
    for (let t = 0; t < 2; t++) for (let f = 0; f < 24; f++) queue(() => { if (gn === gen) S.links[t][f] = linkFrame(t, f, ell, s, G); });
  }
  const btnPx = () => Math.max(44, BTN * u);


  let pitch = PITCH; const slot = (i, k) => M + (i - k) * pitch;
  function setStiff() {
    m = 0.6 + (clamp(o.weight, 0, 100) / 100) * 2.4; SL = clamp(+o.slack || 0, 0, 44); pitch = PITCH + SL * 0.35;
    KB = 1000 * m; KBW = 1000 * m; CB = 1.2 * m * Math.sqrt(500); CBW = 1.2 * m * Math.sqrt(1000); KH = 8 * KB; KC = 4000 * m; CC = 40 * m;
  }
  function alloc() { X = new Float64Array(N); V = new Float64Array(N); F = new Float64Array(N); CP = new Float64Array(N); CH = new Float64Array(Math.max(1, N) * 8); }
  function placeRest(k) { for (let i = 0; i < N; i++) { X[i] = slot(i, k); V[i] = 0; } kRest = kGoal = k; CW = 0; CP.fill(0); initChains(); }
  function initChains() {
    for (let i = 0; i < N - 1; i++) {
      const a = X[i] + PW + 10, b = X[i + 1] - 10, o8 = i * 8;
      for (let j = 0; j < 2; j++) { const t = (j + 1) / 3; CH[o8 + j * 2] = CH[o8 + 4 + j * 2] = lerp(a, b, t); CH[o8 + j * 2 + 1] = CH[o8 + 5 + j * 2] = EYE_Y + 8; }
    }
    for (let n = 0; n < 700; n++) for (let i = 0; i < N - 1; i++) chainStep(i);
  }
  function chainStep(i) {
    const o8 = i * 8, ax = X[i] + PW + 10, bx = X[i + 1] - 10, L = Math.max(5, (GC - 20 + SL) / 3), gy = 2800 * DT * DT;
    for (let k = 0; k < 2; k++) { const ix = o8 + k * 2, iy = ix + 1, x = CH[ix], y = CH[iy]; CH[ix] = x + (x - CH[o8 + 4 + k * 2]) * 0.988; CH[iy] = y + (y - CH[o8 + 5 + k * 2]) * 0.988 + gy; CH[o8 + 4 + k * 2] = x; CH[o8 + 5 + k * 2] = y; }
    for (let it = 0; it < 7; it++) {
      let dx = CH[o8] - ax, dy = CH[o8 + 1] - EYE_Y, d = Math.hypot(dx, dy) || 1, f = (d - L) / d; CH[o8] -= dx * f; CH[o8 + 1] -= dy * f;
      dx = CH[o8 + 2] - CH[o8]; dy = CH[o8 + 3] - CH[o8 + 1]; d = Math.hypot(dx, dy) || 1; f = ((d - L) / d) * 0.5; CH[o8] += dx * f; CH[o8 + 1] += dy * f; CH[o8 + 2] -= dx * f; CH[o8 + 3] -= dy * f;
      dx = bx - CH[o8 + 2]; dy = EYE_Y - CH[o8 + 3]; d = Math.hypot(dx, dy) || 1; f = (d - L) / d; CH[o8 + 2] += dx * f; CH[o8 + 3] += dy * f;
    }
  }
  function sk() { let s = 0; for (let i = 0; i < N; i++) s += (slot(i, 0) - X[i]) / pitch; return s / N; }
  function physics() {
    F.fill(0);
    for (let i = 0; i < N - 1; i++) {
      const gap = X[i + 1] - X[i] - PW, rv = V[i + 1] - V[i], c = GC - gap;
      if (c > 0) { CP[i] = c; let f = KB * c - CB * rv; if (c > CT) f += KH * (c - CT); if (f > 0) { F[i] -= f; F[i + 1] += f; } }
      else { CP[i] = 0; const ex = gap - (GC + SL); if (ex > 0) { const T = KC * ex + CC * rv; if (T > 0) { F[i] += T; F[i + 1] -= T; } } }
    }
    CW = 0; if (stopUp) { const c = M - X[0]; if (c > 0) { CW = c; let f = KBW * c - CBW * V[0]; if (c > CT) f += KH * (c - CT); if (f > 0) F[0] += f; } }
    if (phase === 0) for (let i = 0; i < N; i++) F[i] += m * AE;
    let vm = 0; for (let i = 0; i < N; i++) { vm += V[i]; if (phase) F[i] -= m * AC * Math.tanh(V[i] / 10) + KV * V[i]; } vm /= N;
    const dragging = grab && grab.moved && !reduced;
    if (!dragging && !engine && !stopUp) {
      const s = sk(), over = Math.max(0, -s, s - (N - 1)), kt = clamp(Math.round(s - (vm * 0.25) / pitch), 0, N - 1), gate = Math.max(sm(600, 120, Math.abs(vm)), sm(0.02, 0.4, over));
      for (let i = 0; i < N; i++) F[i] += gate * m * (170 * (slot(i, kt) - X[i]) - 23 * V[i]);
      kRest = kt;
    }
    if (dragging) { const g = grab.i; F[g] += KDR * (grab.tx - X[g]) - 2 * 0.9 * Math.sqrt(KDR * m) * V[g]; }
    if (engine) {
      const l = engine.leader, err = slot(l, engine.k) - X[l], vd = Math.sign(err) * Math.min(1500, Math.sqrt(2 * 3000 * Math.abs(err) * 0.7)), mt = m * N, f = clamp(14 * mt * (vd - V[l]), -mt * 3000, mt * 3000);
      F[l] += f; { const g = sm(260, 50, Math.abs(err)); if (g > 0) for (let i = 0; i < N; i++) if (i !== l) F[i] += g * m * (70 * (slot(i, engine.k) - X[i]) - 8 * V[i]); }
      if (Math.abs(err) < 1.5 && Math.abs(V[l]) < 160) { engine = null; }
    }
    for (let i = 0; i < N; i++) { V[i] = clamp(V[i] + (F[i] / m) * DT, -3200, 3200); X[i] += V[i] * DT; }
    let cq = 0; for (let i = 0; i < N - 1; i++) { const o8 = i * 8; chainStep(i); cq += Math.abs(CH[o8] - CH[o8 + 4]) + Math.abs(CH[o8 + 1] - CH[o8 + 5]) + Math.abs(CH[o8 + 2] - CH[o8 + 6]) + Math.abs(CH[o8 + 3] - CH[o8 + 7]); }
    chainQuiet = cq / Math.max(1, N - 1);
    tNow += DT;
    if (phase === 0 && X[0] <= M + 1) { phase = 1; tHit = tNow; }
    if (stopUp && phase === 1 && tNow - tHit > 0.45 && tPost < 0) tPost = tNow;
    if (tPost >= 0) { postT = clamp((tNow - tPost) / 0.32, 0, 1); if (postT >= 1) stopUp = false; else if (postT > 0.15) stopUp = false; }
  }
  function settled() {
    if (grab && grab.moved && !reduced) return false; if (engine || stopUp || postT < 1) return false;
    let e = 0, v = 0; const kt = kRest; for (let i = 0; i < N; i++) { e = Math.max(e, Math.abs(slot(i, kt) - X[i])); v = Math.max(v, Math.abs(V[i])); }
    if (e < 0.3 && v < 9) { for (let i = 0; i < N; i++) { X[i] = slot(i, kt); V[i] = 0; } CP.fill(0); CW = 0; return true; }
    return false;
  }


  function drawNow() { if (!alive || !W) return; draw(); }
  function draw() {
    const s = u * R, ty = oy + TOP * u; let n0 = 0;
    bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.clearRect(0, 0, back.width, back.height);
    bctx.setTransform(s, 0, 0, s, 0, R * oy);
    const snap = (x) => Math.round(x * s) / s, vis = (x) => x * u > -(PW + 160) * u && x * u < W + 120 * u;
    if (S.shadow) for (let i = 0; i < N; i++) if (vis(X[i])) bctx.drawImage(S.shadow, snap(X[i]) - SHX, TOP - SHY, SHW, SHH);
    if (S.wsh) for (let i = 0; i < N; i++) if (vis(X[i])) for (const wx of [74, PW - 74]) bctx.drawImage(S.wsh, snap(X[i] + wx + 6 - 50), TOP + WCY + 4 + 7 - 50, 100, 100);
    if (fadeT) { bctx.save(); bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.globalCompositeOperation = 'destination-out'; bctx.fillStyle = fadeT; bctx.fillRect(0, 0, back.width, 60 * R); bctx.fillStyle = fadeB; bctx.fillRect(0, back.height - 60 * R, back.width, 60 * R); bctx.restore(); }
    if (S.rail) bctx.drawImage(S.rail, 0, 0, S.rail.width, S.rail.height, 0, RT, S.rail.width / s, S.rail.height / s);
    if (S.bracket && bkc !== null) {
      const keep = (btnPx() + 6) / u + 24, hi = W / u + 40;
      for (let x = bkc + 105 + Math.ceil((-40 - bkc - 105) / 210) * 210; x < hi; x += 210) if (Math.abs(x - bkc) >= keep) bctx.drawImage(S.bracket, snap(x - 34), RT + RH - 4, 80, 62);
    }
    for (let i = 0; i < N; i++) {
      if (!vis(X[i])) continue;
      for (const wx of [74, PW - 74]) {
        const cx = X[i] + wx, g = bctx.createRadialGradient(cx, RT + 0.5, 0, cx, RT + 0.5, 20);
        g.addColorStop(0, 'rgba(8,12,16,.55)'); g.addColorStop(1, 'rgba(8,12,16,0)'); bctx.save(); bctx.translate(0, RT + 0.5); bctx.scale(1, 0.16); bctx.translate(0, -RT - 0.5); bctx.fillStyle = g; bctx.fillRect(cx - 20, RT - 8, 40, 20); bctx.restore();
        if (S.wheel) { const th = X[i] / WR, f = Math.round((((th % WHP) + WHP) % WHP) / WHP * WHF) % WHF; bctx.drawImage(S.wheel.cv, f * S.wheel.side, 0, S.wheel.side, S.wheel.side, snap(cx - 40), TOP + WCY - 35, 80, 80); }
      }
    }
    if (S.links[0].length === 24 && S.links[1].length === 24) {
      const B = S.ell / 2 + RHO + 3.5;
      for (let i = 0; i < N - 1; i++) {
        if (!vis(X[i])) continue; const o8 = i * 8, ax = X[i] + PW + 10, bx = X[i + 1] - 10, pts = [[ax, EYE_Y], [CH[o8], CH[o8 + 1]], [CH[o8 + 2], CH[o8 + 3]], [bx, EYE_Y]];
        for (let j = 0; j < 3; j++) { const a = pts[j], b = pts[j + 1]; let ang = Math.atan2(b[1] - a[1], b[0] - a[0]); ang = ((ang % Math.PI) + Math.PI) % Math.PI; const f = Math.round((ang / Math.PI) * 24) % 24; bctx.drawImage(S.links[j % 2][f], snap((a[0] + b[0]) / 2 - B), TOP + (a[1] + b[1]) / 2 - B, B * 2, B * 2); }
      }
    }
    if (postT < 1 && S.slab && S.headR) {
      const sh = -ease(postT) * 190, xf = M - 31, xo = xf - 8, hx = xo - 12 + sh - CW / 2, y0 = TOP + 336;
      bctx.drawImage(S.slab, xo - 8 - SLAB_W + sh, y0 - 24, SLAB_W, SLAB_H); bctx.drawImage(S.headR, snap(hx), y0 - 16, 22, 32);
    }
    for (let i = 0; i < N; i++) {
      const it = items[i], x = X[i], tx = Math.round(x * u * R) / R, cut = (x + 36) * u < 0 || (x + PW - 30) * u > W ? '1' : ''; n0++;
      if (it.cut !== cut) { it.cut = cut; if (cut) it.li.dataset.cut = '1'; else delete it.li.dataset.cut; }
      if (it.tx !== tx) { it.tx = tx; it.li.style.transform = `translate3d(${tx}px,${ty}px,0)`; }
      const cl = i ? CP[i - 1] : CW, cr = i < N - 1 ? CP[i] : 0, a = `translate3d(${(Math.min(7, cl / 2) * u).toFixed(2)}px,0,0)`, b = `translate3d(${(-Math.min(7, cr / 2) * u).toFixed(2)}px,0,0)`;
      if (it.hlT !== a) { it.hlT = a; it.hl.style.transform = a; } if (it.hrT !== b) { it.hrT = b; it.hr.style.transform = b; }
    }
  }
  const ease = (t) => 1 - Math.pow(1 - t, 3);


  function frame(now) {
    raf = 0; if (!alive || !W) return;
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 1 / 60; last = now; acc += dt; let n = 0;
    while (acc >= DT && n < 16) { physics(); acc -= DT; n++; }
    if (n === 16) acc = 0;
    draw();
    if (settled() && chainQuiet < 0.06) { rest(); return; }
    if (visible) raf = requestAnimationFrame(frame); else last = 0;
  }
  function wake() { if (!alive || reduced || raf || !W) return; isRest = false; last = 0; acc = 0; raf = requestAnimationFrame(frame); }
  function rest() {
    last = 0; isRest = true; kGoal = kRest; draw(); announce();
  }
  function announce() {
    items.forEach((it, i) => { if (i === kRest) it.a.setAttribute('aria-current', 'true'); else it.a.removeAttribute('aria-current'); });
    if (live && items[kRest]) live.textContent = `${items[kRest].name}, ${kRest + 1} of ${N}`;
    btns.forEach((b) => b.setAttribute('aria-disabled', String((b.dataset.dir === '-1' && kRest <= 0) || (b.dataset.dir === '1' && kRest >= N - 1))));
  }
  function enter() {
    const x0 = (W / u) * 0.62, D = x0 - M, vi = 520, V0 = Math.sqrt(vi * vi + 2 * AE * D);
    for (let i = 0; i < N; i++) { X[i] = x0 + i * pitch; V[i] = -V0; } kRest = kGoal = 0; engine = null; grab = null; phase = 0; stopUp = true; postT = 0; tPost = -1; CW = 0; CP.fill(0); initChains(); tNow = 0;
    draw(); wake();
  }
  function jump(k) { placeRest(clamp(k, 0, N - 1)); stopUp = false; postT = 1; phase = 2; draw(); announce(); }
  function go(kn) {
    kn = clamp(kn, 0, N - 1);
    if (reduced) { jump(kn); return; }
    if (stopUp) return;
    const cur = sk();
    if (Math.abs(kn - cur) < 0.05 && !engine) { bump(kn <= 0 ? -1 : 1); return; }
    engine = { k: kn, leader: kn > cur ? N - 1 : 0 }; kGoal = kn; grab = null; wake();
  }
  function bump(dir) { if (N < 2 || stopUp) return; const l = dir > 0 ? N - 1 : 0; V[l] += dir > 0 ? -260 : 260; wake(); }


  const whereX = (e) => { const r = root.getBoundingClientRect(); K = r.width / (root.offsetWidth || 1) || 1; return e.clientX / K; };
  on(root, 'pointerdown', (e) => {
    blockClick = false; if (e.button > 0 || e.target.closest('button')) return; const li = e.target.closest('.' + P + 'panel'); if (!li || !ul.contains(li) || stopUp) return;
    const i = +li.dataset.i; grab = { i, id: e.pointerId, sx: whereX(e), x0: X[i], tx: X[i], moved: false, type: e.pointerType }; engine = null;
  });
  on(root, 'pointermove', (e) => {
    if (!grab || grab.id !== e.pointerId) return; const dx = whereX(e) - grab.sx;
    if (!grab.moved && Math.abs(dx) > 6) { grab.moved = true; blockClick = true; try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } root.dataset.grab = '1'; wake(); }
    if (grab.moved) { grab.tx = grab.x0 + dx / u; grab.dx = dx; if (!reduced) wake(); }
  });
  const release = (e) => {
    if (!grab || (e && grab.id !== e.pointerId)) return; const g = grab; grab = null; delete root.dataset.grab;
    if (g.moved) { if (reduced && Math.abs(g.dx || 0) > 40) go(kGoal + (g.dx < 0 ? 1 : -1)); wake(); }
  };
  on(root, 'scroll', () => { if (root.scrollLeft || root.scrollTop) { root.scrollLeft = 0; root.scrollTop = 0; } });
  on(root, 'pointerup', release); on(root, 'pointercancel', release);
  on(root, 'click', (e) => { if (blockClick) { e.preventDefault(); e.stopPropagation(); blockClick = false; } }, true);
  on(root, 'keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return; const kc = e.key;
    if (kc === 'ArrowRight') go(kGoal + 1); else if (kc === 'ArrowLeft') go(kGoal - 1); else if (kc === 'Home') go(0); else if (kc === 'End') go(N - 1); else return;
    e.preventDefault();
  });
  btns.forEach((b) => on(b, 'click', () => go(kGoal + +b.dataset.dir)));
  on(ul, 'focusin', (e) => {
    const a = e.target.closest && e.target.closest('a'); if (!a) return; let kb = true; try { kb = a.matches(':focus-visible'); } catch { kb = true; }
    if (!kb) return; const li = a.closest('.' + P + 'panel'), i = +li.dataset.i, x = X[i];
    if (x < 0 || (x + PW) * u > W) go(i);
  });
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && !isRest) wake(); }) : null; if (io) io.observe(root);
  const rm = () => { reduced = !!reduceMq.matches; if (reduced) { if (raf) cancelAnimationFrame(raf); raf = 0; jump(kRest); } };
  if (reduceMq.addEventListener) reduceMq.addEventListener('change', rm);
  if (srcImg) on(srcImg, 'load', () => queue(() => items.forEach((it, i) => { if (!it.picUrl) drawFace(i); }), 'src'));


  function relayout(force) {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return;
    const nR = clamp(window.devicePixelRatio || 1, 1, 2), nu = clamp(Math.min(h / DH, (w - 40) / (M + pitch)) * (clamp(o.size, 55, 100) / 100), 0.15, 1.4), uu = Math.round(nu * 200) / 200;
    const changed = w !== W || h !== H || uu !== u || nR !== R; W = w; H = h; R = nR; u = uu; oy = (H - DH * u) / 2;
    root.style.setProperty('--u', u.toFixed(4)); const bs = btnPx(); root.style.setProperty('--bs', bs.toFixed(1)); root.style.setProperty('--by', (oy + (DH - 66) * u).toFixed(1)); root.style.setProperty('--bx', (M * u).toFixed(1)); root.style.setProperty('--rail', (oy + RT * u).toFixed(1));
    back.width = Math.ceil(W * R); back.height = Math.ceil(H * R);
    { const fh = 60 * R; fadeT = bctx.createLinearGradient(0, 0, 0, fh); fadeT.addColorStop(0, 'rgba(0,0,0,1)'); fadeT.addColorStop(1, 'rgba(0,0,0,0)'); fadeB = bctx.createLinearGradient(0, back.height - fh, 0, back.height); fadeB.addColorStop(0, 'rgba(0,0,0,0)'); fadeB.addColorStop(1, 'rgba(0,0,0,1)'); bkc = (W - M * u - btnPx() - 6) / u; }
    const g = `${u}|${R}|${W}`; sig = fit();
    if (!changed && !force) return;
    if (g !== lastSize) { lastSize = g; buildAll(); }
    if (!N) return; if (!started) { started = true; if (reduced) jump(0); else enter(); } else { isRest ? drawNow() : wake(); }
  }
  let started = false;
  const ro = new ResizeObserver(() => relayout(false)); ro.observe(root);
  const fontLoad = () => { const g = fit(); if (g !== sig) sig = g; };
  if (document.fonts) { document.fonts.load('800 40px "Saira"', 'Ab').then(() => alive && fit()); on(document.fonts, 'loadingdone', fontLoad); }
  readColours(); buildItems(); setStiff(); alloc(); first = null; relayout(true);

  return {
    update(next) {
      const prev = o; o = { ...o, ...next }; let full = false;
      if (next.list !== undefined && next.list !== prev.list) { buildItems(); alloc(); setStiff(); sig = fit(); placeRest(0); stopUp = false; postT = 1; phase = 2; full = true; announce(); }
      if (next.weight !== undefined && next.weight !== prev.weight) { setStiff(); full = true; }
      if (next.slack !== undefined && next.slack !== prev.slack) { setStiff(); full = true; if (isRest && !stopUp) placeRest(kRest); for (let n = 0; n < 500; n++) for (let i = 0; i < N - 1; i++) chainStep(i); }
      if (next.size !== undefined && next.size !== prev.size) { relayout(true); return; }
      const gb = gcol.join(), eb = enamel.map((c) => c.join()).join(); readColours(); paintColours();
      if (gb !== gcol.join() || eb !== enamel.map((c) => c.join()).join()) full = true;
      if (full) { lastSize = ''; relayout(true); } else if (isRest) drawNow(); else wake();
    },
    replay() { if (reduced) { jump(0); return; } enter(); },
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf); if (pumpRaf) cancelAnimationFrame(pumpRaf); ro.disconnect(); if (io) io.disconnect();
      if (reduceMq.removeEventListener) reduceMq.removeEventListener('change', rm); for (const [t, ev, fn, op] of ls) t.removeEventListener(ev, fn, op);
      for (const p of pics.values()) p.img.onload = null; pics.clear(); probe.remove(); meas.remove(); if (gx) gx.lose();
      ul.textContent = ''; origNodes.forEach((n) => ul.appendChild(n)); ['--u', '--bs', '--by', '--bx', '--rail', '--c0', '--bink'].forEach((k) => root.style.removeProperty(k)); delete root.dataset.gl; delete root.dataset.grab; delete root.dataset.wrap;
      back.width = back.height = 0; btns.forEach((b) => { const c = b.querySelector('canvas'); if (c) c.width = c.height = 0; b.removeAttribute('aria-disabled'); });
    },
  };
}
