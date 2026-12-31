// ボタンや演出の効果音。すべてその場で合成する（音の素材は使っていない）
(()=>{
const TP=Math.PI*2,hz=m=>440*Math.pow(2,(m-69)/12);
class K{constructor(c,len){this.sr=c.sampleRate;this.n=Math.ceil(this.sr*len);this.c=c;this.L=new Float32Array(this.n);this.R=new Float32Array(this.n);this.s=1234567}
 r(){this.s=(this.s*1664525+1013904223)>>>0;return this.s/2147483648-1}
 // 音：f0からf1へ動く。w＝0 正弦 1 のこぎり 2 矩形 3 倍音をずらした金属
 tone(t0,d,f0,f1,a,o={}){const sr=this.sr,i0=Math.floor(t0*sr),n=Math.min(this.n-i0,Math.floor(d*sr)),k=o.k||5/d,at=o.at||.002,w=o.w||0,p=o.pan||0,gl=Math.min(1,1-p),gr=Math.min(1,1+p),sp=o.sp||(d*.35);let P=0,Q=0,W=0,lp=0;const cut=o.lp?1-Math.exp(-TP*o.lp/sr):1;
  for(let i=0;i<n;i++){const t=i/sr,f=f1+(f0-f1)*Math.exp(-t/sp*3);P+=f/sr;let v;if(w===0)v=Math.sin(TP*P);else if(w===1){Q+=f*1.006/sr;W+=f*.994/sr;v=((P%1)+(Q%1)+(W%1))*.667-1}else if(w===2)v=(P%1)<.5?.7:-.7;else v=Math.sin(TP*P)*.5+Math.sin(TP*P*2.756)*.3+Math.sin(TP*P*5.404)*.16*Math.exp(-t*k*1.5)+Math.sin(TP*P*8.93)*.08*Math.exp(-t*k*3);
   lp+=cut*(v-lp);const e=Math.min(1,t/at)*Math.exp(-t*k)*Math.min(1,(d-t)*60)*a;v=lp*e;this.L[i0+i]+=v*gl;this.R[i0+i]+=v*gr}return this}
 // 風・こする音：帯域がc0からc1へ動く
 wind(t0,d,c0,c1,a,o={}){const sr=this.sr,i0=Math.floor(t0*sr),n=Math.min(this.n-i0,Math.floor(d*sr)),q=o.q||1.2,at=o.at||.003,k=o.k||0,p0=o.p0||0,p1=o.p1==null?p0:o.p1;let l1=0,b1=0,l2=0,b2=0;
  for(let i=0;i<n;i++){const u=i/n,t=i/sr,f=Math.min(sr*.2,c0*Math.pow(c1/c0,o.lin?u:Math.pow(u,.7))),g=2*Math.sin(Math.PI*f/sr),x=this.r();l1+=g*b1;b1+=g*(x-l1-b1/q);l2+=g*b2;b2+=g*(this.r()-l2-b2/q);
   const e=(o.sw?Math.sin(Math.PI*Math.pow(u,o.sw)):Math.min(1,t/at)*Math.exp(-t*k)*Math.min(1,(d-t)*80))*a,p=p0+(p1-p0)*u;this.L[i0+i]+=(b1*.8+b2*.2)*e*Math.min(1,1-p);this.R[i0+i]+=(b1*.2+b2*.8)*e*Math.min(1,1+p)}return this}
 // 低い打撃
 thud(t0,a=1,f=46,o={}){this.tone(t0,o.d||.55,o.f0||190,f,a,{k:o.k||7,sp:.09,at:.001});this.wind(t0,.05,5200,900,a*.5,{k:70,q:.8});return this}
 // きらめき：高い音をばらまく
 glit(t0,d,ms,n,a,o={}){for(let i=0;i<n;i++){const u=(i+Math.abs(this.r())*.6)/n,m=ms[Math.floor(Math.abs(this.r())*.999*ms.length)]+(o.up?Math.floor(u*2)*12:0);this.tone(t0+u*d,.34,hz(m),hz(m),a*(.5+.5*Math.abs(this.r()))*(1-u*.5),{k:15,at:.001,pan:this.r()*.7,w:i%3?0:3})}return this}
 chord(t0,d,ms,a,o={}){ms.forEach((m,i)=>this.tone(t0+(o.str||0)*i,d,hz(m),hz(m),a,Object.assign({w:1,lp:o.lp||3600,k:3/d,at:.004,pan:(i%2?1:-1)*.35*(i?1:0)},o)));return this}
 // 残響
 rev(mix=.25,size=1,fb=.76){for(const[X,off]of[[this.L,0],[this.R,23]]){const n=this.n,src=Float32Array.from(X),out=new Float32Array(n);for(const d0 of[1557,1617,1491,1422]){const d=Math.floor((d0+off)*size*this.sr/44100),b=new Float32Array(d);let p=0,lp=0;for(let i=0;i<n;i++){const y=b[p];lp+=.55*(y-lp);b[p]=src[i]+lp*fb;out[i]+=y*.25;if(++p>=d)p=0}}
   for(const d0 of[225,556]){const d=Math.floor((d0+off)*this.sr/44100),b=new Float32Array(d);let p=0;for(let i=0;i<n;i++){const y=b[p],x=out[i];b[p]=x+y*.5;out[i]=y-x*.5;if(++p>=d)p=0}}for(let i=0;i<n;i++)X[i]+=out[i]*mix}return this}
 out(peak){let m=0;const fo=Math.floor(this.sr*.03);for(let i=0;i<this.n;i++)m=Math.max(m,Math.abs(this.L[i]),Math.abs(this.R[i]));const k=peak/(m||1),b=this.c.createBuffer(2,this.n,this.sr);for(const[ch,X]of[[0,this.L],[1,this.R]]){const d=b.getChannelData(ch);for(let i=0;i<this.n;i++){const f=i>this.n-fo?(this.n-i)/fo:1;d[i]=Math.tanh(X[i]*k*1.25)/Math.tanh(1.25)*f}}return b}}
const S={
 // 選ぶ・動かす
 mv:c=>new K(c,.09).wind(0,.03,7000,3200,.8,{k:120,q:1.6}).tone(0,.07,2300,1700,.35,{k:60}).tone(0,.05,620,420,.3,{k:80}).out(.42),
 tick:c=>new K(c,.05).tone(0,.04,2600,2400,.5,{k:110}).wind(0,.02,8000,5000,.4,{k:200}).out(.26),
 ui:c=>new K(c,.3).wind(0,.03,6000,2200,.7,{k:110}).tone(0,.09,900,520,.45,{k:45}).tone(.012,.22,hz(88),hz(88),.32,{k:20,w:3}).tone(.03,.2,hz(95),hz(95),.14,{k:22}).rev(.16,.5,.5).out(.5),
 open:c=>new K(c,.6).wind(0,.24,700,6500,.55,{sw:1.6,q:1.4,p0:-.4,p1:.4}).tone(.1,.4,hz(76),hz(76),.24,{k:9,w:3}).tone(.15,.4,hz(83),hz(83),.24,{k:9,w:3}).tone(.02,.12,300,130,.4,{k:30}).rev(.3,.7,.62).out(.5),
 back:c=>new K(c,.5).wind(0,.2,5200,600,.5,{sw:.7,q:1.4,p0:.3,p1:-.3}).tone(.0,.3,hz(83),hz(83),.22,{k:14,w:3}).tone(.06,.3,hz(76),hz(76),.24,{k:12,w:3}).rev(.25,.6,.55).out(.46),
 diff:c=>new K(c,.5).wind(0,.05,5220,3500,.8,{k:60}).tone(0,.4,hz(81),hz(81),.4,{k:12,w:3}).tone(0,.3,hz(88),hz(88),.25,{k:14,w:3}).tone(0,.1,420,160,.5,{k:35}).rev(.3,.7,.6).out(.55),
 // 決定：低い一撃と、立ち上がる和音
 ok:c=>new K(c,1.7).thud(0,1,44,{d:.7,k:6}).wind(0,.5,1200,5220,.34,{sw:2.4,q:.9,p0:-.6,p1:.6}).chord(.0,1.2,[57,64,69,73,76],.13,{lp:4200}).tone(0,.9,hz(88),hz(88),.2,{k:4,w:3}).tone(.07,.9,hz(93),hz(93),.2,{k:4,w:3}).glit(.1,.6,[81,85,88,93,97],16,.12,{up:1}).rev(.34,1.1,.78).out(.86),
 ready:c=>new K(c,1.5).wind(0,.85,250,5200,.5,{sw:3,q:1,p0:0}).tone(0,.9,55,110,.3,{k:.4,at:.5,w:1,lp:700}).thud(.86,.8,50,{d:.5,k:9}).tone(.86,.5,hz(81),hz(81),.25,{k:8,w:3}).rev(.3,1,.74).out(.62),
 // 翼がひらく：下から上へ吹き抜ける風と、きらめき
 wing:c=>new K(c,1.6).wind(0,.7,400,5510,.6,{sw:2.2,q:.9,p0:-.8,p1:.2}).wind(.05,.75,500,5220,.5,{sw:2.4,q:1.1,p0:.8,p1:-.2}).thud(.42,.55,52,{d:.5,k:8}).glit(.4,.6,[76,81,83,88,93],20,.16,{up:1}).rev(.4,1.2,.8).out(.6),
 mile:c=>new K(c,.9).tone(0,.5,hz(88),hz(88),.3,{k:9,w:3}).tone(.06,.6,hz(95),hz(95),.3,{k:8,w:3}).glit(.08,.3,[95,100,103],7,.13).rev(.34,.9,.72).out(.42),
 // スペース：こすって（キュッ）、落とす（ドン）
 space:c=>new K(c,.62).wind(0,.055,900,6200,1.25,{k:6,q:3.2,at:.001}).wind(.045,.06,5200,1100,1.1,{k:14,q:3.2,at:.001}).tone(0,.05,240,980,.4,{k:10,w:1,sp:.05,lp:3800}).tone(.045,.06,900,260,.35,{k:22,w:1,sp:.06,lp:3800}).tone(.004,.5,230,47,1.2,{k:8.5,sp:.085,at:.001}).wind(0,.02,7000,3000,.7,{k:160}).rev(.1,.6,.45).out(.95),
 // 曲の終わり
 f_ap:c=>{const k=new K(c,3.2);k.thud(0,1,42,{d:.9,k:4.500});k.wind(0,.9,900,5800,.3,{sw:2,p0:-.7,p1:.7});[[0,[57,64,69,73,76,81]],[.26,[59,66,71,75,78,83]],[.52,[61,68,73,77,80,85,92]]].forEach(([t,m],i)=>{k.chord(t,i<2?.42:2.2,m,.11,{lp:5200,k:i<2?6:1.6});if(i)k.thud(t,.6,50,{d:.4,k:9})});return k.glit(.55,1.5,[85,89,92,97,101,104],46,.13).rev(.42,1.3,.82).out(.9)},
 f_fc:c=>{const k=new K(c,2.8);k.thud(0,1,44,{d:.8,k:5});k.wind(0,.7,900,5220,.3,{sw:2,p0:-.6,p1:.6});k.chord(0,.34,[57,64,69,73,76],.12,{lp:4800,k:7}).chord(.28,2,[62,69,74,78,81,86],.115,{lp:4800,k:1.8}).thud(.28,.6,50,{d:.4,k:9});return k.glit(.32,1.1,[86,90,93,98],28,.13).rev(.4,1.2,.8).out(.88)},
 f_cl:c=>new K(c,2.2).thud(0,1,46,{d:.7,k:6}).chord(0,1.7,[57,64,69,71,76],.12,{lp:4000,k:2.2}).tone(.02,1.2,hz(88),hz(88),.2,{k:4,w:3}).glit(.1,.6,[81,83,88,93],12,.12).rev(.36,1.1,.78).out(.82),
 f_fl:c=>new K(c,1.9).tone(0,1.5,92,38,.8,{k:2.4,sp:.9}).wind(0,1.1,3800,180,.42,{k:2.6,q:.9}).chord(.02,1.3,[45,51,57],.12,{lp:900,k:2.4}).rev(.35,1.3,.78).out(.72),
 // リザルト
 rank:c=>new K(c,1.9).wind(0,.16,500,7000,.5,{sw:4,q:1}).thud(.13,1.2,40,{d:.9,k:5}).tone(.13,1.2,hz(64),hz(64),.35,{k:4,w:3}).tone(.13,1.2,hz(71),hz(71),.28,{k:4,w:3}).tone(.13,1,hz(88),hz(88),.16,{k:5,w:3}).wind(.13,.4,5220,2500,.3,{k:9,q:.8}).rev(.4,1.3,.8).out(.92),
 rec:c=>new K(c,1.7).chord(0,.2,[69,73,76],.1,{k:12,lp:5000}).chord(.11,.2,[73,76,81],.1,{k:12,lp:5000}).chord(.22,1.2,[76,81,85,88],.1,{k:2.6,lp:5200}).glit(.24,.8,[88,93,97,100],22,.13).rev(.38,1.1,.78).out(.7),
 mis:c=>new K(c,1.2).tone(0,.5,hz(81),hz(81),.3,{k:8,w:3}).tone(.09,.5,hz(85),hz(85),.3,{k:8,w:3}).tone(.18,.9,hz(88),hz(88),.34,{k:5,w:3}).glit(.2,.4,[93,97,100],8,.1).rev(.34,1,.76).out(.6)
};
S.boom=S.rank;
window.BephSE={names:Object.keys(S),make:(c,n)=>(S[n]||S.ui)(c)};
})();
