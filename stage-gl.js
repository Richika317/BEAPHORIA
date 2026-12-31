// 背景と光の演出をGPU（WebGL2）で描く。使えない端末では window.BephGL.ok が false のままになり、簡易表示に切り替わる
(()=>{
const VS=`#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
const FS=`#version 300 es
precision highp float;out vec4 o;
uniform vec2 uR;uniform float uT,uCx,uHy,uJy,uU,uB,uZ,uWo,uK,uI,uD,uFar,uFl,uCfg,uSpd,uLane;uniform vec3 uA,uC,uA2,uC2,uS0,uS1,uS2,uTint;uniform int uScene,uGate,uPart,uHas,uRef;uniform float uHz,uBr;uniform vec2 uImg;uniform sampler2D uTex,uSpec;
#define PI 3.14159265
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.1;a*=.5;}return s;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float gate(vec2 g,float W,float H){
 if(uGate==1)return abs(length(g-vec2(0.,H*.42))-H*.62);
 if(uGate==2)return min(seg(g,vec2(W,0.),vec2(W,H)),seg(g,vec2(W,H),vec2(0.,H)));
 if(uGate==3)return min(min(seg(g,vec2(W*.86,0.),vec2(W*.78,H*.98)),seg(g,vec2(0.,H*.97),vec2(W*1.18,H*1.07))),seg(g,vec2(0.,H*.76),vec2(W*.98,H*.76)));
 if(uGate==4){vec2 c=vec2(-W*.45,H*.5);return g.y<H*.5?abs(g.x-W):abs(length(g-c)-W*1.45);}
 if(uGate==5)return min(seg(g,vec2(W*1.1,0.),vec2(0.,H*1.15)),seg(g,vec2(W*1.1,0.),vec2(W*.7,0.)));
 if(uGate==6)return min(seg(g,vec2(W*1.1,H*.42),vec2(0.,H*1.1)),seg(g,vec2(W*1.1,H*.42),vec2(0.,-H*.26)));
 if(uGate==7)return min(abs(length(g-vec2(0.,H*.42))-H*.62),abs(length(g-vec2(0.,H*.42))-H*.69));
 return min(seg(g,vec2(W,0.),vec2(W,H*.52)),min(seg(g,vec2(W,H*.52),vec2(W*.6,H)),seg(g,vec2(W*.6,H),vec2(0.,H))));}
vec3 sky(vec2 q,float r,float a,vec2 px){ // q:消失点からの位置（上が＋、画面の高さ＝1）
 vec3 g=mix(uS1,uS0,smoothstep(0.,.62,q.y));g=mix(g,uS2,smoothstep(0.,-.75,q.y));vec3 c=g;float t=uT;
 if(uScene==20){ // 描いた絵：下をそろえて敷き、拍でわずかに前へ出る
  if(uHas==1){float pt=step(uR.x,uR.y*1.1),ia=uImg.x/uImg.y,ar=uR.x/uR.y,kx=ar/ia*mix(1.,1.6,pt),ky=1.;float z=max(1.,kx);kx/=z;ky/=z;float zo=.96-.012*uK-.035*uWo;vec2 s=vec2(.5+(px.x-uCx)/uR.x*kx*zo,1.-(1.-px.y/uR.y)*ky);s.y=.5+(s.y-.5)*zo+.018;s.x=1.-abs(1.-abs(s.x));vec3 im=pow(texture(uTex,s).rgb,vec3(1.45));float l=dot(im,vec3(.3,.59,.11));c=(im*(.86+.16*uWo)+im*l*(.75*uK+.3*uWo))*mix(.45,1.,clamp(uI,0.,1.));}}
 else if(uScene==0&&uHas==1){vec2 s=px/uR;float ar=uR.x/uR.y,ia=uImg.x/uImg.y;vec2 k=ar>ia?vec2(1.,ia/ar):vec2(ar/ia,1.);vec2 vp=vec2(uCx/uR.x,uHy/uR.y);s=vp+(s-vp)*(1.-.035*uK-.05*uWo);vec3 im=texture(uTex,(s-.5)*k+.5).rgb;float l=dot(im,vec3(.3,.59,.11));im=mix(vec3(l),im,1.15);im=pow(im,vec3(1.9));c=im*(g*2.6+.05)+g*.25;}
 else if(uScene==1){ // 夜の街
  float f=exp(-abs(q.y)*5.);c=g+uA*.16*f;for(int i=0;i<3;i++){float fi=float(i),sc=7.+fi*5.,x=(q.x+t*.004*(3.-fi))*sc+fi*31.,id=floor(x),fx=fract(x),hh=(.06+.3*h1(id*3.1+fi*7.))*(1.25-fi*.28)*smoothstep(.02,.4,abs(q.x));float in_=step(q.y,hh)*step(-.02,q.y)*step(.04,fx)*step(fx,.96);vec3 b=uS2*(.5+fi*.25);vec2 w=vec2(fx*5.,q.y*90./(1.+fi*.3));float win=step(.34,fract(w.x))*step(.42,fract(w.y))*step(.62,h2(floor(w)+id*7.));b+=win*mix(uA,uC,h1(id+fi))*(.55-.13*fi)*(.7+.6*uK*step(.7,h1(id*9.)));b+=smoothstep(.05,.0,abs(fx-.05))*uA*.18+smoothstep(.012,0.,abs(q.y-hh))*uC*.5;c=mix(c,b,in_);}}
 else if(uScene==2){ // 宇宙
  vec2 u=q*2.1+vec2(t*.012,0.);float n=fbm(u+fbm(u*1.7+t*.02)*1.4),m=fbm(u*2.3-4.);c=g+uA*pow(n,2.6)*1.5+uC*pow(m,3.4)*1.7*smoothstep(.2,.8,n);for(int i=0;i<3;i++){float s=26.+float(i)*22.;vec2 z=q*s,id=floor(z),f=fract(z)-.5;float hs=h2(id+float(i)*9.);if(hs>.93){vec2 of=(vec2(h1(hs*91.),h1(hs*57.))-.5)*.6;float d=length(f-of);c+=vec3(1.,.96,.9)*smoothstep(.16,0.,d)*(.4+.6*sin(t*2.+hs*90.));}}
  vec2 pc=q-vec2(.62,.2);float d=length(pc);if(d<.17){float li=clamp(dot(normalize(vec3(pc,sqrt(.0289-d*d))),normalize(vec3(-.7,.55,.4))),0.,1.);c=mix(uS2*.2,uA*.9+.1,li*li)*(.7+.6*fbm(pc*22.*vec2(.4,2.)));}c+=uA*.35*exp(-abs(d-.17)*60.);}
 else if(uScene==3){ // 縞の太陽
  float d=length(q-vec2(0.,.13)),sun=smoothstep(.232,.228,d);float st=step(.0,q.y-.13)+step(.38,fract(q.y*46.-t*.25));vec3 s=mix(uC,vec3(1.,.92,.55),smoothstep(-.1,.34,q.y));c=g+uC*.35*exp(-max(0.,d-.23)*5.5);c=mix(c,s*1.05,sun*min(1.,st)*step(0.,q.y));for(int i=0;i<2;i++){float fi=float(i);float m=.035+.13*smoothstep(.1,.75,abs(q.x))*(.4+fbm(vec2(q.x*(5.+fi*4.)+fi*9.,fi)))-fi*.025;if(q.y<m&&q.y>-.01)c=mix(uS2*.7,c,.12)+uA*.6*smoothstep(.006,0.,m-q.y)+uA*.07;}}
 else if(uScene==4){ // 雲海
  float n=fbm(vec2(q.x*2.2+t*.02,q.y*4.5-t*.012)),m=fbm(vec2(q.x*4.+n*1.4,q.y*7.+t*.02));float cl=smoothstep(.38,.85,n*.65+m*.5);c=mix(g,uA*.62+uTint*.14,cl*(.35+.65*smoothstep(-.4,.4,q.y)));c+=uC*.5*exp(-r*4.2)+vec3(1.,.95,.85)*.35*exp(-r*11.);}
 else if(uScene==5){ // オーロラ
  c=g;for(int i=0;i<4;i++){float fi=float(i),y=.13+fi*.075+.06*sin(q.x*(2.3+fi*.7)+t*(.23+fi*.05)+fi*2.)+.035*sin(q.x*7.+t*.4+fi);float d=q.y-y;float w=exp(-max(0.,d)*(8.-fi))*smoothstep(-.015,.03,d)*(.55+.45*sin(q.x*46.+fi*9.+sin(q.x*13.+t)*2.));c+=mix(uA,uC,fract(fi*.37+q.x*.35+.5))*w*.42;}vec2 z=q*42.;if(h2(floor(z))>.95)c+=.5*smoothstep(.2,0.,length(fract(z)-.5));float m=.02+.12*smoothstep(.12,.8,abs(q.x))*(.35+fbm(vec2(q.x*6.,1.)));if(q.y<m)c=mix(uS2*.8+uA*.05,c,.08)+uA*.22*smoothstep(.01,0.,m-q.y);}
 else if(uScene==6){ // 月夜と花
  vec2 mc=q-vec2(-.34,.22);float d=length(mc);c=g+uA*.3*exp(-d*3.6);c=mix(c,vec3(1.,.93,.88)*(.86+.2*fbm(mc*16.)),smoothstep(.128,.124,d));float n=fbm(vec2(q.x*3.+t*.015,q.y*6.));c=mix(c,uA*.55+uS1*.4,smoothstep(.5,.85,n)*.55);for(int i=0;i<2;i++){float fi=float(i),s=fi*2.-1.;vec2 b=vec2(q.x*s-.42,q.y-.36);float br=fbm(b*vec2(7.,11.)+fi*5.);float k=smoothstep(.0,.42,q.x*s-.18)*smoothstep(-.02,.3,q.y);c=mix(c,mix(uA,uC,br)*(.45+.6*br),smoothstep(.48,.62,br)*k*.85);}}
 else if(uScene==7){ // 炎
  vec2 u=vec2(q.x*2.6,q.y*2.-t*.42);float n=fbm(u+fbm(u*1.9)*1.1),f=n*smoothstep(.35,-.95,q.y-.25*abs(q.x))*(1.2+.3*uK);c=g+mix(uC,uA,smoothstep(.34,.7,f))*pow(max(0.,f-.16),1.7)*2.;c+=vec3(1.,.8,.45)*pow(max(0.,f-.5),2.)*3.;}
 else if(uScene==8){ // 結晶のトンネル
  float z=.24/max(r,.02);vec2 u=vec2(a/PI*6.,z+t*uSpd*.22);float hx=0.;for(int i=0;i<2;i++){vec2 s=u*(1.+float(i));vec2 id=floor(s),f=fract(s);float hh=h2(id+float(i)*13.);float e=min(min(f.x,1.-f.x)*(r*2.6+.4),min(f.y,1.-f.y));float tr=f.x+f.y<1.?.55:1.;hx+=(.5-.18*float(i))*(hh*tr*.5+.9*smoothstep(.05,0.,e));}c=g+mix(uA,uC,.5+.5*sin(a*3.+z))*hx*smoothstep(.06,.7,r)*.8;}
 else if(uScene==9){ // 深海
  c=mix(uS2,uS0,smoothstep(-.5,.6,q.y));float ry=0.;for(int i=0;i<3;i++){float fi=float(i);ry+=pow(vn(vec2((q.x+q.y*.32)*(7.+fi*6.)+t*(.12+.05*fi),fi*7.)),3.);}c+=uA*ry*.5*smoothstep(-.5,.75,q.y);vec2 u=q*7.;float ca=0.;for(int i=0;i<3;i++){u+=vec2(sin(u.y+t*.7),cos(u.x+t*.6));ca+=1./length(vec2(sin(u.x),cos(u.y))*8.);}c+=uC*pow(ca*.62,2.4)*.5*smoothstep(.05,.7,abs(q.y)+.1);}
 else if(uScene==10){ // 水墨
  float n=fbm(q*3.);c=mix(uS1,uS0,.5+.5*n);float d=length(q-vec2(.36,.24));c=mix(c,uC*.95,smoothstep(.115,.108,d+.012*(fbm(q*30.)-.5)));for(int i=0;i<4;i++){float fi=float(i),m=.24-fi*.065+.2*(fbm(vec2(q.x*(2.2+fi)+fi*17.,fi*3.))-.5);float k=smoothstep(m+.004,m-.03,q.y);c=mix(c,mix(uS1*1.2,uS2,fi/3.),k*(.32+.17*fi)*smoothstep(m-.34,m-.01,q.y));}}
 else if(uScene==11){ // 回路のトンネル
  vec2 s=abs(q)/vec2(1.25,1.);float m=max(s.x,s.y),z=.22/max(m,.02)+t*uSpd*.25;float u=(s.x>s.y?q.y:q.x)/max(m,.001)*5.;vec2 k=vec2(u,z*2.);vec2 id=floor(k),f=fract(k);float hh=h2(id);float ln=hh<.5?abs(f.x-.5):abs(f.y-.5);float li=smoothstep(.055,.0,ln)*step(.25,h2(id+3.)),nd=smoothstep(.16,.1,length(f-.5))*step(.72,h2(id+8.));float pu=pow(fract(z*.5-t*.6+hh),8.);c=g+(uA*li*(.22+1.2*pu)+uC*nd*.9+uA*.4*smoothstep(.03,0.,min(f.y,1.-f.y))*.4)*smoothstep(.08,.6,m);}
 else if(uScene==13){ // 金の放射
  float k=a/PI*18.+t*.05;float w=abs(fract(k)-.5);c=g+uA*smoothstep(.26,.24,w)*.16*smoothstep(.05,.6,r)+uC*smoothstep(.02,0.,abs(w-.25))*.4*smoothstep(.1,.5,r);for(int i=1;i<6;i++){float R=float(i)*.17+.02*uK;c+=uC*smoothstep(.0035,0.,abs(r-R))*.75+uC*.12*exp(-abs(r-R)*70.);}}
 else if(uScene==14){ // 色ガラス
  vec2 u=vec2(a*2.6,log(max(r,.02))*2.4);vec2 id=floor(u),f=fract(u);float d1=9.,d2=9.;vec2 bi=vec2(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 n=vec2(x,y),pt=n+vec2(h2(id+n),h2(id+n+41.))-f;float d=dot(pt,pt);if(d<d1){d2=d1;d1=d;bi=id+n;}else if(d<d2)d2=d;}float e=sqrt(d2)-sqrt(d1);float hh=h2(bi);vec3 gl=hh<.33?uA:hh<.66?uC:uA2;c=mix(vec3(.01),gl*(.16+.3*h2(bi+5.)+.28*uK*step(.7,hh)),smoothstep(.02,.09,e))*smoothstep(.02,.5,r)*1.3+g*.35;}
 else if(uScene==15){ // 光の玉
  c=g;for(int i=0;i<3;i++){float s=3.2+float(i)*2.3;vec2 z=q*s+vec2(t*.05*(float(i)-1.),-t*.07),id=floor(z),f=fract(z)-.5;float hh=h2(id+float(i)*17.);vec2 of=(vec2(h1(hh*31.),h1(hh*77.))-.5)*.45;float d=length(f-of),R=.12+.2*hh;c+=mix(uA,uC,h1(hh*13.))*(.16*smoothstep(R,R-.03,d)+.2*smoothstep(.02,0.,abs(d-R+.015)))*step(.35,hh);}}
 else if(uScene==16){ // 雷雲
  float n=fbm(vec2(q.x*2.4+t*.05,q.y*4.+t*.02)),m=fbm(q*5.+n*2.);c=mix(g,uS2*.5+uA*.18,smoothstep(.3,.8,n))+uA*.14*pow(m,2.);float bt=floor(uB*.25),sd=h1(bt),ph=fract(uB*.25);float x=(sd<.5?-1.:1.)*(.32+.4*h1(bt+3.))+.07*(vn(vec2(q.y*9.,bt*7.))-.5)*2.+.02*(vn(vec2(q.y*40.,bt))-.5);float L=exp(-ph*9.)*step(-.02,q.y);c+=(uC*.02/(abs(q.x-x)+.004)+vec3(1.)*smoothstep(.004,0.,abs(q.x-x)))*L;c+=uC*.25*L*n;}
 return c;}
vec3 parts(vec2 px){vec3 c=vec3(0.);if(uPart==0)return c;for(int i=0;i<3;i++){float fi=float(i),s=5.+fi*4.;vec2 z=px/uR.y*s;float sp=(uPart==3||uPart==4)?-1.:1.;z.y-=sp*uT*(.34+.16*fi)*(1.+.8*uWo);z.x+=sin(uT*.5+fi+z.y*.7)*.35+uT*.12*(uPart==1?1.:.3);vec2 id=floor(z),f=fract(z)-.5;float hh=h2(id+fi*29.);if(hh<.62)continue;f-=(vec2(h1(hh*51.),h1(hh*23.))-.5)*.55;float an=uT*(hh-.8)*7.+hh*20.,ca=cos(an),sa=sin(an);vec2 g=mat2(ca,-sa,sa,ca)*f;float sz=.05+.07*h1(hh*7.),v=0.;vec3 k=mix(uA,uC,h1(hh*3.));
  if(uPart==1){g.y*=1.6+.9*sin(an*1.7);float d=length(g-vec2(0.,sz*.25))+length(g+vec2(0.,sz*.25));v=smoothstep(sz*2.1,sz*1.5,d)*.75;k=mix(uA,vec3(1.),.45);}
  else if(uPart==2)v=smoothstep(sz*.8,0.,length(f))*.7;
  else if(uPart==3)v=exp(-length(f)/sz*3.6)*1.5;
  else if(uPart==4)v=.55*smoothstep(.012,0.,abs(length(f)-sz))+.35*smoothstep(sz*.3,0.,length(f-vec2(-sz*.35,sz*.35)));
  else if(uPart==5)v=smoothstep(sz,sz*.86,max(abs(g.x),abs(g.y)))*.55;
  else if(uPart==6){float d=length(f);v=exp(-d/sz*4.)+.5*exp(-abs(f.x)*90.)*exp(-abs(f.y)*14.)+.5*exp(-abs(f.y)*90.)*exp(-abs(f.x)*14.);}
  else {float d=abs(g.x)*1.7+abs(g.y);v=smoothstep(sz*1.3,sz*1.2,d)*(g.x>0.?.75:.42);}
  c+=k*v*(.75-.16*fi);}return c;}
void main(){vec2 px=vec2(gl_FragCoord.x,uR.y-gl_FragCoord.y);float F=(px.y-uHy)/(uJy-uHy);vec2 q=vec2(px.x-uCx,(uScene==20?uR.y*.47:uHy)-px.y)/uR.y;float r=length(q),a=atan(q.y,q.x);
 vec3 A=mix(uA,uA2,uWo),C=mix(uC,uC2,uWo);vec3 c;
 if(uRef==1){ // 景色：地平線を画面の中ほどに置き、下は水面として映り込ませる
  vec2 s=vec2(px.x-uCx,uHz-px.y)/uR.y;float w=0.;if(s.y<0.){float d=-s.y;w=1.;s.x+=(vn(vec2(s.x*7.,30./(d+.06)+uT*1.3))-.5)*.055*(.3+d*2.4)+(vn(vec2(s.x*26.,90./(d+.05)-uT*2.))-.5)*.012;s.y=d*1.05;}
  c=sky(s,length(s),atan(s.y,s.x),px);if(w>.5){float d=s.y;c*=mix(.62,.2,smoothstep(0.,.55,d));c+=mix(uA,uTint,.4)*.16*exp(-d*13.);float gl=pow(vn(vec2(s.x*40.,70./(d+.08)-uT*1.7)),9.);c+=mix(uA,uC,.5)*gl*1.5*exp(-abs(s.x)*2.2)*exp(-d*2.);}
  else c+=mix(uTint,uA,.5)*.09*exp(-s.y*11.);}
 else c=sky(q,r,a,px);
 c*=uBr;
 // 奥からの光の筋
 {float n=vn(vec2(a*5.+uT*.10,1.))*vn(vec2(a*11.-uT*.07,5.));c+=mix(A,uTint,.5)*pow(n,1.6)*exp(-r*1.5)*(.42+.5*uWo+.5*uK)*uI*(uScene==20?.55:1.);}
 c+=mix(uTint,A,.35)*(.018+.03*uK+.012*uWo)/(abs(q.y)+.03)*exp(-abs(q.x)*(2.4-uWo))*uI*(uScene==20?.3:.8);
 // 風を切る光（奥から手前へ）
 for(int i=0;i<2;i++){float N=58.+float(i)*44.,k=a/(2.*PI)*N,id=floor(k),fx=fract(k)-.5,hh=h1(id+float(i)*77.);float ph=fract(hh*9.+uT*uSpd*(.32+.5*h1(id*3.3))*(1.+.9*uWo)),rr=.12+1.5*ph*ph*ph,len=.03+.34*ph*ph;float wd=fx*2.*PI/N*r;float v=smoothstep(rr-len,rr,r)*smoothstep(rr+.004,rr-.004,r)*smoothstep(.0016+.0016*ph,0.,abs(wd))*step(hh,.34+.32*uWo)*smoothstep(0.,.2,ph);c+=mix(vec3(1.),i==0?A:C,.62)*v*(.55+.75*uWo)*uI;}
 float sh=1.;
 if(F>.0){float z=uD*(1./max(F,.002)-1.),xw=abs(px.x-uCx)/(uU*F),bb=uB+z*uZ,fa=exp(-max(z,0.)/uFar*2.6),e=2.02+.87*uWo;
  // 床：つやのある面に、拍の線と奥行きの線が流れる
  float wet=fbm(vec2(xw*.8,bb*.35));if(uRef==0&&uScene!=20)c=mix(c,c*.5+mix(A,uTint,.5)*.05*wet,smoothstep(0.,.08,F)*uFl);
  float px1=1./(uU*F);float gx=abs(fract((xw-e)*.5+.5)-.5)*2.;c+=A*(smoothstep(px1*1.4,0.,gx)*.35+.05*exp(-gx*16.))*fa*uI*step(e+.3,xw)*uFl;
  float db=abs(fract(bb+.5)-.5),bar=1.-step(.5,abs(mod(floor(bb+.5),4.)));float pz=max(fwidth(bb),.0005);c+=mix(A,vec3(1.,.95,.85),bar*.6)*(smoothstep(pz*1.5,0.,db)*(.3+.6*bar)+.05*exp(-db*24.))*fa*uI*step(e,xw)*uFl;
  sh=mix(.22,1.,smoothstep(e,e+1.7,xw));sh=mix(1.,sh,smoothstep(0.,.05,F)*uLane);}
 // 光の柱と門（拍に合わせて手前へ来る）
 float zN=-uD*.55,gs=uWo>.5?2.:4.;vec3 ad=vec3(0.);
 if(uGate!=9){for(int i=0;i<7;i++){float kb=(ceil((uB+zN*uZ)/gs)+float(i))*gs,z=(kb-uB)/uZ;if(z>uFar*1.3)break;float Fk=1./(1.+max(z,-uD*.6)/uD),un=uU*Fk;vec2 g=vec2(abs(px.x-uCx),uHy+(uJy-uHy)*Fk-px.y)/un;float big=1.-step(.5,abs(mod(kb,16.)));float d=gate(g,4.1,big>.5?4.7:4.05),pp=1./un;float ft=exp(-max(z,0.)/uFar*2.)*smoothstep(uFar*1.3,uFar*.8,z)*(z<0.?max(0.,1.-z/zN):1.);vec3 k=mod(kb,8.)<.5?C:A;ad+=(vec3(1.)*smoothstep(pp*1.2+.022,.012,d)*.95+k*(smoothstep(.10,.02,d)*.8+.055/(d+.06)*exp(-d*1.1)))*ft*(.42+.5*uWo+.35*uK+.25*big);}}
 if(uScene!=20)for(int i=0;i<12;i++){float kb=ceil(uB+zN*uZ)+float(i),z=(kb-uB)/uZ;if(z>uFar*1.2)break;float Fk=1./(1.+max(z,-uD*.6)/uD),un=uU*Fk;vec2 g=vec2(abs(px.x-uCx),uHy+(uJy-uHy)*Fk-px.y)/un;float o2=mod(kb,2.),sp=texture(uSpec,vec2(fract(kb*.137+.05)*.8,.5)).r,hh=(1.2+1.3*o2)*(.55+1.5*sp),x=g.x-(5.5+1.5*o2);float d=length(vec2(x,max(0.,abs(g.y-hh*.5)-hh*.5)));float ft=exp(-max(z,0.)/uFar*2.4)*(z<0.?max(0.,1.-z/zN):1.);vec3 k=o2>.5?C:A;ad+=(vec3(1.)*smoothstep(.05,.02,d)*.7+k*(.03/(d+.05)*exp(-d*1.6)))*ft*(.28+.5*sp+.3*uWo);ad+=k*.10*exp(-abs(g.y)*9.)*exp(-abs(x)*1.1)*ft;}
 c+=ad*uI*sh*(uScene==20?.62:1.);c*=mix(1.,sh,.66);c+=parts(px)*uI*mix(.35,1.,smoothstep(.25,.9,abs(q.x)))*sh;
 // 周辺を締め、上の表示の後ろを暗くする
 vec2 v=(px/uR-.5);c*=1.-.62*dot(v,v)*1.6;c*=mix(.34,1.,smoothstep(0.,.17,px.y/uR.y));
 c+=mix(A,C,step(0.,q.x))*pow(abs(v.x)*2.,5.)*(.16*uK+.14*uWo)*uI;c+=mix(vec3(1.),C,.4)*uCfg*exp(-r*1.8);
 c=1.-exp(-c*1.36);c=mix(c,c*c*(3.-2.*c),.55);{float l=dot(c,vec3(.3,.59,.11));c=max(vec3(0.),mix(vec3(l),c,1.14));}c+=(h2(gl_FragCoord.xy+fract(uT))-.5)/200.;o=vec4(c,1.);}`;
// ---- 光の粒と閃光
const PV=`#version 300 es
in vec2 q;in vec2 iP;in vec2 iS;in vec4 iC;in vec4 iK;uniform vec2 uR;out vec2 u;out vec4 c;flat out vec3 k;
void main(){float s=sin(iK.x),o=cos(iK.x);vec2 d=q*iS;d=vec2(d.x*o-d.y*s,d.x*s+d.y*o);vec2 p=(iP+d)/uR*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);u=q;c=iC;k=iK.yzw;}`;
const PF=`#version 300 es
precision highp float;in vec2 u;in vec4 c;flat in vec3 k;out vec4 o;
float h(float n){return fract(sin(n*91.7)*43758.5453);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}
void main(){int T=int(k.x+.5);float t=k.y,sd=k.z,v=0.,w=0.,r=length(u);
 if(T==0){v=pow(max(0.,1.-r),2.6);w=pow(max(0.,1.-r*1.9),2.2);}
 else if(T==1){float y=abs(u.y),x=u.x*.5+.5;float tp=pow(x,1.7);v=exp(-y*y*14./(tp+.05))*tp*smoothstep(1.,.93,x);w=exp(-y*y*90.)*pow(x,3.)*smoothstep(1.,.95,x);}
 else if(T==2){float R=.86,d=r-R,a=atan(u.y,u.x),n=.55+.75*n1(a*7.+sd*40.)*n1(a*3.-sd*9.+t*5.);float th=mix(.10,.018,t);v=(exp(-abs(d)/th)*(d>0.?1.:.8)+.22*smoothstep(-.75,0.,d)*step(d,0.)*(1.-t))*n;w=exp(-abs(d)/(th*.28))*.9;}
 else if(T==3){float a=exp(-abs(u.y)*46.)*pow(max(0.,1.-abs(u.x)),2.),b=exp(-abs(u.x)*46.)*pow(max(0.,1.-abs(u.y)),2.);vec2 e=vec2(u.x+u.y,u.x-u.y)*.707;float d1=exp(-abs(e.y)*60.)*pow(max(0.,1.-abs(e.x)*2.2),2.)+exp(-abs(e.x)*60.)*pow(max(0.,1.-abs(e.y)*2.2),2.);v=a+b+.5*d1+.5*pow(max(0.,1.-r*1.6),3.);w=a*.9+b*.9+pow(max(0.,1.-r*4.),2.);}
 else if(T==4){float y=.5-u.y*.5;float x=abs(u.x);float s=.55+.45*n1(u.x*13.+sd*50.)+.35*n1(u.x*31.-sd*20.);v=exp(-x*x*4.2)*pow(max(0.,1.-y),1.9)*s*smoothstep(0.,.02,y)*(1.-smoothstep(.72,1.,x));w=exp(-x*x*60.)*pow(max(0.,1.-y),3.)*.7;}
 else if(T==5){float d=abs(u.x)*1.0+abs(u.y);float f=u.x*u.y>0.?1.:.45;f=mix(f,1.25,step(0.,u.x)*.4);v=smoothstep(1.,.94,d)*f*.8+.6*smoothstep(.07,0.,abs(d-.93));w=smoothstep(.5,0.,d)*.3+smoothstep(.05,0.,abs(d-.93))*.7;}
 else if(T==6){float y=abs(u.y),x=abs(u.x);v=exp(-y*9.)*pow(max(0.,1.-x),1.5);w=exp(-y*46.)*pow(max(0.,1.-x),1.2);}
 else if(T==7){float a=atan(u.y,u.x),d=r-.8;float ray=pow(n1(a*26.+sd*30.),3.);v=exp(-abs(d)*16.)*.9+ray*smoothstep(1.,.8,r)*smoothstep(.15,.8,r)*.75;w=exp(-abs(d)*70.);}
 else if(T==8){vec2 g=u;g.y*=1.5;float d=length(g-vec2(0.,.3))+length(g+vec2(0.,.3));v=smoothstep(1.7,1.35,d)*.85;w=smoothstep(1.5,.6,d)*.25;}
 else if(T==9){float d=max(abs(u.x),abs(u.y));v=smoothstep(.98,.92,d)*.7+.5*smoothstep(.1,0.,abs(d-.9));w=smoothstep(.08,0.,abs(d-.9))*.6;}
 else if(T==10){float d=abs(max(abs(u.x),abs(u.y))-.86);float th=mix(.12,.02,t);v=exp(-d/th);w=exp(-d/(th*.3));}
 else {float d=abs(abs(u.x)+abs(u.y)-.9);float th=mix(.12,.02,t);v=exp(-d/th);w=exp(-d/(th*.3));}
 vec3 l=(c.rgb*v+vec3(1.)*w)*c.a;l=min(l,vec3(1.));float m=max(l.r,max(l.g,l.b));o=vec4(l,m*.22);}`;
const sh=(g,t,s)=>{const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);if(!g.getShaderParameter(x,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(x));return x};
const pr=(g,v,f)=>{const p=g.createProgram();g.attachShader(p,sh(g,g.VERTEX_SHADER,v));g.attachShader(p,sh(g,g.FRAGMENT_SHADER,f));g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw new Error(g.getProgramInfoLog(p));const n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS),u={};for(let i=0;i<n;i++){const a=g.getActiveUniform(p,i);u[a.name]=g.getUniformLocation(p,a.name)}return{p,u}};
const hex=c=>Array.isArray(c)?c:[1,3,5].map(i=>parseInt(c.substr(i,2),16)/255);
const X=window.BephGL={ok:false,scale:.7,hex};
let bg,B,BQ,tex=null,spec,fx,E,EV,EB,N=0;const MAX=1400,ST=12,buf=new Float32Array(MAX*ST);let P=[];
X.init=(cb,cf)=>{try{
 if(/[?&]nogl/.test(location.search))return false;
 bg=cb.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'high-performance'});fx=cf.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false});if(!bg||!fx)return false;
 B=pr(bg,VS,FS);BQ=bg.createVertexArray();bg.bindVertexArray(BQ);const b=bg.createBuffer();bg.bindBuffer(bg.ARRAY_BUFFER,b);bg.bufferData(bg.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),bg.STATIC_DRAW);const l=bg.getAttribLocation(B.p,'p');bg.enableVertexAttribArray(l);bg.vertexAttribPointer(l,2,bg.FLOAT,false,0,0);
 spec=bg.createTexture();bg.bindTexture(bg.TEXTURE_2D,spec);bg.texImage2D(bg.TEXTURE_2D,0,bg.R8,64,1,0,bg.RED,bg.UNSIGNED_BYTE,new Uint8Array(64));for(const[a,v]of[[bg.TEXTURE_MIN_FILTER,bg.LINEAR],[bg.TEXTURE_MAG_FILTER,bg.LINEAR],[bg.TEXTURE_WRAP_S,bg.CLAMP_TO_EDGE],[bg.TEXTURE_WRAP_T,bg.CLAMP_TO_EDGE]])bg.texParameteri(bg.TEXTURE_2D,a,v);
 E=pr(fx,PV,PF);EV=fx.createVertexArray();fx.bindVertexArray(EV);const q=fx.createBuffer();fx.bindBuffer(fx.ARRAY_BUFFER,q);fx.bufferData(fx.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),fx.STATIC_DRAW);let k=fx.getAttribLocation(E.p,'q');fx.enableVertexAttribArray(k);fx.vertexAttribPointer(k,2,fx.FLOAT,false,0,0);
 EB=fx.createBuffer();fx.bindBuffer(fx.ARRAY_BUFFER,EB);fx.bufferData(fx.ARRAY_BUFFER,buf.byteLength,fx.DYNAMIC_DRAW);for(const[n,c,o]of[['iP',2,0],['iS',2,2],['iC',4,4],['iK',4,8]]){k=fx.getAttribLocation(E.p,n);fx.enableVertexAttribArray(k);fx.vertexAttribPointer(k,c,fx.FLOAT,false,ST*4,o*4);fx.vertexAttribDivisor(k,1)}
 fx.enable(fx.BLEND);fx.blendFunc(fx.ONE,fx.ONE);X.cb=cb;X.cf=cf;if(!X.ls){X.ls=1;for(const c of[cb,cf]){c.addEventListener('webglcontextlost',e=>{e.preventDefault();X.ok=false;cb.style.display=cf.style.display='none'});
  // GPUが戻ってきたら、作り直して元の表示へ
  c.addEventListener('webglcontextrestored',()=>{if(bg.isContextLost()||fx.isContextLost())return;tex=null;X.img=null;if(X.init(cb,cf)){cb.style.display=cf.style.display='';if(X.onback)X.onback()}})}}
 return X.ok=true}catch(e){console.warn('BephGL',e);return X.ok=false}};
X.image=im=>{if(!X.ok)return;try{tex=tex||bg.createTexture();bg.activeTexture(bg.TEXTURE0);bg.bindTexture(bg.TEXTURE_2D,tex);bg.texImage2D(bg.TEXTURE_2D,0,bg.RGBA,bg.RGBA,bg.UNSIGNED_BYTE,im);for(const[a,v]of[[bg.TEXTURE_MIN_FILTER,bg.LINEAR],[bg.TEXTURE_MAG_FILTER,bg.LINEAR],[bg.TEXTURE_WRAP_S,bg.CLAMP_TO_EDGE],[bg.TEXTURE_WRAP_T,bg.CLAMP_TO_EDGE]])bg.texParameteri(bg.TEXTURE_2D,a,v);X.img=[im.naturalWidth||im.width,im.naturalHeight||im.height]}catch(e){X.img=null}};
const size=(c,w,h,s)=>{const a=Math.max(2,Math.round(w*s)),b=Math.max(2,Math.round(h*s));if(c.width!==a||c.height!==b){c.width=a;c.height=b}};
// v：画面の状態、th：着せかえの設定
X.back=(v,th)=>{if(!X.ok)return;const g=bg,u=B.u,s=X.scale*Math.min(1.5,Math.max(1,(window.devicePixelRatio||1)*.75));size(X.cb,v.w,v.h,s);g.viewport(0,0,X.cb.width,X.cb.height);g.useProgram(B.p);g.bindVertexArray(BQ);
 const k=X.cb.height/v.h,f=(n,x)=>g.uniform1f(u[n],x),c=(n,x)=>g.uniform3fv(u[n],hex(x));g.uniform2f(u.uR,X.cb.width,X.cb.height);f('uT',v.time%1000);f('uCx',v.cx*k);f('uHy',v.hy*k);f('uJy',v.jy*k);f('uU',v.U*k);f('uB',((v.b0%1024)+1024)%1024);f('uZ',v.bz);f('uHz',v.h*(v.h>v.w?.4:.44)*k);f('uBr',th.br||1.5);g.uniform1i(u.uRef,th.ref?1:0);f('uWo',v.wo);f('uK',v.kick);f('uI',v.int);f('uD',v.D);f('uFar',v.far);f('uFl',th.floor==null?1:th.floor);f('uCfg',v.flash||0);f('uSpd',v.spd||1);f('uLane',v.lane==null?1:v.lane);
 c('uA',th.wc[0]);c('uC',th.wc[1]);c('uA2',th.wc[2]);c('uC2',th.wc[3]);c('uS0',th.sky[0]);c('uS1',th.sky[1]);c('uS2',th.sky[2]);g.uniform3fv(u.uTint,v.tint);g.uniform1i(u.uScene,th.scene);g.uniform1i(u.uGate,th.gate);g.uniform1i(u.uPart,th.part);g.uniform1i(u.uHas,X.img?1:0);if(X.img)g.uniform2f(u.uImg,X.img[0],X.img[1]);
 g.uniform1i(u.uTex,0);g.uniform1i(u.uSpec,1);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,tex);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,spec);if(v.spec)g.texSubImage2D(g.TEXTURE_2D,0,0,0,64,1,g.RED,g.UNSIGNED_BYTE,v.spec);g.drawArrays(g.TRIANGLES,0,3)};
// ---- 演出
const R=Math.random,add=o=>{if(P.length<MAX)P.push(o)};
const NK={spark:1,shard:5,petal:8,square:9};
X.clear=()=>{P=[]};
X.hit=(x,y,w,col,o={})=>{const n=performance.now(),k=o.k||1,big=o.big||1,W=w*big;
 add({T:0,x,y,sx:W*.95,sy:W*.42,c:col,a:.95*k,t0:n,L:170});add({T:3,x,y,sx:W*1.0,sy:W*.72,c:col,a:k,t0:n,L:230,gr:.35});
 add({T:4,x,y:y-W*1.05,sx:W*.52,sy:W*1.05,c:col,a:.85*k,t0:n,L:260});add({T:o.ring||2,x,y,sx:W*.42,sy:W*.17,c:col,a:.95*k,t0:n,L:330,gr:1.75,ez:1});add({T:o.ring||2,x,y,sx:W*.3,sy:W*.12,c:[1,1,1],a:.5*k,t0:n+45,L:300,gr:2.6,ez:1});
 add({T:6,x,y,sx:W*1.5,sy:W*.055,c:col,a:.9*k,t0:n,L:210,gr:.3});
 const m=o.n==null?18:o.n;for(let i=0;i<m;i++){const a=-Math.PI*(.06+.88*R()),v=W*(2.2+7.5*R()*R());add({T:1,x:x+(R()-.5)*W*.5,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:W*13,dr:3.4,st:1,sx:W*.12,sy:W*(.011+.014*R()),c:R()<.3?[1,1,1]:col,a:1,t0:n,L:240+330*R()})}
 const s=o.shard||5;for(let i=0;i<(o.ns==null?5:o.ns);i++){const a=-Math.PI*(.12+.76*R()),v=W*(1.6+3.6*R()),z=W*(.02+.034*R());add({T:s,x:x+(R()-.5)*W*.6,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:W*7,dr:2.2,sx:z,sy:z*(s===5?1.9:1),r:R()*6,vr:(R()-.5)*16,c:col,a:.9,t0:n,L:380+300*R(),tw:1})}};
X.hold=(x,y,w,col)=>{const n=performance.now();if(R()<.7){const a=-Math.PI*(.15+.7*R()),v=w*(2+4.5*R());add({T:1,x:x+(R()-.5)*w*.55,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,g:w*10,dr:3,st:1,sx:w*.1,sy:w*.012,c:col,a:.95,t0:n,L:220+240*R()})}
 add({T:0,x,y,sx:w*(.62+.08*R()),sy:w*.2,c:col,a:.34,t0:n,L:60});if(R()<.09)add({T:2,x,y,sx:w*.4,sy:w*.15,c:col,a:.7,t0:n,L:300,gr:1.3,ez:1})};
X.space=(x,y,w,h,col)=>{const n=performance.now();add({T:6,x,y,sx:w*.86,sy:h*.035,c:col,a:1,t0:n,L:380,gr:.25});add({T:6,x,y,sx:w*1.3,sy:h*.009,c:[1,1,1],a:1,t0:n,L:300,gr:.4});add({T:0,x,y,sx:w*.62,sy:h*.12,c:col,a:.8,t0:n,L:240});
 add({T:4,x,y:y-h*.17,sx:w*.56,sy:h*.17,c:col,a:.62,t0:n,L:330});add({T:7,x,y,sx:w*.4,sy:w*.12,c:col,a:.9,t0:n,L:560,gr:2.1,ez:1});add({T:2,x,y,sx:w*.34,sy:w*.1,c:[1,1,1],a:.6,t0:n+60,L:480,gr:2.4,ez:1});
 for(let i=0;i<64;i++){const u=(i+R())/64*2-1,v=h*(.5+1.7*R()*R());add({T:1,x:x+u*w*.5,y,vx:u*h*.75+(R()-.5)*h*.3,vy:-v,g:h*2.4,dr:2.6,st:1,sx:w*.02,sy:h*(.0014+.0018*R()),c:R()<.35?[1,1,1]:col,a:1,t0:n+R()*40,L:300+420*R()})}};
X.open=(w,h,cx,y,cA,cB)=>{const n=performance.now();for(let i=0;i<110;i++){const s=i%2?1:-1,a=R();add({T:i%5===0?5:1,x:cx+s*w*(.02+.02*R()),y:y+h*.02,vx:s*w*(.18+.9*R()),vy:-h*(.05+.55*R())+h*.6*a,g:h*.25,dr:.7,st:i%5?1:0,r:R()*6,vr:6,sx:i%5?w*.012:h*.006,sy:i%5?h*.0018:h*.012,c:i%3?cA:cB,a:1,t0:n+R()*260,L:620+700*R()})}add({T:7,x:cx,y,sx:w*.16,sy:h*.1,c:cA,a:.95,t0:n,L:820,gr:3.6,ez:1});add({T:6,x:cx,y,sx:w*.8,sy:h*.02,c:cB,a:1,t0:n,L:700,gr:.3})};
X.star=(x,y,s,col,a=1)=>add({T:3,x,y,sx:s,sy:s,c:col,a,t0:performance.now(),L:420,gr:.5});
X.rain=(w,h,cols,n=70)=>{const t=performance.now();for(let i=0;i<n;i++)add({T:R()<.6?5:1,x:R()*w,y:-h*.05-R()*h*.2,vx:(R()-.5)*w*.06,vy:h*(.25+.5*R()),g:h*.12,dr:.25,st:0,r:R()*6,vr:(R()-.5)*9,sx:h*.0055*(.6+R()),sy:h*.011*(.6+R()),c:cols[i%cols.length],a:.9,t0:t+R()*900,L:1600+900*R(),tw:1})};
X.fore=(w,h)=>{if(!X.ok)return;const g=fx,n=performance.now(),s=Math.min(1.5,window.devicePixelRatio||1)*(X.scale<.6?.75:1);size(X.cf,w,h,s);g.viewport(0,0,X.cf.width,X.cf.height);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);N=0;const Q=[];
 for(const p of P){const e=n-p.t0;if(e>=p.L)continue;Q.push(p);if(e<0)continue;const t=e/p.L,d=e/1000;let x=p.x,y=p.y,sx=p.sx,sy=p.sy,r=p.r||0,a=p.a;
  if(p.vx!==undefined){const k=p.dr,q=(1-Math.exp(-k*d))/k;x+=p.vx*q;y+=p.vy*q+p.g*d*d*.5;if(p.st){const vx=p.vx*Math.exp(-k*d),vy=p.vy*Math.exp(-k*d)+p.g*d;r=Math.atan2(vy,vx);sx*=.25+Math.min(2.6,Math.hypot(vx,vy)/(Math.hypot(p.vx,p.vy)+1)*2.2)}else r+=p.vr*d;a*=1-t*t*t;if(p.tw)a*=.62+.38*Math.sin(d*26+p.r*9)}
  else a*=Math.pow(1-t,1.5);if(p.gr){const q=p.ez?1-Math.pow(1-t,3):t;sx*=1+p.gr*q;sy*=1+p.gr*q}
  const o=N++*ST;buf[o]=x;buf[o+1]=y;buf[o+2]=sx;buf[o+3]=sy;buf[o+4]=p.c[0];buf[o+5]=p.c[1];buf[o+6]=p.c[2];buf[o+7]=a;buf[o+8]=r;buf[o+9]=p.T;buf[o+10]=t;buf[o+11]=(p.t0*.013)%1;if(N>=MAX)break}
 P=Q;if(!N)return;g.useProgram(E.p);g.bindVertexArray(EV);g.uniform2f(E.u.uR,w,h);g.bindBuffer(g.ARRAY_BUFFER,EB);g.bufferSubData(g.ARRAY_BUFFER,0,buf,0,N*ST);g.drawArraysInstanced(g.TRIANGLE_STRIP,0,4,N)};
})();
