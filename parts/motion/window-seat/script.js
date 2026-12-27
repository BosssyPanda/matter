// A train window at dusk. Every layer of the land is drawn once into a wide strip texture and only shifted after that; the glass, table and frame are one still picture.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const LIB = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform vec2 uRes,uRad;uniform vec4 uOut,uGl,uTab,uCup,uCam,uDyn,uMisc,uL[13];uniform vec3 uSun;
uniform float uT,uT0,uV,uBlur,uDepth,uHaze,uSeed,uWs,uM,uSnap;uniform vec3 uP[28];
out vec4 oc;
const float PI=3.14159265,CAMH=4.,SH=.02,KV=.30;
#define cSUN uP[5]
#define cH1 uP[6]
#define cH2 uP[7]
#define cCL uP[8]
#define cCS uP[9]
#define cHZ uP[10]
#define cT uP[11]
#define cD uP[12]
#define cR uP[13]
#define cO uP[14]
#define cG uP[15]
#define cLP uP[16]
#define iFR uP[17]
#define iFD uP[18]
#define iFH uP[19]
#define iRB uP[20]
#define iWL uP[21]
#define iWD uP[22]
#define iWT uP[23]
#define iWS uP[24]
#define iWE uP[25]
#define iEH uP[26]
#define iAM uP[27]
uint pcg(uint v){ uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u)) ^ s)*277803737u;return (w>>22u) ^ w;}
float H(float c,float s){ return float(pcg(pcg(uint(int(c)+8000000) ^ uint(uSeed))+uint(int(s*8.))*2246822519u))*2.3283064e-10;}
float vn(float x,float s){ float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(H(i,s),H(i+1.,s),f);}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float cv(float d,float px){ return clamp(.5-d/px,0.,1.);}
vec4 over(vec4 t,vec4 b){ float a=t.a+b.a*(1.-t.a);return vec4((t.rgb*t.a+b.rgb*b.a*(1.-t.a))/max(a,1e-4),a);}
float hzv(float b){ return clamp(b*(.55+.9*uHaze),0.,.94);}
float sdSeg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
float ln(float d,float w,float sc){ return clamp((.5*max(w,sc)-d)/sc+.5,0.,1.)*min(1.,w/sc);}
float rrect(vec2 p,vec2 c,vec2 hs,float r){ vec2 q=abs(p-c)-(hs-r);return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 rrgrad(vec2 p,vec2 c,vec2 hs,float r){ vec2 d=p-c,q=abs(d)-(hs-r),s=sign(d);if (q.x>0.&&q.y>0.) return normalize(q)*s;return q.x>q.y?vec2(s.x,0.):vec2(0.,s.y);}
vec3 cloud(vec3 c,vec2 P,float i){
float HW=uCam.w;
float off=i<.5?-.78:i<1.5?.62:.18,dyb=i<.5?.19:i<1.5?.295:.105,L=i<.5?.30:i<1.5?.21:.17,th=i<.5?.032:i<1.5?.022:.018;
float k=pow(240.,1.-uDepth),span=3.4*HW;
float x=uCam.x+off*HW-(uT0+(uT-uT0)*k)*uCam.z/2400.;
float dx=mod(P.x-x+span*.5,span)-span*.5,ax=abs(dx)/(L*HW);
float top=th*HW*pow(max(1.-ax*ax,0.),.6)*(1.+.2*sin(dx/HW*14.+i*2.3)+.1*sin(dx/HW*31.+i));
float yy=(uCam.y-dyb*HW)-P.y,d=max(yy-top,-yy);
float sh=cv(yy-(.40*top+.012*HW*sin(dx/HW*9.)),1.);
return mix(c,mix(cCL,cCS,sh),cv(d,1.2)*step(ax,1.));
}
vec3 sky(vec2 P){
float HW=uCam.w,dy=(uCam.y-P.y)/HW,aa=1./HW;
vec3 c=uP[4];
c=mix(c,uP[3],smoothstep(.055-aa,.055+aa,dy));
c=mix(c,uP[2],smoothstep(.135-aa,.135+aa,dy));
c=mix(c,uP[1],smoothstep(.26-aa,.26+aa,dy));
c=mix(c,uP[0],smoothstep(.38,.55,dy));
c=mix(c,mix(uP[1],uP[0],.5),smoothstep(.465-aa,.465,dy)*(1.-smoothstep(.478,.478+aa,dy)));
if (uMisc.y>.01){
vec2 g=floor(P/15.);float id=g.x*911.+g.y;
if (H(id,200.)>.9){ vec2 sp=(g+.2+.6*vec2(H(id,201.),H(id,202.)))*15.;float r=.5+.8*H(id,203.);
c=mix(c,vec3(.95,.93,.86),(1.-smoothstep(r-.4,r+.5,length(P-sp)))*uMisc.y*smoothstep(.1,.3,dy)*(.4+.6*H(id,204.)));}
}
vec2 sd=P-uSun.xy;float l=length(sd),r=uSun.z;
c=mix(c,uP[7],cv(l-3.3*r,1.));c=mix(c,uP[6],cv(l-1.9*r,1.));c=mix(c,uP[5],cv(l-r,1.));
float mk=cv(length(sd-vec2(-.32,-.18)*r)-.26*r,1.)+cv(length(sd-vec2(.28,.2)*r)-.33*r,1.)+cv(length(sd-vec2(.1,-.45)*r)-.16*r,1.);
c=mix(c,c*.86,clamp(mk,0.,1.)*uMisc.y*cv(l-r,1.));
for (int i=0;i<3;i++) c=cloud(c,P,float(i));
return c;
}
float rdg(float x,float s){ float h=0.,a=.55,f=1.;for (int i=0;i<4;i++){ float n=1.-abs(2.*vn(x*f,s+float(i))-1.);h +=a*n*n;a*=.5;f*=2.1;}return h/.85;}
float rol(float x,float s){ float h=0.,a=.5,f=1.;for (int i=0;i<3;i++){ h +=a*vn(x*f,s+float(i)+9.);a*=.5;f*=2.03;}return h*1.15;}
vec4 mtnL(float xp,float y,float lam,float base,float amp,float sd,float hzb){
float HW=uCam.w,x=xp/lam,hp=(base+amp*rdg(x,sd))*HW,dyp=uCam.y-y,d=dyp-hp;
float sl=(base+amp*rdg(x+1./lam,sd))*HW-hp,cov=cv(d,sqrt(1.+sl*sl));
float x2=x+(hp-dyp)*.9/lam,e=1.2/lam;
float s=rdg(x2+e,sd)-rdg(x2-e,sd),s2=rdg(x2+e+1./lam,sd)-rdg(x2-e+1./lam,sd);
float lit=smoothstep(-abs(s2-s)-1e-4,abs(s2-s)+1e-4,s),a=cov*clamp(dyp+.5,0.,1.);
vec3 b=mix(mix(cT,cD,.15),mix(cHZ,uP[1],.45),hzv(hzb)),lc=mix(b,mix(cH1,cO,.3),.30*(1.-hzb*.4));
return vec4(mix(b,lc,lit)*a,a);
}
vec4 hillL(float xp,float y,float lam,float base,float amp,float sd,float hzb,float wood){
float HW=uCam.w,x=xp/lam,hp=(base+amp*rol(x,sd))*HW,dyp=uCam.y-y,d=dyp-hp;
float sl=(base+amp*rol(x+1./lam,sd))*HW-hp,cov=cv(d,sqrt(1.+sl*sl));
vec3 mc=mix(mix(cT,cD,.3),mix(cHZ,uP[1],.45),hzv(hzb)),col=mc;
if (wood>.5){
float wm=smoothstep(.40,.56,vn(x*1.4,sd+40.)),sc=HW/700.;
float fd=(10.+40.*vn(x*3.,sd+41.))*wm*sc;vec3 fc=mix(mc,cD,.5);
float tw=11.*sc,c0=floor(xp/tw),cx=(c0+.18+.64*H(c0,sd+43.))*tw,lx=xp-cx;
float cm=smoothstep(.40,.56,vn(((c0+.5)*tw)/lam*1.4,sd+40.));
float ht=(.012+.016*H(c0,sd+44.))*HW*(.6+.4*cm),tt=clamp(d/ht,0.,1.);
float wide=.5*tw*(1.-tt)*(.9+.2*H(c0,sd+45.))*(1.+.25*sin(tt*18.+c0));
float tooth=cv(abs(lx)-wide,1.)*cv(d-ht,1.)*step(-1.,d)*step(.5,cm);
col=mix(col,fc,max(cv(-(d+fd),1.),tooth)*step(.02,wm+cm));cov=max(cov,tooth);
}
float a=cov*clamp(dyp+.5,0.,1.);
return vec4(col*a,a);
}
vec2 bridgeAt(float x){ float k=floor(x/1900.);return vec2(k*1900.+200.+500.*H(k,51.),(14.+floor(H(k,52.)*8.))*4.5);}
float lakeAt(float X,float z){
float k=floor(X/1500.),s0=k*1500.+150.+800.*H(k,71.),len=320.+380.*H(k,72.),t=abs((X-s0)/len*2.-1.);
float z1=360.,z0=mix(15.+9.*vn(X/40.,73.),z1,pow(min(t,1.),1.6)),pz=z*z/(CAMH*uCam.z);
float a=clamp((z-z0)/pz+.5,0.,1.)*clamp((z1-z)/pz+.5,0.,1.)*step(t,1.);
vec2 b=bridgeAt(X);
float rv=step(b.x-30.,X)*step(X,b.x+b.y+30.)*clamp((z-9.)/pz+.5,0.,1.)*clamp((140.-z)/pz+.5,0.,1.);
return max(a,rv);
}
vec3 fieldCol(float X,float z,float sc,float pz){
const float CA=.9816,SA=.1908;
float xr=X*CA-z*SA,zr=X*SA+z*CA;
vec2 cell=vec2(xr/120.,zr/72.),ci=floor(cell),cf=fract(cell);
float cid=ci.x*131.+ci.y,axis=step(.5,H(cid,82.)),n=1.+floor(H(cid,83.)*3.);
float sp=axis>.5?cf.y:cf.x,st=floor(sp*n),typ=floor(H(cid,90.+st)*5.),dirX=step(.5,H(cid,95.+st));
float bx=min(cf.x,1.-cf.x)*120.,bz=min(cf.y,1.-cf.y)*72.,sf=fract(sp*n),bs=min(sf,1.-sf)*(axis>.5?72.:120.)/n,db=min(min(bx,bz),bs);
vec3 base=typ<.5?mix(cR,cO,.15):typ<1.5?cO:typ<2.5?cG:typ<3.5?mix(cG,cT,.5):mix(cO,cH1,.35);
float per=typ<2.?.78:typ<3.?6.:typ<4.?.9:.78;
float s=(dirX>.5?xr:zr)/per,fp=(dirX>.5?(CA*sc+SA*pz):(SA*sc+CA*pz))/per;
float stripe=smoothstep(.5-fp*1.5-.001,.5+fp*1.5+.001,abs(fract(s)-.5)*2.),fade=1.-smoothstep(.06,.26,fp);
float kc=typ<.5?.20:typ<1.5?.13:typ<2.5?.05:typ<3.5?.07:.10;
vec3 lt=mix(base,cH1,kc*.6),dk=mix(base,cD,kc);
vec3 c=mix((lt+dk)*.5,mix(lt,dk,stripe),fade);
return mix(c,mix(cG,cD,.55),cv(db-.7,max(sc,pz*.5)*1.1));
}
vec3 waterCol(vec2 P,vec3 rf){
float dy=P.y-uCam.y;vec3 w=mix(rf*.93,mix(cT,cD,.4),.30);
float rp=1.5+dy*.045,row=floor(dy/rp),fr=abs(fract(dy/rp)-.5);
float cxr=uSun.x+(H(row,75.)-.5)*(3.+dy*.30),hw=(1.5+dy*.20)*(.25+.75*H(row,76.))*(.5+.5*H(row,77.));
float gl=cv(abs(P.x-cxr)-hw,1.)*cv((fr-.26)*rp,1.)*smoothstep(.0,3.,uCam.y-uSun.y+2.)*step(.35,H(row,78.));
return mix(w,mix(cSUN,cH1,.25),gl*.85);
}
float hsOf(float z){ return z<22.?0.:z<55.?.045:z<140.?.10:z<350.?.17:.27;}
vec4 groundL(float X,float z){
float sc=z/uCam.z,pz=z*z/(CAMH*uCam.z);
vec3 col=fieldCol(X,z,sc,pz);
float kk=floor(X/1000.),ts=kk*1000.+150.+300.*H(kk,81.),tl=240.+140.*H(kk,82.),tt=(X-ts)/tl;
if (tt>0.&&tt<1.){
float zc=10.5+32.*pow(1.-sin(PI*tt),2.),dz=abs(z-zc),bal=cv(dz-1.9,pz);
if (bal>0.){
vec3 b=mix(cO,cD,.5);float sl=cv(abs(fract(X/.65)-.5)-.2,sc/.65),fa=1.-smoothstep(.35,.8,sc/.65);
b=mix(b,mix(b,cD,.55),sl*fa);
b=mix(b,mix(cO,vec3(1.),.4),cv(abs(dz-.72)-.05,pz));
col=mix(col,b,bal);
}
}
return vec4(mix(col,cHZ,hzv(hsOf(z))),1.-lakeAt(X,z));
}
float spruce(vec2 p,float Hh,float W,float s,float sc){
float t=clamp(p.y/Hh,0.,1.),side=p.x<0.?0.:1.;
float tiers=5.+floor(H(s,1.)*4.),ph=t*tiers+.35*H(s,2.)+side*.17,id=floor(ph),sw=fract(ph);
float w=W*pow(max(1.-t,0.),.82)*(1.-.36*pow(sw,1.5))*(.74+.46*H(s+id*3.1,side+5.))*.62+.04*W;
w*=1.+.12*(H(s,7.+side)-.5);
return max(cv(abs(p.x)-w,sc)*clamp((p.y-.10*Hh)/sc+.5,0.,1.)*cv(p.y-Hh,sc),cv(abs(p.x)-.06*W,sc)*clamp(p.y/sc+.5,0.,1.)*cv(p.y-.2*Hh,sc));
}
float poplar(vec2 p,float Hh,float W,float s,float sc){
float t=clamp(p.y/Hh,0.,1.),side=p.x<0.?0.:1.;
float w=W*pow(sin(PI*pow(t,.58)),.85)*(.88+.2*vn(t*11.+side*37.,s)+.06*sin(t*40.+s*9.+side*2.))+.04*W;
return max(cv(abs(p.x)-w,sc)*clamp((p.y-.13*Hh)/sc+.5,0.,1.)*cv(p.y-Hh,sc),cv(abs(p.x)-.05*W,sc)*clamp(p.y/sc+.5,0.,1.)*cv(p.y-.2*Hh,sc));
}
float broad(vec2 p,float Hh,float W,float s,float sc){
float d=length((p-vec2(0.,.60*Hh))/vec2(1.,1.25))-.60*W*(.9+.2*H(s,10.));
for (int i=0;i<7;i++){ float fi=float(i),a=(fi+H(s,20.))/7.*6.2832;vec2 c=vec2(cos(a)*.66*W,.60*Hh+sin(a)*.20*Hh);float r=W*(.26+.16*H(s,30.+fi));d=min(d,length(p-c)-r);}
d=max(d,Hh*(.34+.06*sin(p.x/W*2.1+s))-p.y);
float tw=mix(.11,.05,clamp(p.y/(.6*Hh),0.,1.))*W,dt=max(abs(p.x)-tw,max(p.y-.62*Hh,-p.y)),sg=H(s,40.)>.5?1.:-1.;
float dl=min(sdSeg(p,vec2(0.,.30*Hh),vec2(.30*W*sg,.62*Hh)),sdSeg(p,vec2(0.,.36*Hh),vec2(-.24*W*sg,.56*Hh)))-.045*W;
return max(cv(d,sc),max(cv(dt,sc),cv(dl,sc)))*clamp(p.y/sc+.5,0.,1.);
}
float treeCov(vec2 p,float kind,float Hh,float W,float s,float sc){
if (p.y<-sc||p.y>Hh+sc||abs(p.x)>W*2.+sc) return 0.;
return kind<.42?spruce(p,Hh,W,s,sc):kind<.70?poplar(p,Hh,W,s,sc):broad(p,Hh,W,s,sc);
}
vec4 treeTap(float u,float hgt,float sc,float C,float prob,float sd,float sz,vec3 col,float rim){
float c=floor(u/C);if (H(c,sd)>prob) return vec4(0.);
float cop=step(.8,H(c,sd+2.)),cov=0.,rm=0.,hz=H(c,sd+1.);
for (int j=0;j<3;j++){
if (j>0&&cop<.5) break;
float fj=float(j),s=c*7.+fj*3.+sd,kind=H(c*3.+fj,sd+5.),scl=(.7+.6*H(c*3.+fj,sd+6.))*sz;
float xc=(c+.25+.5*H(c,sd+3.))*C+(cop>.5?(fj-1.)*3.1*sz:0.);
float Hh=kind<.42?(9.+7.*H(s,8.))*scl:kind<.70?(15.+8.*H(s,8.))*scl:(8.5+5.*H(s,8.))*scl;
float W=kind<.42?(2.3+1.2*H(s,9.))*scl:kind<.70?1.7*scl:(3.3+1.4*H(s,9.))*scl;
vec2 p=vec2(u-xc,hgt);float t=treeCov(p,kind,Hh,W,s,sc);cov=max(cov,t);
if (rim>.5&&t>.02) rm=max(rm,t*(1.-treeCov(p+vec2(-.20,.09)*W,kind,Hh,W,s,sc)));
}
vec3 cv_=mix(col,mix(cD,cG,.4),hz*.4);
return vec4(mix(cv_,mix(cR,cO,.3),.8*clamp(rm/max(cov,1e-3),0.,1.)),cov);
}
float pX(float c,float sp,float sd){ return (c+.3+.4*H(c,sd))*sp;}
vec4 poleTap(float u,float hgt,float sc,float PH,float SP,float sd,vec3 col,float th){
float c=floor(u/SP),cc=u>=pX(c,SP,sd)?c:c-1.,xa=pX(cc,SP,sd),xb=pX(cc+1.,SP,sd);
float xp=abs(u-xa)<abs(u-xb)?xa:xb,dx=abs(u-xp);
float a=cv(dx-mix(.19,.11,clamp(hgt/PH,0.,1.))*th,sc)*cv(hgt-PH,sc);
a=max(a,cv(max(dx-.55*th,abs(hgt-(PH-.5*th))-.085*th),sc));
a=max(a,cv(length(vec2(dx-.4*th,hgt-(PH-.33*th)))-.1*th,sc));
float t=(u-xa)/(xb-xa),sg=(.6+.4*H(cc,sd+3.))*SP*.022;
for (int k=0;k<3;k++){ float fk=float(k);a=max(a,ln(abs(hgt-(PH-.34*th-fk*.6*th-4.*sg*(1.+.35*fk)*t*(1.-t))),.03*th,sc));}
return vec4(col,a);
}
vec4 houseAt(vec2 p,float form,float w,float wh,float rh,float s,float sc){
vec3 wall=mix(cD,cT,.5),roof=mix(cD,cR,.32),rl=mix(cR,cO,.45);
float cl=uMisc.x,we=w+.45,aw=cv(max(abs(p.x)-w,max(p.y-wh,-p.y)),sc),rd,rtop;
if (form<.5){ float sl=rh/we;rtop=wh+rh-sl*abs(p.x);rd=max(max(-(p.y-wh+.2),(p.y-rtop)/sqrt(1.+sl*sl)),abs(p.x)-we);}
else if (form<1.5){ rtop=wh+rh*clamp((we-abs(p.x))/(.5*w),0.,1.);rd=max(max(-(p.y-wh+.2),(p.y-rtop)*.8),abs(p.x)-we);}
else{ float a=abs(p.x);rtop=wh+(a>.7*w?.65*rh*clamp((we-a)/(we-.7*w),0.,1.):.65*rh+.35*rh*(.7*w-a)/(.7*w));rd=max(max(-(p.y-wh+.2),(p.y-rtop)*.8),a-we);}
float ar=cv(rd,sc);
vec3 col=wall;
float wm=0.,lit=0.,mull=0.,dm=0.;
for (int i=0;i<3;i++){
float fi=float(i),wx=form<.5?(i==0?-.5:i==1?.5:9e3)*w:form<1.5?(-.62+fi*.6)*w:(i==0?0.:9e3);
float yb=form>1.5?wh+.2*rh:1.4,yt=form>1.5?wh+.2*rh+1.2:2.7;
float m=cv(max(abs(p.x-wx)-.5,abs(p.y-(yb+yt)*.5)-(yt-yb)*.5),sc)*aw;
float lt=step(H(s,4.+fi),(i==0?.55:.12)+(i==0?.45:.85)*cl);
wm=max(wm,m);lit=mix(lit,lt,m);mull=max(mull,max(cv(abs(p.x-wx)-.05,sc),cv(abs(p.y-(yb+yt)*.5)-.05,sc))*m);
}
dm=cv(max(abs(p.x-(form<.5?0.:form<1.5?.22*w:0.))-(form>1.5?2.:.55),max(p.y-(form>1.5?3.4:2.1),-p.y)),sc)*aw*(form>1.5?1.:step(.5,H(s,3.)));
col=mix(col,mix(mix(wall,cD,.55),cLP,lit),wm);col=mix(col,wall,mull*.9);col=mix(col,cD*.8,dm*(1.-wm));
float cxm=(form<.5?.42:.5)*w;float rt2=form<.5?wh+rh-rh/we*abs(cxm):form<1.5?wh+rh*clamp((we-abs(cxm))/(.5*w),0.,1.):0.;
float chim=form>1.5?0.:max(cv(max(abs(p.x-cxm)-.5,max(p.y-(rt2+1.5),wh-p.y)),sc),cv(max(abs(p.x-cxm)-.66,abs(p.y-(rt2+1.55))-.1),sc));
col=mix(col,mix(wall,cD,.35),chim);
vec3 rc=form<.5?mix(roof,rl,cv(p.x,sc)):form<1.5?mix(roof,rl,cv(abs(p.y-rtop+.2)-.12,sc)*.8):roof;
col=mix(col,rc,ar);
return vec4(col,max(max(aw,ar),chim));
}
vec4 churchAt(vec2 p,float s,float sc){
vec4 n=houseAt(p,0.,5.2,6.,3.4,s,sc);
vec2 q=vec2(p.x+4.8,p.y);vec3 wall=mix(cD,cT,.45);
float tow=cv(max(abs(q.x)-1.9,max(q.y-15.,-q.y)),sc);
float sp=cv(max(q.y-25.,max((abs(q.x)-2.3*(1.-(q.y-15.)/10.))*.92,15.-q.y)),sc);
float clk=cv(length(vec2(q.x,q.y-12.4))-.85,sc),arch=cv(max(abs(q.x)-.4,abs(q.y-8.)-1.1),sc);
vec3 col=mix(wall,mix(cR,cD,.55),sp);
col=mix(col,mix(mix(wall,cD,.55),cLP,step(H(s,6.),.3+.7*uMisc.x)),max(clk,arch)*tow);
vec4 t=vec4(col,max(tow,sp));
return over(t,n);
}
vec4 farmTap(float u,float hgt,float sc){
float k=floor(u/1100.),vs=k*1100.+250.+450.*H(k,41.),vl=170.+80.*H(k,42.);
vec4 r=vec4(0.);
vec3 tc=mix(cT,cD,.5);
if (u>vs&&u<vs+vl){
float j=floor((u-vs)/16.),s=j+k*50.,xc=vs+(j+.5)*16.;
if (j==floor(vl/32.)) return churchAt(vec2(u-xc,hgt),s,sc);
if (H(s,43.)<.88&&j>0.) r=houseAt(vec2(u-(xc-2.5+(H(s,44.)-.5)*3.),hgt),H(s,48.)<.55?0.:1.,3.+1.4*H(s,45.),3.+1.4*H(s,46.),1.8+1.6*H(s,47.),s,sc);
if (H(s,49.)<.6){ float kind=H(s,50.)<.5?.2:.8,Hh=8.+5.*H(s,51.),W=2.4+H(s,52.);float t=treeCov(vec2(u-(xc+5.5),hgt),kind,Hh,W,s,sc);r=over(vec4(tc,t),r);}
return r;
}
float c=floor(u/210.);
if (H(c,46.)<.55){
float xc=(c+.3+.4*H(c,47.))*210.,s=c*5.;
r=houseAt(vec2(u-xc,hgt),H(c,48.)<.5?0.:1.,4.2+1.6*H(c,49.),3.6+1.2*H(c,50.),2.2+1.4*H(c,51.),s,sc);
vec4 b=houseAt(vec2(u-xc-17.,hgt),2.,7.5,4.2,4.5,s+1.,sc);b.rgb=mix(b.rgb,mix(cD,cR,.5),.55*cv(abs(hgt-2.)-2.,sc*8.));r=over(b,r);
r=over(vec4(tc,treeCov(vec2(u-xc+11.,hgt),.45,17.,1.8,s,sc)),r);
r=over(vec4(tc,treeCov(vec2(u-xc-34.,hgt),.8,8.5,3.4,s+3.,sc)),r);
}
return r;
}
vec4 bridgeTap(float u,float hgt,float sc){
vec2 b=bridgeAt(u);float x=u-b.x,len=b.y;
if (x<-1.||x>len+1.) return vec4(0.);
vec3 st=mix(cD,cR,.28),li=mix(st,mix(cR,cO,.4),.55);
float hB=2.55,hT=6.3,ins=cv(-x,sc)*cv(x-len,sc);
float chB=cv(abs(hgt-hB)-.42,sc)*ins,chT=cv(abs(hgt-hT)-.42,sc)*ins;
float xm=mod(x+2.25,4.5)-2.25,vw=.2+.14*min(step(x,2.3)+step(len-2.3,x),1.);
float vt=cv(abs(xm)-vw,sc)*cv(abs(hgt-(hB+hT)*.5)-(hT-hB)*.5-.4,sc)*ins;
float j=floor(x/4.5),xl=x-j*4.5;bool up=mod(j,2.)<.5;
float dg=cv(sdSeg(vec2(xl,hgt),up?vec2(0.,hB):vec2(0.,hT),up?vec2(4.5,hT):vec2(4.5,hB))-.17,sc)*ins;
float lit=max(cv(abs(xm+vw-.05)-.05,sc)*vt,max(cv(abs(hgt-(hT+.37))-.05,sc)*chT,cv(abs(hgt-(hB+.37))-.05,sc)*chB));
return vec4(mix(st,li,lit),max(max(chB,chT),max(vt,dg)));
}
vec4 grassTap(float u,float hgt,float sc){
float base=2.80+.04*vn(u*1.3,92.),cov=cv(hgt-base,sc),c=floor(u/.5);
vec3 col=mix(cG,cD,.62);
for (int j=-1;j<=1;j++){
float cc=c+float(j),r=H(cc,91.);if (r>.72) continue;
for (int i=0;i<4;i++){
float s=cc*4.+float(i),xb=(cc+.1+.8*H(s,93.))*.5,hb=(.12+.34*H(s,94.))*(1.15-r),tt=clamp((hgt-base+.02)/hb,0.,1.);
float lean=(H(s,95.)-.5)*.22*tt*hb,w=(.030+.030*H(s,96.))*(1.-tt);
float k=cv(abs(u-xb-lean)-w,sc)*cv(hgt-base-hb,sc)*step(-sc,hgt-base+.03);
if (k>cov){ cov=k;col=H(s,97.)>.5?mix(cG,cO,.28):mix(cG,cD,.35);}
}
}
return vec4(col,cov);
}
float lz(int id){ return id==0?78.:id==1?58.:id==2?30.:id==3?19.:id==4?9.5:id==5?4.4:2.6;}
float lmx(int id){ return id==0?11.:id==1?32.:id==2?24.:id==3?26.:id==4?9.:id==5?7.4:4.6;}
vec4 tapL(int id,float u,float hgt,float sc){
if (id==0) return poleTap(u,hgt,sc,9.,60.,61.,mix(cD,cT,.3),1.);
if (id==1) return farmTap(u,hgt,sc);
if (id==2) return treeTap(u,hgt,sc,34.,.75,100.,.8,mix(cT,cD,.5),0.);
if (id==3) return treeTap(u,hgt,sc,64.,.55,130.,.85,mix(cD,cT,.28),1.);
if (id==4) return poleTap(u,hgt,sc,7.6,27.,71.,mix(cD,cT,.12),1.);
if (id==5) return bridgeTap(u,hgt,sc);
return grassTap(u,hgt,sc);
}
vec4 tunTap(float u,float hgt,float sc,out float tin){
float kk=floor(u/2700.),s0=kk*2700.+350.+1400.*H(kk,61.),len=48.+36.*H(kk,62.),x=u-s0+.6*vn(hgt*1.3+kk,63.);
float crs=floor(hgt/.55),xe=x+.35*(H(crs,64.)-.5);
float inn=cv(-xe,sc)*cv(xe-len,sc),strip=max(cv(abs(xe+.8)-.8,sc),cv(abs(xe-len-.8)-.8,sc));
float xl=mod(x-3.,5.5)-2.75,hf=exp(-pow((hgt-3.4)/2.6,2.)),pool=exp(-xl*xl/9.)*hf;
float joint=cv(abs(fract(x/3.2)-.5)*3.2-1.55,sc*1.2),course=cv(abs(fract(hgt/.55)-.5)*.55-.255,sc*1.2),fa=1.-smoothstep(.3,.9,sc/.5);
vec3 wall=vec3(.34,.21,.11)*(.62+2.4*pool)*(.75+.45*smoothstep(0.,5.,hgt))*(1.-.3*fa*max(joint,course));
wall=mix(wall,cLP*1.2,cv(length(vec2(xl,hgt-3.6))-.10,sc)*.95);
wall*=1.+.55*cv(abs(hgt-4.55)-.22,sc)+.35*cv(abs(hgt-.95)-.15,sc);
wall=mix(wall,cLP,cv(abs(hgt-4.9)-.03,sc)*step(.5,fract(x/1.4))*.8);
wall +=cLP*.22*exp(-pow(xl/1.3,2.)-pow((hgt-3.6)/.5,2.));
float a=max(inn,strip);tin=inn;
return vec4(mix(mix(cO,cD,.6),wall,inn/max(a,1e-3)),a);
}`;
const STRIPF = `float kz(float z){ return pow(z/10.,1.-uDepth);}
float Qt(float z,float T){ return (uT0+(T-uT0)*kz(z))*uCam.z/z;}
float gZ(float y){ return min(CAMH*uCam.z/max(y-uCam.y,.02),9000.);}
float szOf(int s){ return s==0?9000.:s==1?4800.:s==2?1500.:s==3?640.:s==12?2.:lz(s-5);}
vec4 stripEval(int s,float xc,float y){
if (s==0) return mtnL(xc,y,430.,.095,.19,3.,.62);
if (s==1) return mtnL(xc,y,300.,.055,.15,7.,.46);
if (s==2) return hillL(xc,y,250.,.028,.075,11.,.31,0.);
if (s==3) return hillL(xc,y,180.,.010,.035,17.,.20,1.);
if (s==4){ float z=gZ(y);return groundL(xc*z/uCam.z,z);}
float z=szOf(s),sc=z/uCam.z,yb=uCam.y+CAMH*uCam.z/z,hgt=(yb-y)*sc,u=xc*sc;
if (s==12){ float tin;vec4 t=tunTap(u,hgt,sc,tin);return vec4(t.rgb*t.a,t.a);}
int id=s-5;
if (hgt>lmx(id)||hgt<-2.*sc) return vec4(0.);
vec4 t=tapL(id,u,hgt,sc);float a=t.a;
if (id<5) a*=clamp(hgt/sc+.5,0.,1.);
if (id==1||id==2) a*=1.-lakeAt(u,z);
return vec4(mix(t.rgb,cHZ,hzv(id==0?.30:id==1?.10:id==2?.05:0.))*a,a);
}`;
const FURN = `float patchM(vec2 P){
if (uTab.w<=0.) return 0.;
float dy=P.y-uTab.y,xs=P.x-dy*(.77/KV),Lm=.36*(uGl.w-uGl.y);
return clamp(xs-uGl.x+.5,0.,1.)*clamp(uGl.z-xs+.5,0.,1.)*clamp(dy+.5,0.,1.)*clamp(Lm-dy+.5,0.,1.);
}
float ell(vec2 p,vec2 ab){ float k0=length(p/ab),k1=length(p/(ab*ab));return k0*(k0-1.)/max(k1,1e-4);}`;
const FILL = LIB + STRIPF + `uniform float uLay,uYB,uLo;
void main(){
int ls=int(uLay+.5);vec2 fc=floor(gl_FragCoord.xy);float y=uYB-fc.y-.5;
float lo=uLo;
if (ls==4) lo=floor(uGl.x-uCam.x+Qt(gZ(y),uT))-uM;
float wc=lo+mod(fc.x-lo,uWs);
oc=stripEval(ls,wc+.5,y);
}`;
const SAMP = `uniform sampler2D uS0,uS1,uS2,uS3,uS4,uS5,uS6,uS7,uS8,uS9,uS10,uS11,uS12,uStill,uProbe;
vec4 lay(sampler2D t,int s,vec2 P,float j){
vec4 L=uL[s];float v=(L.x-P.y)/L.y;
if (v<0.||v>1.) return vec4(0.);
float Q=L.z,dm=L.w;
if (s==4){ float z=gZ(P.y);Q=Qt(z,uT);dm=min(uV*SH*uBlur*kz(z)*uCam.z/z,2.*(uM-8.));if (uSnap>.5) Q=floor(Q+.5);}
float n=clamp(ceil(dm/4.),1.,10.),x0=P.x-uCam.x+Q;
if (uSnap>.5&&s==4) x0=floor(x0)+.5;
vec4 a=vec4(0.);
for (int i=0;i<10;i++){ if (float(i)>=n) break;a +=textureLod(t,vec2((x0+((float(i)+j)/n-.5)*dm)/uWs,v),0.);}
return a/n;
}`;
const PROBE = LIB + STRIPF + SAMP + `void main(){
float r=uSun.z,occ=0.;
for (int i=0;i<5;i++){
vec2 Q=uSun.xy+vec2((float(i)-2.)*.5*r,0.);
occ +=max(max(lay(uS9,9,Q,.5).a,lay(uS10,10,Q,.5).a),max(lay(uS8,8,Q,.5).a*.9,lay(uS7,7,Q,.5).a*.6));
}
oc=vec4(1.-occ/5.,lay(uS12,12,vec2(uCam.x,uCam.y),.5).a,0.,1.);
}`;
const FRAG = LIB + STRIPF + FURN + SAMP + `vec3 ovr(vec3 c,vec4 L){ return c*(1.-L.a)+L.rgb;}
vec3 backAt(vec2 P,float j){
vec2 Q=vec2(P.x,min(P.y,uCam.y));vec3 c=sky(Q);
c=ovr(c,lay(uS0,0,Q,j));c=ovr(c,lay(uS1,1,Q,j));c=ovr(c,lay(uS2,2,Q,j));c=ovr(c,lay(uS3,3,Q,j));
return c;
}
vec3 landAt(vec2 P,float j,out float tun){
vec3 c=backAt(P,j);float dy=P.y-uCam.y;
if (dy>-.5){
vec4 g=lay(uS4,4,P,j);float z=gZ(P.y),lk=1.-g.a;vec3 col=g.rgb;
if (lk>.002){
vec3 rf=c;if (z>30.&&z<420.) rf=backAt(vec2(P.x,2.*uCam.y-P.y),j);
col=mix(col,mix(waterCol(P,rf),cHZ,hzv(hsOf(z))),lk);
}
c=mix(c,col,clamp(dy+.5,0.,1.));
}
c=ovr(c,lay(uS5,5,P,j));c=ovr(c,lay(uS6,6,P,j));c=ovr(c,lay(uS7,7,P,j));c=ovr(c,lay(uS8,8,P,j));
c=ovr(c,lay(uS9,9,P,j));c=ovr(c,lay(uS10,10,P,j));c=ovr(c,lay(uS11,11,P,j));
vec4 T=lay(uS12,12,P,j);tun=T.a;return ovr(c,T);
}
vec3 interior(vec2 P){
vec2 u=(P-uGl.xy)/(uGl.zw-uGl.xy);vec3 c=vec3(.16,.095,.055)*(.5+.7*(1.-u.y));
c*=1.-.35*cv(abs(fract(u.x*7.+.2)-.5)-.47,.02);
vec2 hg=(uGl.zw-uGl.xy)*.5;float sb=cv(rrect(P,vec2(mix(uGl.x,uGl.z,.22),mix(uGl.y,uGl.w,.90)),vec2(.20*hg.x,.34*hg.y),.10*hg.y),1.);
return mix(c,vec3(.34,.15,.10)*(.6+.6*(1.-u.y)),sb*.85);
}
vec3 sceneAt(vec2 P,float j,float sv){
ivec2 ip=ivec2(clamp(floor(P.x),0.,uRes.x-1.),clamp(floor(uRes.y-P.y),0.,uRes.y-1.));
vec3 col=texelFetch(uStill,ip,0).rgb;
vec2 cg=.5*(uGl.xy+uGl.zw),hg=.5*(uGl.zw-uGl.xy);float dG=rrect(P,cg,hg,uRad.y);
if (dG<1.){
float tun,HW=uGl.w-uGl.y,gw=uGl.z-uGl.x;vec3 g=landAt(P,j,tun);
g=mix(g,interior(P),.05+.50*tun+.05*uMisc.y);
float ly=uGl.y+.15*HW,th=max(2.,.012*HW),lx0=uGl.x+.08*gw,lx1=uGl.x+.30*gw;
g=mix(g,vec3(1.,.90,.70),(.20+.55*tun)*cv(max(abs(P.y-ly)-th*.22,max(lx0-P.x,P.x-lx1)),1.));
vec4 B=texelFetch(uStill,ip+ivec2(int(uRes.x),0),0);
g=g*(1.-B.a)+B.rgb;col=mix(col,g,clamp(.5-dG,0.,1.));
}
return col*(1.-.38*(1.-sv)*patchM(P));
}
vec4 over4(vec4 o,vec3 c,float a){ return vec4(c*a+o.rgb*(1.-a),a+o.a*(1.-a));}
vec2 cupQ(vec2 P){
float cs=uCup.z;vec2 q=vec2(P.x-uCup.x-uDyn.z*cs,uCup.y+uDyn.w*cs-P.y)/cs;
float ct=cos(uDyn.y),st=sin(uDyn.y);return vec2(ct*q.x+st*q.y,-st*q.x+ct*q.y);
}
float teaCov(vec2 q){
float Ri=.138,arc=.15*sqrt(max(Ri*Ri-q.x*q.x,0.));vec2 s=vec2(q.x,q.y-uDyn.x*.5*q.x);
return cv(min(max(max(abs(q.x)-Ri,s.y-.60+arc),-q.y),ell(s-vec2(0.,.60),vec2(Ri,.15*Ri))),1./uCup.z);
}
vec3 teaInk(vec3 c){
float l=dot(c,vec3(.30,.59,.11));
return mix(mix(vec3(.50,.20,.03),vec3(1.,.72,.22),smoothstep(.04,.80,l)),c*vec3(1.,.62,.20)+vec3(.20,.08,.01),.30);
}
vec4 cupPx(vec2 q,vec3 scn,float tl){
float px=1./uCup.z,R=.150,Ri=.138,Rh=.162,HH=.50,HT=.80,er=.15;
vec3 sD=vec3(.196,.231,.282),sL=vec3(.604,.655,.710),sH=vec3(.914,.933,.949),am=vec3(1.,.62,.16),cr=vec3(.97,.94,.84);
vec4 o=vec4(0.);vec2 hq=q-vec2(.237,.27),s=vec2(q.x,q.y-uDyn.x*.5*q.x);
float hl=length(hq),dring=abs(hl-.111)-.014,lit=step(0.,dot(hq,vec2(-.6,.8)));
o=over4(o,sD,cv(dring,px));
o=over4(o,sL,lit*cv(max(abs(hl-.1215)-.0055,-dring-.004),px)*cv(dring,px));
o=over4(o,sH,lit*cv(abs(hl-.1235)-.0016,px)*step(.0,hq.y));
float dTop=ell(q-vec2(0.,HT),vec2(R,er*R)),dGl=min(max(max(abs(q.x)-R,HH-q.y),q.y-HT),dTop);
o=over4(o,cr,.10*cv(dGl,px));
float sdy=ell(s-vec2(0.,.60),vec2(Ri,er*Ri)),arc=er*sqrt(max(Ri*Ri-q.x*q.x,0.));
vec3 tc=teaInk(scn);
o=over4(o,tc,tl*step(s.y,.60-arc+.002)*cv(max(abs(q.x)-Ri,-q.y),px));
o=over4(o,mix(tc,vec3(1.,.78,.38),.50),cv(sdy,px));
o=over4(o,cr,cv(abs(sdy)-.0024,px)*step(s.y,.60)*.95);
o=over4(o,mix(sD,am,.6),cv(abs(sdy)-.0012,px)*step(.60,s.y)*.45);
float inTea=teaCov(q),ds=sdSeg(q,vec2(.055,.605),vec2(.150,.995))-.0055,dsb=sdSeg(q,vec2(.020,.60),vec2(-.020,.42))-.0085;
o=over4(o,mix(sL,am,.55),cv(dsb,px)*inTea);
float sp=max(cv(ds,px),cv(sdSeg(q,vec2(.1445,.980),vec2(.1505,1.012))-.0135,px))*step(.598,q.y);
o=over4(o,sL,sp);o=over4(o,sH,cv(sdSeg(q+vec2(.0026,0.),vec2(.055,.605),vec2(.150,.995))-.0013,px)*step(.62,q.y)*sp);
float gw=cv(abs(abs(q.x)-R)-.0014,px)*step(HH,q.y)*step(q.y,HT),back=cv(abs(dTop)-.0013,px)*step(HT,q.y),front=cv(abs(dTop)-.0018,px)*step(q.y,HT);
o=over4(o,cr,.85*max(gw,max(back*.7,front)));
o=over4(o,cr,.70*cv(max(abs(q.x+.112)-.0085,max(HH+.03-q.y,q.y-.765)),px));o=over4(o,cr,.35*cv(max(abs(q.x-.118)-.0035,max(HH+.04-q.y,q.y-.73)),px));
float fA=er*sqrt(max(Rh*Rh-q.x*q.x,0.)),hc=cv(max(max(abs(q.x)-Rh,q.y-(HH-fA)),-(q.y+fA*.8+.002)),px);
if (hc>0.){
vec3 hcol=mix(sD,sL,step(abs(q.x+.112),.021));hcol=mix(hcol,sH,step(abs(q.x+.124),.0045));
vec2 sp2=vec2(q.x,q.y-.26);float rr=length(sp2),an=atan(sp2.y,sp2.x),sec=.7854,fa=abs(fract(an/sec+.5)-.5)*sec;
float cut=cv(min(rr-.046,max(rr-.098,max(.056-rr,fa*rr-(.016-(rr-.056)*.33)))),px);
float hi=clamp(floor(asin(clamp(q.x/Rh,-.999,.999))/.30+.5),-3.,3.);
cut=max(cut,cv(ell(vec2(q.x-Rh*sin(hi*.30),q.y-.432),vec2(.0115*cos(hi*.30),.0115)),px));
hcol=mix(hcol,am,cut);o=over4(o,hcol,hc);
float bandY=HH-fA-.026;
o=over4(o,sL,hc*step(bandY,q.y)*(1.-cut));o=over4(o,sH,hc*cv(abs(q.y-(HH-fA-.004))-.0028,px)*(1.-cut));
o=over4(o,sD*.6,hc*cv(abs(q.y-bandY)-.0018,px));
float fr=cv(max(abs(q.x)-.172,max(-(q.y+er*sqrt(max(.0296-q.x*q.x,0.))*.8),q.y-.036)),px);
o=over4(o,sD*.75,fr);o=over4(o,sL,fr*cv(abs(q.y-.033)-.0035,px));
}
float dRim=ell(q-vec2(0.,HH),vec2(Rh,er*Rh));
o=over4(o,sL,cv(max(dRim,-ell(q-vec2(0.,HH),vec2(R-.004,er*(R-.004)))),px)*step(HH-.03,q.y));o=over4(o,sH,cv(abs(dRim+.0035)-.0012,px)*step(q.y,HH-.02));
return o;
}
void main(){
vec2 P=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);float j=ign(gl_FragCoord.xy);
vec4 pr=texture(uProbe,vec2(.5));float sv=pr.r*(1.-pr.g),tl=0.;vec2 q=vec2(9.),Ps=P;
if (uCup.w>.5){ q=cupQ(P);if (abs(q.x)<.42&&q.y>-.06&&q.y<1.06){ tl=teaCov(q);if (tl>.5) Ps=vec2(2.*(uCup.x+uDyn.z*uCup.z)-P.x,P.y);}}
vec3 col=sceneAt(Ps,j,sv);
if (q.x<5.){ vec4 cp=cupPx(q,col,tl);col=col*(1.-cp.a)+cp.rgb;}
col +=(j-.5)/255.;oc=vec4(col,1.);
}`;
const STILL = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
uniform vec2 uRes,uRad;uniform vec4 uOut,uGl,uTab,uCup,uCam,uDyn,uMisc,uL[13];uniform vec3 uSun;
uniform float uT,uT0,uV,uBlur,uDepth,uHaze,uSeed,uWs,uM,uSnap;uniform vec3 uP[28];
out vec4 oc;
const float PI=3.14159265,CAMH=4.,SH=.02,KV=.30;
#define cSUN uP[5]
#define cH1 uP[6]
#define cH2 uP[7]
#define cCL uP[8]
#define cCS uP[9]
#define cHZ uP[10]
#define cT uP[11]
#define cD uP[12]
#define cR uP[13]
#define cO uP[14]
#define cG uP[15]
#define cLP uP[16]
#define iFR uP[17]
#define iFD uP[18]
#define iFH uP[19]
#define iRB uP[20]
#define iWL uP[21]
#define iWD uP[22]
#define iWT uP[23]
#define iWS uP[24]
#define iWE uP[25]
#define iEH uP[26]
#define iAM uP[27]
uint pcg(uint v){ uint s=v*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u)) ^ s)*277803737u;return (w>>22u) ^ w;}
float H(float c,float s){ return float(pcg(pcg(uint(int(c)+8000000) ^ uint(uSeed))+uint(int(s*8.))*2246822519u))*2.3283064e-10;}
float vn(float x,float s){ float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(H(i,s),H(i+1.,s),f);}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float cv(float d,float px){ return clamp(.5-d/px,0.,1.);}
vec4 over(vec4 t,vec4 b){ float a=t.a+b.a*(1.-t.a);return vec4((t.rgb*t.a+b.rgb*b.a*(1.-t.a))/max(a,1e-4),a);}
float hzv(float b){ return clamp(b*(.55+.9*uHaze),0.,.94);}
float sdSeg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
float ln(float d,float w,float sc){ return clamp((.5*max(w,sc)-d)/sc+.5,0.,1.)*min(1.,w/sc);}
float rrect(vec2 p,vec2 c,vec2 hs,float r){ vec2 q=abs(p-c)-(hs-r);return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 rrgrad(vec2 p,vec2 c,vec2 hs,float r){ vec2 d=p-c,q=abs(d)-(hs-r),s=sign(d);if (q.x>0.&&q.y>0.) return normalize(q)*s;return q.x>q.y?vec2(s.x,0.):vec2(0.,s.y);}` + FURN + `uniform float uPass,uOff;
float bnd(float d){ return clamp(.5-d,0.,1.);}
vec3 stillA(vec2 P){
vec3 c=iWL,sd=vec3(.20,.24,.30),sl=vec3(.66,.72,.78),sh_=vec3(.95,.96,.92);
float fw=.5*((uOut.z-uOut.x)-(uGl.z-uGl.x));
if (uTab.w>0.){
float inT=clamp(P.y-uTab.y+.5,0.,1.),lm=patchM(P);
c=mix(c,iWD,inT);c=mix(c,iWT,lm);
if (uCup.w>.5){
float cs=uCup.z;vec2 tp=vec2(P.x-uCup.x,(P.y-uCup.y)/KV),B=vec2(.77,1.)*.74*cs;
float t=clamp(dot(tp,B)/dot(B,B),0.,1.);
float shd=cv(length(tp-B*t)-mix(.150,.105,t)*cs,2.4),am=cv(length(tp-B*.62)-.055*cs,2.4);
c=mix(c,iWS,shd*lm);c=mix(c,iAM,am*shd*lm);
c=mix(c,iWS*.72,cv(ell(tp,vec2(.19,.19)*cs),2.4)*inT);
}
c=mix(c,iWE,clamp(P.y-uTab.z+.5,0.,1.));c=mix(c,iEH,cv(abs(P.y-uTab.z-1.4)-1.,1.));
}
vec2 co=.5*(uOut.xy+uOut.zw),ho=.5*(uOut.zw-uOut.xy);
float dO=-rrect(P,co,ho,uRad.x),a=dO/fw;vec2 go=rrgrad(P,co,ho,uRad.x);
float litO=step(0.,dot(go,vec2(-.6,-.8))),litI=step(0.,dot(-go,vec2(-.6,-.8)));
vec3 f=c;
f=mix(f,litO>.5?iFR:iFD,bnd(-dO));
f=mix(f,iFR,bnd(.07*fw-dO));f=mix(f,iFH,litO*bnd(.115*fw-dO)*(1.-bnd(.15*fw-dO)));
f=mix(f,iFD,bnd(.60*fw-dO)*(1.-bnd(.66*fw-dO)));
f=mix(f,litI>.5?mix(iFR,iFH,.30):iFD,bnd(.66*fw-dO));
f=mix(f,iRB,bnd(.80*fw-dO));
f=mix(f,mix(iRB,iFH,.5),litI*bnd(.86*fw-dO)*(1.-bnd(.885*fw-dO)));
c=mix(c,f,clamp(dO+.5,0.,1.));
vec2 hc=vec2(co.x+.16*(uGl.z-uGl.x),uOut.y+.52*fw);float hl=min(.07*(uGl.z-uGl.x),1.7*fw),hr=max(.10*fw,1.6);
vec2 ha=hc-vec2(hl,0.),hb=hc+vec2(hl,0.),o2=vec2(1.,2.2)*.05*fw;
c=mix(c,iRB,.55*max(cv(sdSeg(P-o2,ha,hb)-hr,1.),cv(length(P-o2-hb)-2.2*hr,1.)));
float dh=sdSeg(P,ha,hb)-hr;
c=mix(c,P.y<hc.y?sl:sd,cv(dh,1.));
c=mix(c,sh_,cv(abs(P.y-(hc.y-.45*hr))-max(.12*hr,.5),1.)*cv(max(abs(P.x-hc.x)-hl,dh+hr),1.));
float de=length(P-hb)-2.1*hr;
c=mix(c,sd,cv(de,1.));c=mix(c,sl,cv(de+.55*hr,1.));c=mix(c,sd,cv(length(P-hb)-.55*hr,1.));
for (int i=0;i<6;i++){
vec2 sp=i<2?vec2(mix(uOut.x,uOut.z,i==0?.12:.88),uOut.y+.37*fw):i<4?vec2(mix(uOut.x,uOut.z,i==2?.12:.88),uOut.w-.37*fw):vec2(i==4?uOut.x+.37*fw:uOut.z-.37*fw,co.y);
float R=max(.12*fw,2.),an=H(float(i),600.)*3.14159,dd=length(P-sp);
if (dd<R+2.){
vec2 q=P-sp;c=mix(c,sd,cv(dd-R,1.));c=mix(c,sl,cv(dd-R+1.,1.));
c=mix(c,sd,cv(abs(dot(q,vec2(-sin(an),cos(an))))-max(.14*R,.5),1.)*cv(abs(dot(q,vec2(cos(an),sin(an))))-R*.8,1.));
}
}
return c;
}
vec4 pm(vec4 o,vec3 ink,float a){ return vec4(ink*a+o.rgb*(1.-a),a+o.a*(1.-a));}
vec4 stillB(vec2 P){
vec2 cg=.5*(uGl.xy+uGl.zw),hg=.5*(uGl.zw-uGl.xy);float dG=rrect(P,cg,hg,uRad.y),HW=uGl.w-uGl.y,gw=uGl.z-uGl.x;
if (dG>1.) return vec4(0.);
vec4 o=vec4(0.);float lw=max(2.,.014*HW);
o=pm(o,vec3(0.),.34*cv(abs(dG+lw*.5)-lw*.5,1.));
for (int i=0;i<7;i++){
float fi=float(i),xi=uGl.x+gw*(.07+.86*fract(fi*.381+.13)),L=(.05+.17*H(fi,500.))*HW,yb=uGl.w-3.;
float t=(yb-P.y)/L,wob=2.2*sin((yb-P.y)*.045+fi*2.)*(1.-.5*t),d=abs(P.x-(xi+wob)),inr=step(0.,t)*step(t,1.);
float bead=cv(length(vec2(P.x-xi-1.1*sin((yb-L)*.045+fi*2.),P.y-(yb-L)))-2.4,1.);
o=pm(o,vec3(0.),.22*cv(abs(P.x-(xi+wob)-1.8)-.5,1.)*inr);
o=pm(o,vec3(.92,.96,1.),.5*max(cv(d-.55*(1.-.6*t),1.)*inr,bead));
}
return o;
}
void main(){
vec2 P=vec2(gl_FragCoord.x-uOff,uRes.y-gl_FragCoord.y);
oc=uPass<.5?vec4(stillA(P),1.):stillB(P);
}`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const L2 = (c) => c.map((v) => v ** 2.2);
const dsp = (c) => c.map((v) => (1 - Math.exp(-1.35 * Math.max(v, 0))) ** (1 / 2.2));
const KEY = [
  { sky: ['#070C20', '#0D1736', '#14224A', '#1D3260', '#2B4573'], sun: '#ECEFF6', h1: '#27396A', h2: '#1B2B58', cl: '#3B4C78', cs: '#1B2750', haze: '#31497A', teal: '#0F3447', dark: '#050914', rust: '#3B2230', ochre: '#4B4A55', green: '#0F2E3A', lamp: '#FFC25E', sunL: [.14, .20, .38], amb: [.022, .030, .060], lampI: 1, elev: .30, lights: 1, night: 1 },
  { sky: ['#2A3B6B', '#46598A', '#8D86A6', '#E7A38F', '#F6CE8C'], sun: '#FFF1C8', h1: '#FFD9A0', h2: '#F6B88E', cl: '#F7C9A0', cs: '#B8647A', haze: '#F2B98E', teal: '#2A6270', dark: '#1C2C4C', rust: '#C8604A', ochre: '#E3A650', green: '#4F8A6A', lamp: '#FFC25E', sunL: [1.5, 1.05, .72], amb: [.10, .12, .20], lampI: .55, elev: .05, lights: .35, night: .1 },
  { sky: ['#2C4A72', '#4B7186', '#C9B684', '#F0B454', '#F4894A'], sun: '#FFE9B0', h1: '#FFD27D', h2: '#FBB761', cl: '#FCE3B8', cs: '#C25A3C', haze: '#F2A24F', teal: '#1E6A6D', dark: '#14263F', rust: '#B4472B', ochre: '#DB9A3A', green: '#52804F', lamp: '#FFC766', sunL: [2.3, 1.55, .82], amb: [.16, .18, .24], lampI: .3, elev: .19, lights: .05, night: 0 },
  { sky: ['#16254B', '#263D72', '#4B568C', '#9D6E8E', '#E58A66'], sun: '#FFD7A0', h1: '#F7B27F', h2: '#D88A88', cl: '#E59A7E', cs: '#5A4673', haze: '#CF8A86', teal: '#19505E', dark: '#0C1630', rust: '#8F3B38', ochre: '#A8783F', green: '#355F4E', lamp: '#FFC25E', sunL: [.50, .42, .66], amb: [.07, .09, .17], lampI: .8, elev: -.02, lights: .8, night: .5 },
].map((k) => ({ ...k, sky: k.sky.map(hex), sun: hex(k.sun), h1: hex(k.h1), h2: hex(k.h2), cl: hex(k.cl), cs: hex(k.cs), haze: hex(k.haze), teal: hex(k.teal), dark: hex(k.dark), rust: hex(k.rust), ochre: hex(k.ochre), green: hex(k.green), lamp: hex(k.lamp) }));
const TIMES = { Dawn: [1.0, 1.9], Evening: [2.0, 3.2], Night: [3.7, 4.0] };
function paletteAt(u) {
  const i = Math.floor(u), f = u - i, A = KEY[i % 4], B = KEY[(i + 1) % 4], m = (a, b) => mixv(a, b, f), n = (a, b) => a + (b - a) * f;
  return { sky: A.sky.map((c, j) => m(c, B.sky[j])), sun: m(A.sun, B.sun), h1: m(A.h1, B.h1), h2: m(A.h2, B.h2), cl: m(A.cl, B.cl), cs: m(A.cs, B.cs), haze: m(A.haze, B.haze), teal: m(A.teal, B.teal), dark: m(A.dark, B.dark), rust: m(A.rust, B.rust), ochre: m(A.ochre, B.ochre), green: m(A.green, B.green), lamp: m(A.lamp, B.lamp), sunL: m(A.sunL, B.sunL), amb: m(A.amb, B.amb), lampI: n(A.lampI, B.lampI), elev: n(A.elev, B.elev), lights: n(A.lights, B.lights), night: n(A.night, B.night) };
}
// On a stranger's page the land is mixed from the page's own colours, in even steps of lightness, and still reads as land in the evening.
function wornPalette(S, I, A, dusk) {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], black = [0.02, 0.025, 0.04], white = [1, 1, 1];
  const D = lum(S) > 0.5 ? (lum(I) < 0.4 ? I : mixv(S, black, 0.72)) : mixv(S, black, 0.6);
  const sky = [S, mixv(S, A, 0.10), mixv(S, A, 0.28), mixv(S, A, 0.46), mixv(S, A, 0.62)].map((c) => mixv(c, D, dusk * 0.4));
  const T = mixv(D, S, 0.35), Dd = mixv(D, black, dusk * 0.3);
  return { sky, sun: mixv(A, white, 0.55), h1: mixv(A, S, 0.45), h2: mixv(A, S, 0.7), cl: mixv(sky[3], white, 0.4), cs: mixv(sky[3], I, 0.25), haze: sky[4], teal: T, dark: Dd, rust: A, ochre: mixv(A, white, 0.2), green: mixv(T, A, 0.25), lamp: [1, 0.78, 0.4], sunL: L2(mixv(A, white, 0.5)).map((v) => v * (2 - dusk * 1.4)), amb: L2(S).map((v) => v * 0.14), lampI: 0.3 + dusk * 0.6, elev: 0.19 - dusk * 0.12, lights: 0.1 + dusk * 0.8, night: dusk * 0.4 };
}
const M = 96, CAMH = 4, STEPS = 32, ROWS_PER_FRAME = 700000;
const SZ = [9000, 4800, 1500, 640, 0, 78, 58, 30, 19, 9.5, 4.4, 2.6, 2], LMX = [0, 0, 0, 0, 0, 11, 32, 24, 26, 9, 7.4, 4.6, 0], EXT = [0.35, 0.26, 0.12, 0.09];

export function mount(root, options = {}) {
  let o = { time: 'Evening', frame: '#12372B', drive: 100, depth: 100, haze: 40, tea: true, ...options };
  const canvas = root.querySelector('.mt-window-seat__view'), probeEl = root.querySelector('.mt-window-seat__probe');
  const off = new AbortController(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); swatch.canvas.width = swatch.canvas.height = 1;
  const rgb = (css, fallback) => { swatch.clearRect(0, 0, 1, 1); swatch.fillStyle = fallback; swatch.fillStyle = String(css || '').trim() || fallback; swatch.fillRect(0, 0, 1, 1); return [...swatch.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };
  const fault = () => { root.dataset.fallback = ''; root.dataset.ready = ''; return { update() {}, destroy() { off.abort(); delete root.dataset.fallback; delete root.dataset.ready; }, replay() {} }; };
  if (!gl) return fault();
  // ---- programs
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const link = (fs) => { const p = gl.createProgram(), v = compile(gl.VERTEX_SHADER, VERT), f = compile(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null; };
  const mainP = link(FRAG), probeP = link(PROBE), fillP = link(FILL), stillP = link(STILL);
  if (!mainP || !probeP || !fillP || !stillP) return fault();
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = (w, h, filter, wrapS) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const ptex = tex(1, 1, gl.NEAREST, gl.CLAMP_TO_EDGE), blank = tex(1, 1, gl.NEAREST, gl.CLAMP_TO_EDGE), fbo = gl.createFramebuffer();
  const target = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); };
  const locs = new Map(); const loc = (p, n) => { let m = locs.get(p); if (!m) locs.set(p, (m = {})); return n in m ? m[n] : (m[n] = gl.getUniformLocation(p, n)); };
  const put = (p, U) => { for (const n in U) { const l = loc(p, n); if (l == null) continue; const v = U[n]; if (typeof v === 'number') gl.uniform1f(l, v); else if (n === 'uP') gl.uniform3fv(l, v); else if (n === 'uL') gl.uniform4fv(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniform4fv(l, v); } };
  for (const p of [mainP, probeP]) { gl.useProgram(p); for (let i = 0; i < 13; i++) gl.uniform1i(loc(p, `uS${i}`), i); gl.uniform1i(loc(p, 'uStill'), 13); gl.uniform1i(loc(p, 'uProbe'), 14); }

  // ---- state
  const VMAX = 34, T0 = 1560;
  let cssW = 0, cssH = 0, S = 1, W = 0, Hh = 0, lay = null, frame = 0, last = 0, seen = false, worn = false, Ws = 0, strips = [], stillTex = null, stillDirty = true, queue = [], stepQ = -1, palQ = null, sig = '';
  let dist = 0, v = 0, acc = 0, aNow = 0, rate = 0, held = 0, dragging = 0, phi = 0, phiV = 0, th = 0, thV = 0, seg = 0, opening = 0, shk = 0;
  let pageC = null; const seed = 7;

  function readColours() {
    const cs = getComputedStyle(root), raw = (n) => cs.getPropertyValue(n).trim();
    worn = raw('--mt-surface') !== '' || raw('--mt-bg') !== '';
    if (worn) { probeEl.style.color = 'var(--mt-surface, var(--mt-bg, #000))'; const Sc = rgb(getComputedStyle(probeEl).color, '#000');
      probeEl.style.color = 'var(--mt-ink, #000)'; const Ic = rgb(getComputedStyle(probeEl).color, '#000');
      probeEl.style.color = 'var(--mt-accent, var(--mt-ink, #000))'; const Ac = rgb(getComputedStyle(probeEl).color, '#b4472b');
      const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; pageC = { S: Sc, I: Ic, A: Ac, frame: lum(Ic) < 0.5 ? Ic : mixv(Sc, [0, 0, 0], 0.55) }; } else pageC = null;
    root.toggleAttribute('data-worn', worn);
  }
  function layout() {
    const w = cssW, h = cssH, m = Math.min(w, h), tiny = m < 150, pad = Math.max(2, 0.022 * m), table = !tiny && h >= 170 && w >= 210;
    const tabH = table ? Math.min(0.22 * h, 0.3 * w) : 0, yBot = h - pad * 0.4, x0 = pad, x1 = w - pad, y0 = pad, y1 = table ? yBot - tabH : h - pad;
    const fw = Math.max(3, 0.06 * Math.min(x1 - x0, y1 - y0)), ro = Math.min(0.09 * Math.min(x1 - x0, y1 - y0), 90), ri = Math.max(ro - fw * 0.6, Math.min(6, fw));
    const g = [x0 + fw, y0 + fw, x1 - fw, y1 - fw], gw = g[2] - g[0], HW = g[3] - g[1], yh = g[1] + 0.575 * HW, elev = 0.19;
    const yFront = y1 + 0.72 * tabH, ch = 0.8 * clamp(Math.min(0.34 * h, 0.55 * w), 40, 400), yBase = y1 + 0.38 * (yFront - y1), cdep = (yBase - y1) / 0.3;
    const cupX = g[0] + 0.77 * cdep + 0.12 * ch;
    lay = { tiny, table, out: [x0, y0, x1, y1], gl: g, rad: [ro, ri], cam: [g[0] + gw / 2, yh, HW, HW], tab: table ? [0, y1, yFront, yBot] : [0, 0, 0, 0], cup: [cupX, yBase, ch, table ? 1 : 0], elev, sunX: g[0] + 0.30 * gw, fw };
    root.toggleAttribute('data-tiny', tiny);
    const box = worn ? [g[0] + 0.46 * gw, g[1] + 0.04 * HW, 0.50 * gw, yh - g[1] - 0.12 * HW] : [g[0] + 0.40 * gw, g[1] + 0.05 * HW, 0.56 * gw, 0.16 * HW];
    root.style.setProperty('--sx', `${box[0].toFixed(1)}px`); root.style.setProperty('--sy', `${box[1].toFixed(1)}px`); root.style.setProperty('--sw', `${box[2].toFixed(1)}px`); root.style.setProperty('--sh', `${box[3].toFixed(1)}px`);
    fitTitle(box[2]);
  }
  function fitTitle(boxW) {
    const t = root.querySelector('[data-text="title"]'); if (!t || lay.tiny) return;
    const base = clamp(0.036 * (lay.gl[3] - lay.gl[1]), 11, 28); t.hidden = false; t.style.fontSize = `${base}px`;
    const wd = t.scrollWidth, fs = wd > boxW && wd > 0 ? base * boxW / wd * 0.98 : base; t.style.fontSize = `${fs.toFixed(1)}px`; t.hidden = fs < 8;
  }
  // ---- the strips: every layer of the land is drawn once into a wide ring texture, then only the new columns are drawn as the train moves
  function allocStrips() {
    for (const s of strips) if (s.tex) gl.deleteTexture(s.tex);
    const g = lay.gl.map((x) => x * S), HW = g[3] - g[1], yh = lay.cam[1] * S, y0 = Math.floor(g[1]) - 1, y1 = Math.ceil(g[3]) + 1;
    Ws = Math.ceil(g[2] - g[0]) + 2 * M + 6;
    strips = SZ.map((z, s) => {
      let top, bot;
      if (s < 4) { bot = Math.min(Math.ceil(yh) + 1, y1); top = Math.max(Math.floor(yh - EXT[s] * HW) - 2, y0); }
      else if (s === 4) { bot = y1; top = Math.max(Math.floor(yh), y0); }
      else if (s === 12) { top = y0; bot = y1; }
      else { const yb = yh + CAMH * HW / z; bot = Math.min(Math.ceil(yb) + 2, y1); top = Math.max(Math.floor(yb - LMX[s] * HW / z) - 2, y0); }
      const h = Math.max(bot - top, 0);
      return { top, bot, h, tex: h ? tex(Ws, h, gl.LINEAR, gl.REPEAT) : null, valid: false, Tp: 0, lo: 0, hi: -1 };
    });
    queue = []; stillDirty = true;
    if (stillTex) gl.deleteTexture(stillTex); stillTex = tex(2 * W, Hh, gl.NEAREST, gl.CLAMP_TO_EDGE);
  }
  function fit() {
    const w = root.offsetWidth, h = root.offsetHeight; if (w < 2 || h < 2) return;
    cssW = w; cssH = h; S = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (w * h))); W = Math.max(2, Math.round(w * S)); Hh = Math.max(2, Math.round(h * S));
    if (canvas.width !== W || canvas.height !== Hh) { canvas.width = W; canvas.height = Hh; }
    readColours(); layout(); allocStrips(); draw(); if (!root.dataset.ready) root.dataset.ready = '';
  }
  // ---- the train
  const progress = () => smooth(dist / 2400);
  function palette(p) {
    const [a, b] = TIMES[o.time] || TIMES.Evening, u = a + (b - a) * p;
    const P = pageC ? wornPalette(pageC.S, pageC.I, pageC.A, clamp((u - 1.8) / 1.6, 0, 1)) : paletteAt(u);
    const fc = pageC ? pageC.frame : hex(/^#[0-9a-f]{6}$/i.test(o.frame) ? o.frame : '#12372B'), A0 = [0.46, 0.31, 0.18];
    const wm = [0.09, 0.07, 0.055], wd = dsp(A0.map((c, i) => c * (P.amb[i] * 0.5 + wm[i]))), wt = dsp(A0.map((c, i) => c * (P.amb[i] * 0.5 + wm[i] + P.sunL[i] * 0.55))), am = dsp(A0.map((c, i) => c * (P.amb[i] * 0.5 + wm[i] + P.sunL[i] * [1, 0.42, 0.12][i] * 0.45)));
    const list = [...P.sky, P.sun, P.h1, P.h2, P.cl, P.cs, P.haze, P.teal, P.dark, P.rust, P.ochre, P.green, P.lamp,
      fc, fc.map((c) => c * 0.5), mixv(fc, [1, 1, 1], 0.42), mixv(fc.map((c) => c * 0.12), [0.01, 0.012, 0.012], 0.5), fc.map((c) => c * 0.55), wd, wt, wd.map((c) => c * 0.8), wd.map((c) => c * 0.6), mixv(wd, [1, 0.9, 0.75], 0.4), am];
    const arr = new Float32Array(84); list.forEach((c, i) => { arr[i * 3] = c[0]; arr[i * 3 + 1] = c[1]; arr[i * 3 + 2] = c[2]; });
    return { arr, P };
  }
  function uniforms(p) {
    const { arr, P } = palette(p), s = S, r = (a) => a.map((x) => x * s), l = lay, mo = !calm.matches, cam = r(l.cam); cam[0] = Math.round(cam[0]);
    const uL = new Float32Array(52), uT = T0 + dist, dep = clamp(o.depth / 100, 0, 1.3);
    strips.forEach((st, i) => { const z = SZ[i], k = Math.pow(z / 10, 1 - dep); uL[i * 4] = st.bot; uL[i * 4 + 1] = Math.max(st.h, 1); if (i === 4) return;
      const Q = (T0 + 12 + (uT - T0 - 12) * k) * cam[2] / z; uL[i * 4 + 2] = v === 0 ? Math.round(Q) : Q; uL[i * 4 + 3] = mo ? Math.min(v * 0.02 * k * cam[2] / z, 2 * (M - 8)) : 0; });
    return {
      uRes: [W, Hh], uOut: r(l.out), uGl: r(l.gl), uTab: r(l.tab), uCup: [l.cup[0] * s, l.cup[1] * s, l.cup[2] * s, l.cup[3] && o.tea ? 1 : 0], uRad: r(l.rad), uCam: cam, uSun: [l.sunX * s, (l.cam[1] - P.elev * l.cam[3]) * s, Math.max(3, 0.05 * l.cam[3]) * s],
      uT: T0 + dist, uT0: T0 + 12, uV: mo ? v : 0, uBlur: mo ? 1 : 0, uDepth: clamp(o.depth / 100, 0, 1.3), uHaze: clamp(o.haze / 100, 0, 1), uSeed: seed, uWs: Ws, uM: M, uSnap: v === 0 ? 1 : 0, uL,
      uDyn: [phi, th, mo ? shk * 0.0016 * Math.sin(dist * 0.37) : 0, mo ? shk * 0.0011 * Math.sin(dist * 0.61 + 1.3) : 0], uMisc: [P.lights, P.night, P.lampI, o.tea && l.table ? 1 : 0], uP: arr,
    };
  }
  const qOf = (z, T, U) => (U.uT0 + (T - U.uT0) * Math.pow(z / 10, 1 - U.uDepth)) * U.uCam[2] / z;
  const fillStrip = (i, U, rows) => {
    const st = strips[i]; if (!st.h) return;
    target(st.tex, Ws, st.h); gl.uniform1f(loc(fillP, 'uLay'), i); gl.uniform1f(loc(fillP, 'uYB'), st.bot);
    if (i === 4) { gl.disable(gl.SCISSOR_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3); st.valid = true; st.Tp = U.uT; return; }
    const Q = qOf(SZ[i], U.uT, U), lo = Math.floor(U.uGl[0] - U.uCam[0] + Q) - M, hi = Math.ceil(U.uGl[2] - U.uCam[0] + Q) + M;
    gl.uniform1f(loc(fillP, 'uLo'), lo); gl.enable(gl.SCISSOR_TEST);
    const spans = rows || !st.valid || lo > st.hi || hi < st.lo ? [[lo, hi]] : [...(hi > st.hi ? [[st.hi + 1, hi]] : []), ...(lo < st.lo ? [[lo, st.lo - 1]] : [])], [r0, r1] = rows || [0, st.h];
    for (const [a, b] of spans) {
      const n = b - a + 1, s0 = ((a % Ws) + Ws) % Ws;
      if (n >= Ws) { gl.scissor(0, r0, Ws, r1 - r0); gl.drawArrays(gl.TRIANGLES, 0, 3); continue; }
      gl.scissor(s0, r0, Math.min(n, Ws - s0), r1 - r0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (s0 + n > Ws) { gl.scissor(0, r0, s0 + n - Ws, r1 - r0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    }
    gl.disable(gl.SCISSOR_TEST); if (!rows) { st.valid = true; st.Tp = U.uT; st.lo = lo; st.hi = hi; }
  };
  function draw() {
    if (!lay || !W) return;
    const p = progress(), q = Math.round(p * STEPS);
    if (q !== stepQ || palQ === null) { const first = stepQ < 0; stepQ = q; palQ = q / STEPS; stillDirty = true; queue = first ? [] : strips.flatMap((st, i) => st.h && i !== 4 ? Array.from({ length: Math.ceil(st.h / 120) }, (_, b) => [i, b * 120, Math.min(st.h, b * 120 + 120)]) : []); }
    const U = uniforms(p), Uf = { ...U, uP: palette(palQ).arr };
    gl.bindVertexArray(vao); gl.disable(gl.BLEND);
    if (stillDirty) {
      stillDirty = false; gl.useProgram(stillP); put(stillP, Uf); target(stillTex, 2 * W, Hh);
      for (let pass = 0; pass < 2; pass++) { gl.viewport(pass * W, 0, W, Hh); gl.uniform1f(loc(stillP, 'uPass'), pass); gl.uniform1f(loc(stillP, 'uOff'), pass * W); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    }
    gl.useProgram(fillP); put(fillP, Uf);
    const F = lay.cam[2] * S, zg = CAMH * F / Math.max(strips[4].bot - lay.cam[1] * S, 1), dK = U.uDepth;
    strips.forEach((st, i) => { if (!st.h) return; const z = i === 4 ? zg : SZ[i]; if (!st.valid || Math.abs((U.uT - st.Tp) * Math.pow(z / 10, 1 - dK) * F / z) >= 3) fillStrip(i, U); });
    for (let budget = ROWS_PER_FRAME; queue.length && budget > 0;) { const [i, r0, r1] = queue.shift(); if (strips[i].valid) { fillStrip(i, U, [r0, r1]); budget -= (r1 - r0) * Ws; } }
    strips.forEach((st, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, st.tex || blank); });
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, stillTex); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, blank);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ptex, 0); gl.viewport(0, 0, 1, 1); gl.useProgram(probeP); put(probeP, U); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, Hh); gl.useProgram(mainP); put(mainP, U); gl.bindTexture(gl.TEXTURE_2D, ptex); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function invalidate() { strips.forEach((st) => { st.valid = false; }); queue = []; stillDirty = true; }
  function step(dt) {
    const g = clamp(o.drive / 100, 0.2, 2.2), push = acc; acc = 0;
    if (calm.matches) { if (push) { dist = Math.max(0, dist + Math.sign(push) * Math.min(Math.abs(push) * 0.02 + 2, 14)); } v = 0; return; }
    rate += (push / dt - rate) * (1 - Math.exp(-dt / 0.14));
    if (held) rate = Math.max(rate, held > 0 ? 1600 : -1600);
    const braking = rate < -60, vT = braking || rate < 40 ? 0 : VMAX * g * (1 - Math.exp(-rate / 1700));
    const aDec = (braking ? 6 : opening > 0 ? 3 : 4) * Math.min(1, v / 3) + 0.15;
    const goal = vT > v ? Math.min(4.2, (vT - v) * 2.2) : -Math.min(aDec, Math.max(0.15, (v - vT) * 2.5 + 0.15));
    const prev = v; aNow += clamp(goal - aNow, -9 * dt, 9 * dt); v = Math.max(0, v + aNow * dt);
    if (vT === 0 && v < 0.03 && !(opening > 0)) { v = 0; aNow = 0; }
    if (opening > 0) { opening -= dt; if (v < 0.03 || opening <= 0) { v = 0; aNow = 0; opening = 0; } }
    dist += v * dt; shk += ((v / 30) - shk) * Math.min(1, dt * 4);
    const a = (v - prev) / dt, sg = Math.floor(dist / 22); if (sg !== seg) { seg = sg; if (v > 2) phiV += (Math.sin(sg * 12.9898) * 0.5) * 0.5 * Math.min(1, v / 20); }
    const peq = -Math.atan(a / 9.81) * 1.4, w1 = 2 * Math.PI * 2.3, w2 = 2 * Math.PI * 3.4, n = Math.ceil(dt / 0.008), h = dt / n;
    for (let i = 0; i < n; i++) { phiV += (-w1 * w1 * (phi - peq) - 2 * 0.12 * w1 * phiV) * h; phi += phiV * h; thV += (-w2 * w2 * (th - peq * 0.12) - 2 * 0.25 * w2 * thV) * h; th += thV * h; }
  }
  const settled = () => v === 0 && !acc && !held && !dragging && Math.abs(phi) < 0.0015 && Math.abs(phiV) < 0.01 && Math.abs(th) < 0.0008 && Math.abs(thV) < 0.01 && Math.abs(rate) < 20 && !(opening > 0) && !queue.length;
  function tick(now) {
    frame = 0; const dt = clamp((now - (last || now - 16.7)) / 1000, 0.001, 0.05); last = now;
    if (!lay) { return; }
    step(dt); if (settled()) { phi = phiV = th = thV = 0; rate = 0; }
    draw();
    if (!settled()) wake(); else last = 0;
  }
  function wake() { if (seen && !frame) frame = requestAnimationFrame(tick); }
  // ---- input: the part only reads it, the page keeps its scroll
  const canScroll = () => document.scrollingElement && document.scrollingElement.scrollHeight > document.scrollingElement.clientHeight + 2;
  const lastTop = new WeakMap();
  addEventListener('scroll', (e) => {
    const t = e.target === document ? document.scrollingElement : e.target; if (!(t instanceof Element)) return; const top = t.scrollTop, was = lastTop.has(t) ? lastTop.get(t) : top; lastTop.set(t, top);
    if (t !== document.scrollingElement && root.contains(t)) return; if (top !== was) { acc += top - was; wake(); }
  }, { signal: off.signal, passive: true, capture: true });
  root.addEventListener('wheel', (e) => { if (canScroll()) return; acc += e.deltaY * (e.deltaMode === 1 ? 16 : 1); wake(); }, { signal: off.signal, passive: true });
  let px0 = 0;
  root.addEventListener('pointerdown', (e) => { if (e.button !== 0 || (worn && e.target.closest && e.target.closest('a,button,input,select,textarea'))) return; dragging = 1; px0 = e.clientX; try { root.setPointerCapture(e.pointerId); } catch (_) { /* no capture */ } }, { signal: off.signal });
  root.addEventListener('pointermove', (e) => { if (!dragging) return; acc += -(e.clientX - px0) * 1.7; px0 = e.clientX; wake(); }, { signal: off.signal });
  const drop = (e) => { dragging = 0; try { root.releasePointerCapture(e.pointerId); } catch (_) { /* no capture */ } wake(); };
  root.addEventListener('pointerup', drop, { signal: off.signal }); root.addEventListener('pointercancel', drop, { signal: off.signal });
  root.addEventListener('keydown', (e) => { const k = e.key; if (k === 'ArrowRight' || k === 'ArrowDown') held = 1; else if (k === 'ArrowLeft' || k === 'ArrowUp') held = -1; else return; if (calm.matches) acc += held > 0 ? 300 : -300; wake(); }, { signal: off.signal });
  root.addEventListener('keyup', (e) => { if (e.key.startsWith('Arrow')) { held = 0; wake(); } }, { signal: off.signal });
  root.addEventListener('blur', () => { held = 0; }, { signal: off.signal });
  // ---- life
  const watcher = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) { last = 0; wake(); } }, { threshold: 0 }); watcher.observe(root);
  let sizeTimer = 0; const resized = new ResizeObserver(() => { if (!lay) { fit(); return; } clearTimeout(sizeTimer); sizeTimer = setTimeout(() => { if (root.offsetWidth !== cssW || root.offsetHeight !== cssH) { fit(); wake(); } }, 60); }); resized.observe(root);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal: off.signal });
  document.fonts?.load('300 20px "Stack Sans Notch"', 'Mm').then(() => { if (lay) fitTitle(parseFloat(getComputedStyle(root).getPropertyValue('--sw')) || 100); }).catch(() => {});
  function roll() { if (calm.matches) return; v = 4.6; aNow = 0; opening = 2.1; wake(); }
  fit(); roll();

  return {
    update(next = {}) { o = { ...o, ...next }; readColours(); layout(); const s2 = JSON.stringify([o.time, o.depth, o.haze, o.frame, o.tea, pageC, lay.gl, lay.cam]); if (s2 !== sig) { sig = s2; invalidate(); } draw(); if (lay) wake(); },
    replay() { dist = Math.max(0, dist); roll(); },
    destroy() {
      off.abort(); resized.disconnect(); watcher.disconnect(); cancelAnimationFrame(frame); frame = 0; seen = false; clearTimeout(sizeTimer);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const clean = canvas.cloneNode(); clean.removeAttribute('width'); clean.removeAttribute('height'); canvas.replaceWith(clean);
      ['--sx', '--sy', '--sw', '--sh'].forEach((n) => root.style.removeProperty(n)); ['data-ready', 'data-worn', 'data-tiny', 'data-fallback'].forEach((n) => root.removeAttribute(n));
      const t = root.querySelector('[data-text="title"]'); if (t) { t.style.removeProperty('font-size'); t.hidden = false; }
    },
  };
}
