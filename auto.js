// 追加した曲のための自動譜面：テンポと拍の位置を測り、16分のグリッドの上に譜面を作る
(()=>{
const CACHE=new WeakMap();
// 音の立ち上がりの強さを、低い音と高い音に分けて約3msきざみで測る
function env(buf){
 let o=CACHE.get(buf);if(o)return o;
 const sr=buf.sampleRate,n=buf.length,ch=Math.min(2,buf.numberOfChannels),hop=Math.round(sr*.003),F=Math.floor(n/hop),A=buf.getChannelData(0),B=ch>1?buf.getChannelData(1):A;
 const el=new Float32Array(F),eh=new Float32Array(F),rm=new Float32Array(F),a1=1-Math.exp(-2*Math.PI*150/sr),a2=1-Math.exp(-2*Math.PI*2500/sr);let l1=0,l2=0,h1=0;
 for(let f=0;f<F;f++){let a=0,b=0,c=0;for(let i=f*hop,e=i+hop;i<e;i++){const x=(A[i]+B[i])*.5;l1+=a1*(x-l1);l2+=a1*(l1-l2);h1+=a2*(x-h1);const h=x-h1;a+=l2*l2;b+=h*h;c+=x*x}el[f]=a/hop;eh[f]=b/hop;rm[f]=c/hop}
 const flux=(e,w)=>{let mx=1e-12;const s=new Float32Array(F),g=new Float32Array(F),q=new Float32Array(F);for(let f=0;f<F;f++){let v=0;for(let k=-w;k<=w;k++)v+=e[Math.max(0,Math.min(F-1,f+k))];s[f]=v/(2*w+1);if(s[f]>mx)mx=s[f]}
  for(let f=0;f<F;f++)g[f]=Math.log10(s[f]/mx+1e-4);for(let f=4;f<F;f++)q[f]=Math.max(0,g[f]-g[f-4]);return q};
 const lo=flux(el,3),hi=flux(eh,1),fl=new Float32Array(F);for(let f=0;f<F;f++)fl[f]=.6*lo[f]+hi[f];
 o={dt:hop/sr,F,lo,hi,fl,rm,dur:n/sr};CACHE.set(buf,o);return o}
function bands(buf,o,T){const sr=buf.sampleRate,n=buf.length,A=buf.getChannelData(0),B=buf.numberOfChannels>1?buf.getChannelData(1):A,fc=[60,120,240,480,960,1900,3800,7600].map(f=>1-Math.exp(-2*Math.PI*f/sr)),p=new Float64Array(8),q=new Float64Array(8),out=[];
 const nb=Math.floor((n/sr-o)/T)-1;for(let b=0,i=0;b<nb;b++){const e=Math.floor((o+(b+1)*T)*sr),s=Math.floor((o+b*T)*sr),E=new Float64Array(8);for(;i<e;i++){const x=(A[i]+B[i])*.5;let pr=0;for(let j=0;j<8;j++){p[j]+=fc[j]*(x-p[j]);q[j]+=fc[j]*(p[j]-q[j]);const v=q[j]-pr;pr=q[j];if(i>=s)E[j]+=v*v}}out.push(E.map(v=>Math.log10(v+1e-6)))}return out}
// 一定のテンポだと仮定して、BPM と最初の小節の位置（秒）を求める。hint＝入力されたBPM（なければ0）
function tempo(buf,hint){
 const E=env(buf),{dt,F,fl}=E;let m=0;for(let f=0;f<F;f++)m+=fl[f];m/=F;const W=Math.round(.35/dt),x=new Float32Array(F);{let s=0;for(let f=0;f<F+W;f++){if(f<F)s+=fl[f];if(f-2*W>=0)s-=fl[f-2*W];const c=f-W;if(c>=0&&c<F)x[c]=fl[c]-s/(2*W)}}
 // 拍の周波数の成分の大きさ（曲全体で足し合わせる）
 const X=(fr,s=0,e=F)=>{const w=2*Math.PI*fr*dt,cw=Math.cos(w),sw=Math.sin(w);let c=1,q=0,re=0,im=0;for(let f=s;f<e;f++){re+=x[f]*c;im-=x[f]*q;const t=c*cw-q*sw;q=q*cw+c*sw;c=t}return[re,im]};
 const mag=v=>Math.hypot(v[0],v[1]);
 const coh=b=>{const f=b/60;return mag(X(f))+mag(X(2*f))+mag(X(4*f))};
 let cand=[];
 if(hint>0)cand=[hint];
 else{
  // 自己相関でおおよその拍の長さをいくつか選ぶ
  const L=Math.ceil(2.6/dt),ac=new Float32Array(L);for(let k=Math.floor(.12/dt);k<L;k++){let s=0;for(let f=k;f<F;f+=2)s+=x[f]*x[f-k];ac[k]=s}
  const at=t=>{const p=t/dt,i=Math.floor(p),r=p-i;let v=0;for(let k=-1;k<=1;k++)v=Math.max(v,(ac[i+k]||0)*(1-r)+(ac[i+k+1]||0)*r);return v};
  const sc=[];for(let b=78;b<=190;b*=1.004){const T=60/b;sc.push([(at(T)+.8*at(2*T)+.8*at(4*T)+.5*at(T/2)+.3*at(T/4))*Math.exp(-.5*Math.pow(Math.log2(b/145)/.75,2)),b])}
  sc.sort((a,b)=>b[0]-a[0]);for(const[,b]of sc){if(cand.every(c=>Math.abs(c/b-1)>.02))cand.push(b);if(cand.length>=5)break}}
 let best=[-1,120];
 for(const c of cand){const r=hint>0?.012:.014;let loc=[-1,c];for(let b=c*(1-r);b<=c*(1+r);b+=c*.0004){const v=coh(b);if(v>loc[0])loc=[v,b]}
  for(let st=loc[1]*.0002;st>1e-4;st/=2.2)for(const b of [loc[1]-st,loc[1]+st]){const v=coh(b);if(v>loc[0])loc=[v,b]}
  loc[0]*=Math.exp(-.5*Math.pow(Math.log2(loc[1]/145)/.9,2));if(loc[0]>best[0])best=loc}
 let bpm=best[1];const f0=bpm/60;
 // ほぼ整数なら整数にそろえる（ずれが曲全体で10ms未満のときだけ）
 {const r=Math.round(bpm);if(Math.abs(bpm-r)/bpm*E.dur<.010)bpm=r}
 const T=60/bpm,v4=X(4/T),p4=-Math.atan2(v4[1],v4[0]);let ph=((p4/(2*Math.PI)*T/4)%(T/4)+T/4)%(T/4);
 const pick=(arr,per,off,w=.02)=>{let s=0,c=0;for(let t=off;t<E.dur-.1;t+=per){let m=0;for(let k=Math.floor((t-w)/dt);k<=(t+w)/dt;k++)m=Math.max(m,arr[k]||0);s+=m;c++}return s/Math.max(1,c)};
 // 4つの16分のうちどれが拍か、4つの拍のうちどれが小節の頭か
 let bb=0,bv=-1;for(let k=0;k<4;k++){const v=pick(fl,T,ph+k*T/4)+.35*pick(fl,T,ph+((k+2)%4)*T/4);if(v>bv){bv=v;bb=k}}
 // 小節の頭は、響き（8つの高さの帯）がいちばん大きく入れ替わる拍
 let o=ph+bb*T/4,mb=0;{const L=bands(buf,o,T),nb=L.length,V=[0,0,0,0];for(const w of [1,2,4]){const v=[0,0,0,0],c=[0,0,0,0];for(let k=w;k+w<=nb;k++){let d=0;for(let j=0;j<8;j++){let a=0,b=0;for(let i=0;i<w;i++){a+=L[k-1-i][j];b+=L[k+i][j]}d+=Math.abs(a-b)}v[k%4]+=d;c[k%4]++}const m=Math.max(...v.map((x,i)=>x/Math.max(1,c[i])));for(let i=0;i<4;i++)V[i]+=v[i]/Math.max(1,c[i])/(m||1)}for(let i=1;i<4;i++)if(V[i]>V[mb])mb=i}
 o+=mb*T;while(o-4*T>-.03)o-=4*T;
 const on=pick(fl,T/2,o),off=pick(fl,T/2,o+T/8);
 return{bpm:+bpm.toFixed(3),ofs:+(o-.005).toFixed(4),conf:on/(off+1e-6)}}

const lvOf=s=>s===0?0:s===8?1:s%4===0?2:s%2===0?3:4,GAP=[16,8,4,2,1];
const RATE=[1.2,2.5,4.2,6.6],HOLD=[.3,.21,.13,.06],CHR=[0,.05,.08,.13],SHP=[.66,.81,.83,.79,.76,.84,.93,.9],TP=[[1,2],[0,3],[0,2],[1,3],[0,2,1,3],[3,1,2,0],[1,0,2,3],[2,3,1,0],[0,1,2,3,2,1],[3,2,1,0,1,2],[0,2,1,3,2,0,3,1]];
function rand(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const runLim=(d,dt)=>d===0?(dt<.2?1:dt<.3?2:dt<.45?4:dt<.7?6:99):d===1?(dt<.12?1:dt<.2?3:dt<.3?5:dt<.45?8:99):d===2?(dt<.1?3:dt<.15?5:dt<.2?16:99):dt<.1?13:dt<.15?17:99;
function chart(buf,d,tp){
 const E=env(buf),T=60/tp.bpm,st=T/4,d0=tp.ofs,n=Math.floor((E.dur-.3-d0)/st/16)*16;if(n<64)return null;const nb=n/16,t=j=>d0+j*st;
 const win=(a,j,x,y)=>{let m=0;for(let k=Math.max(0,Math.floor((t(j)-x)/E.dt)),e=(t(j)+y)/E.dt;k<=e;k++)if(a[k]>m)m=a[k];return m};
 const norm=a=>{const q=[...a].sort((x,y)=>x-y)[Math.floor(a.length*.93)]||1;return a.map(v=>Math.min(1.4,v/q))};
 const K=norm(Array.from({length:n},(_,j)=>win(E.lo,j,.02,.03))),H=norm(Array.from({length:n},(_,j)=>win(E.hi,j,.02,.03)));
 // 小節ごとの音の大きさと盛り上がり
 const ld=Array.from({length:nb},(_,b)=>{let s=0,c=0;for(let k=Math.max(0,Math.floor(t(b*16)/E.dt));k<t(b*16+16)/E.dt&&k<E.F;k++){s+=E.rm[k];c++}return 10*Math.log10(s/Math.max(1,c)+1e-9)}),lm=Math.max(...ld);
 const dr=Array.from({length:nb},(_,b)=>{let s=0;for(let i=0;i<16;i++)s+=K[b*16+i]+H[b*16+i];return s/32}),rk=dr.map(v=>dr.filter(x=>x<v).length/Math.max(1,nb-1));
 const I0=ld.map((v,b)=>.5*Math.max(0,Math.min(1,(v-lm+12)/10))+.5*rk[b]),I=I0.map((v,b)=>.25*(I0[b-1]??v)+.5*v+.25*(I0[b+1]??v));
 let S=Array.from({length:n},(_,j)=>ld[j>>4]<lm-32||t(j)<.25?0:Math.max(.9*K[j]*(.5+.5*Math.min(1,H[j]/.3)),H[j]));
 // くり返しの小節どうしでならして、同じ所には同じノーツが来るようにする
 {const v=Array.from({length:nb},(_,b)=>S.slice(b*16,b*16+16)),nm=v.map(a=>Math.hypot(...a)),R=[];for(let b=0;b<nb;b++){let c=0;const s=new Array(16).fill(0);if(nm[b]>1e-6)for(let k=Math.max(0,b-8);k<Math.min(nb,b+9);k++)if(k!==b&&nm[k]>1e-6){let p=0;for(let i=0;i<16;i++)p+=v[b][i]*v[k][i];if(p/nm[b]/nm[k]>=.8){c++;for(let i=0;i<16;i++)s[i]+=v[k][i]}}for(let i=0;i<16;i++)R.push(c?.5*v[b][i]+.5*s[i]/c:v[b][i])}S=R}
 // 翼：8小節（長ければ4小節）ずつ見て、盛り上がっている所だけひらく
 const U=T*32>22?4:8,secs=[];for(let b=0;b+U<=nb;b+=U){let s=0;for(let i=0;i<U;i++)s+=I[b+i];secs.push([s/U,b])}
 const W=[];{const need=Math.max(1,Math.round(secs.length*.34)),cap=U===4?3:2,on=new Set();for(const[,b]of secs.filter(x=>x[1]>=Math.min(U,nb/4)).sort((a,b)=>b[0]-a[0])){if(on.size>=need)break;let a=b,e=b;while(on.has(a-U))a-=U;while(on.has(e+U))e+=U;if((e-a)/U+1<=cap)on.add(b)}
  for(const b of [...on].sort((a,b)=>a-b)){const l=W[W.length-1];if(l&&l[1]===b)l[1]=b+U;else W.push([b,b+U])}}
 const fh=[],ft=[];
 W.forEach(([a,b],m)=>{let side=m%2?5:4;const hold=(j,l)=>{fh.push([j,l,side]);side=9-side};
  for(let i=0;i<b-a;i++){const j=(a+i)*16,last=i===b-a-1;
   if(d===0){if(i%2===0)hold(j,12)}else if(d===1){if(i%4===0)ft.push(j);else if(last){hold(j,8);ft.push(j+12)}else hold(j,12)}
   else if(i%4===0){ft.push(j);hold(j+4,8)}else if(i%4===3){hold(j,8);ft.push(j+12)}else if(d===3&&i%4===2){hold(j,6);hold(j+8,6)}else hold(j,12)}});
 // サビの外にも、区切りと強い小節の頭にスペースの一打を置く
 for(let b=0;b<nb;b++){if(I[b]<.2||ld[b]<lm-30||W.some(([a,e])=>a<=b&&b<e))continue;const q=b%8,hot=I[b]>=.55;if(d===0?q===0:d===1?q%4===0:d===2?q%4===0||hot&&q%2===0:q%2===0||hot&&q===7)ft.push(b*16);if(d>=2&&hot&&q===7)ft.push(b*16+8);if(d===3&&hot&&(q===3||q===7))ft.push(b*16+12)}
 const under=(j,p=1)=>{for(const[s,l,k]of fh)if(s-p<=j&&j<=s+l)return k;return 0},fts=new Set(ft);
 // どの16分を使うか：強い音を、難易度ごとの細かさと連打の上限の中で選ぶ
 const fast=T<.36,w=[[1,.95,.8,fast?0:.25,0],[1,.95,.85,.9,0],[1,1,1,.92,.64],[1,1,1,1,fast?.86:.95]][d];
 const P=S.map((v,j)=>(d<=1&&(fts.has(j)||fts.has(j-1)||fts.has(j+1)))||(d>=2&&lvOf(j%16)===4&&under(j))?0:v*(.62+.38*I[j>>4])*(d>=2&&(j>>4)%8===7&&j%16>=8&&I[j>>4]>=.4?1.25:1)*[1.22,1.14,1.08,1,1][lvOf(j%16)]*w[lvOf(j%16)]);
 let gf=1;for(let l=0;l<5;l++)if(w[l]>0)gf=GAP[l];
 const constrain=s0=>{const s=s0.slice();if(d<=1)for(let j=0;j<n;j++)if(s[j]&&w[lvOf(j%16)]<1){const g=GAP[lvOf(j%16)];if(w[lvOf(j%16)]<.5&&!s[j-g]&&!s[j+g])s[j]=false}
  for(const g of [gf,2*gf,4*gf]){const lim=runLim(d,g*st);if(lim>=99)continue;for(let o=0;o<g;o++)for(let j=o,c=[];j<n+g;j+=g){if(j<n&&s[j]){c.push(j);if(c.length>lim){let x=c.length-1;for(let i=1;i<c.length;i++){const p=c[i],q=c[x];if(lvOf(p%16)>lvOf(q%16)||lvOf(p%16)===lvOf(q%16)&&P[p]<P[q])x=i}s[c[x]]=false;c=c.slice(x+1)}}else c=[]}}return s};
 let a0=-1,a1=0;for(let j=0;j<n;j++)if(S[j]>.2){if(a0<0)a0=j;a1=j}const nfx=fh.length+fts.size,want=Math.max(10,(Math.min(RATE[d],[9,9,2,2.88][d]/T)*(a1-a0)*st-nfx)/[1,1,1.05,1.1][d]);
 const thin=q=>{let lo=0,hi=Math.max(...q)+1e-6;for(let i=0;i<22;i++){const m=(lo+hi)/2;let c=0;for(const v of constrain(q.map(p=>p>=m)))if(v)c++;if(c>want)lo=m;else hi=m}return constrain(constrain(q.map(p=>p>=hi&&p>.1)))};
 const ns=Math.ceil(nb/4),b0=a0>>4,b1=(a1>>4)+1,goal=Array.from({length:ns},(_,q)=>{let g=0;for(let b=q*4;b<Math.min(nb,q*4+4);b++){let v=I[b];if(b>=b0&&b<b1){const u=Math.max(0,Math.min(7,(b-b0)/(b1-b0)*8-.5)),i=Math.floor(u),f=u-i,wi=W.findIndex(([a,e])=>a<=b&&b<e);v=.45*Math.min(1.1,v/.85)+.55*(SHP[i]*(1-f)+(SHP[i+1]??.9)*f);if(wi>=0)v=Math.max(v,wi===W.length-1?1:.87);if(I[b]<.3)v*=.55}g+=v}return g}),gs=goal.reduce((a,b)=>a+b,0)||1;
 let sel=null,bestE=1e9;const fm=new Array(ns).fill(1);for(let it=0;it<7;it++){const q=thin(P.map((p,j)=>p*fm[j>>6])),c=new Array(ns).fill(0);let tt=0;q.forEach((v,j)=>{if(v){c[j>>6]++;tt++}});let e=0;for(let i=0;i<ns;i++){const g=goal[i]/gs*tt;e+=Math.abs(c[i]-g);fm[i]=Math.max(.25,Math.min(4,fm[i]*Math.pow(Math.max(.6,Math.min(1.6,(g+2)/(c[i]+2))),.45)))}if(e<bestE){bestE=e;sel=q}}
 // リズムをそろえる：前に出たリズムで、その小節の音にもほぼ同じだけ合うものがあれば使う（8小節ごとの締めは変化を残す）
 {const cur=Array.from({length:nb},(_,b)=>{const c=[];for(let k=0;k<16;k++)if(sel[b*16+k])c.push(k);return c}),tol=[.08,.17,.12,.075][d],use=new Map(),od=v=>v.reduce((a,k)=>a+k%2,0);for(const c of cur)if(c.length)use.set(c.join(),(use.get(c.join())||0)+1);
  for(let it=0;it<2;it++){const done=[];for(let b=0;b<nb;b++){const c=cur[b],me=c.join();if(c.length<2||d>=1&&b%8===7){done.push(me);continue}const own=c.reduce((a,k)=>a+P[b*16+k],0),m=own/c.length;let bs=9,bk=null;
   for(const[key,n]of use){if(n<=0)continue;const v=key.split(',').map(Number);if(Math.abs(v.length-c.length)>Math.max(1,c.length/6|0)||v.some(k=>P[b*16+k]<=0||S[b*16+k]<.22)||d>=2&&od(v)<od(c))continue;const g=[1,2,3,4,8].filter(x=>b>=x&&done[b-x]===key);let loss=1-(v.reduce((a,k)=>a+P[b*16+k],0)+m*.8*(c.length-v.length))/Math.max(own,1e-9);if(key===me)loss-=.03;const sc=loss-(g.includes(2)||g.includes(4)?.12:g.includes(1)?.1:g.length?.08:0)-.025*Math.log2(1+Math.min(n,24));if(loss<=tol&&sc<bs){bs=sc;bk=v}}
   if(bk&&bk.join()!==me){use.set(me,use.get(me)-1);use.set(bk.join(),use.get(bk.join())+1);cur[b]=bk}done.push(cur[b].join())}}
  for(let j=0;j<n;j++)sel[j]=cur[j>>4].includes(j%16);
  // 音が鳴っているのに何も来ない時間を短くする
  const lim=[24,16,12,8][d],pad=d<=1?8:4,hv=[...new Set([...sel.map((v,j)=>v?j:-1).filter(j=>j>=0),...fts,...fh.flatMap(([a,l])=>[a,a+l])])].sort((a,b)=>a-b);for(let i=0;i<hv.length;i++){let a=hv[i];const e=hv[i+1]??n-1;while(e-a>lim){let k=-1,kv=.22;for(let j=a+pad;j<=Math.min(e-pad,a+lim);j++)if(j%4===0&&S[j]>.22&&P[j]>0&&ld[j>>4]>lm-26){const v=S[j]*[1.5,1.25,1][lvOf(j%16)];if(v>kv){kv=v;k=j}}if(k<0)break;sel[k]=true;a=k}}}
 const slots=[];sel.forEach((v,j)=>{if(v)slots.push(j)});if(slots.length<8)return null;
 const r=rand(n*31+d*7919+Math.round(tp.bpm*100)),LN={},hl={},chord=new Set();
 // 長押し：次のノーツまで間があって、音が鳴り続けている所
 const rms=(a,b)=>{let s=0,c=0;for(let k=Math.floor(t(a)/E.dt);k<t(b)/E.dt&&k<E.F;k++){s+=E.rm[k];c++}return s/Math.max(1,c)};
 {const C=[],rest=d===0&&T<.45?4:2;slots.forEach((a,i)=>{let nx=slots[i+1]??Math.min(n-1,a+24);if(d===0)for(const x of fts)if(x>a&&x<nx)nx=x;const g=nx-a;if(d<=1&&fts.has(a)||g<4+rest)return;let l=0;const r0=rms(a,a+2);while(l<Math.min(g-rest,d===3?12:16)&&rms(a+l,a+l+2)>r0*.22)l+=2;for(let k=0;k<=l+1;k++)if(under(a+k))return;
   if(l>=4&&l*st>=.3)C.push([rms(a+1,a+l)/(r0+1e-9)+(1-Math.min(1,K[a]))*.5+(lvOf(a%16)<=2?.15:0),a,l])});C.sort((x,y)=>y[0]-x[0]);for(const[,a,l]of C.slice(0,Math.round(HOLD[d]*slots.length)))hl[a]=l}
 if(d>=1){const pb={},ss=new Set(slots),C=[];for(const j of slots){const l=lvOf(j%16),nr=ss.has(j-1)||ss.has(j+1);if(hl[j]||under(j)||d<=2&&fts.has(j)||(d===1?l>1||ss.has(j-2)||ss.has(j+2)||I[j>>4]<.45:d===2?l>2||nr:l===4||nr&&l>2))continue;C.push([S[j]*(.6+.4*I[j>>4])+.3*Math.min(K[j],H[j])+(l===0?.2:l===1?.08:0),j])}
  C.sort((a,b)=>b[0]-a[0]);for(const[,j]of C){if(chord.size>=CHR[d]*slots.length)break;const b=j>>4;if((pb[b]||0)>=[0,1,2,4][d])continue;chord.add(j);pb[b]=(pb[b]||0)+1}}
 // 音の高さの目安：200〜1500Hzの波が1秒に何回ゆれるか。前後2小節の中での高さの順位を、左右のレーンに当てはめる
 const PT={};{const sr=buf.sampleRate,A=buf.getChannelData(0),B=buf.numberOfChannels>1?buf.getChannelData(1):A,c1=1-Math.exp(-2*Math.PI*200/sr),c2=1-Math.exp(-2*Math.PI*1500/sr),z={};
  for(const j of slots){const s0=Math.max(0,Math.floor((t(j)+.012)*sr)),e=Math.min(A.length,s0+Math.floor(Math.max(.07,st*.9)*sr));let l=0,h=0,h2=0,p=0,c=0;for(let i=Math.max(0,s0-800);i<e;i++){const x=(A[i]+B[i])*.5;l+=c1*(x-l);h+=c2*(x-l-h);h2+=c2*(h-h2);if(i>=s0&&(h2>=0)!==(p>=0))c++;p=h2}z[j]=Math.log2(c+1)}
  slots.forEach((j,i)=>{const v=[];for(let k=i;k>=0&&j-slots[k]<=32;k--)v.push(z[slots[k]]);for(let k=i+1;k<slots.length&&slots[k]-j<=32;k++)v.push(z[slots[k]]);if(v.length<4||H[j]>1&&K[j]>.6)return;const q=v.slice().sort((a,b)=>a-b);if(q[Math.floor(q.length*.88)]-q[Math.floor(q.length*.12)]<.25)return;let k=0;for(const x of v)k+=x<z[j]?1:x===z[j]?.5:0;PT[j]=Math.min(3,Math.floor(k/v.length*4))})}
 // レーン：低い音は左寄り、高い音は右寄り。速い所は階段やトリルにする
 let prev=1,fp=0,wk=1;slots.forEach((j,i)=>{const kick=K[j]>=Math.max(H[j],.35),sn=H[j]>.6&&K[j]>.4,par=(j>>6)%2;let l;
  if(kick&&!sn)l=d<=1?1-par:fp%3?1:0;else if(sn)l=d<=1?2+par:fp%3?2:3;else if(d<=1){l=prev+wk;if(l<0||l>3){wk=-wk;l=prev+wk}}else l=[1,2,0,3][fp%4];fp++;if(PT[j]!=null)l=PT[j];
  const dt=i?(j-slots[i-1])*st:9;if(d===0&&dt<2*T&&Math.abs(l-prev)>1)l=prev+Math.sign(l-prev);if(d===1&&dt<T&&Math.abs(l-prev)>2)l=prev+2*Math.sign(l-prev);if(l===prev&&dt<(d<=1?1.05:.55)*T)l=l===0||l<3&&(PT[j]??l)>=2?l+1:l-1;LN[j]=prev=l});
 if(d>=2)for(let i=0;i<slots.length;){let e=i;while(e+1<slots.length&&(slots[e+1]-slots[e])*st<=.2)e++;if(e-i>=2)for(let c=i;c<=e;c+=8){const pt=slots.slice(c,Math.min(e+1,c+8)),up=pt.length>2&&pt.every(j=>PT[j]!=null)?PT[pt[pt.length-1]]+PT[pt[pt.length-2]]-PT[pt[0]]-PT[pt[1]]:0,Q=up>=3?[[0,1,2,3],[0,2,1,3]]:up<=-3?[[3,2,1,0],[3,1,2,0]]:pt.length>4&&d<3?TP.filter(x=>x.length>2):TP,q=Q[Math.floor(r()*Q.length)],b=c>0?LN[slots[c-1]]:null;let o=0;if(b!=null)for(let k=0;k<q.length;k++)if(q[k]!==b&&(q[k]<2)!==(b<2)){o=k;break}pt.forEach((j,x)=>LN[j]=q[(x+o)%q.length])}i=e+1}
 {const by={},seen={};for(const j of slots)(by[j>>4]=by[j>>4]||[]).push(j%16);for(const bs of Object.keys(by).map(Number).sort((a,b)=>a-b)){const k=by[bs];if(k.length<3)continue;const key=k.join(),c=(seen[key]||[]).filter(c=>bs-c<=16&&(bs-c)%2===0).pop();if(c!=null&&k.filter(x=>{const p=PT[bs*16+x],q=PT[c*16+x];return p==null||q==null||Math.abs(p-q)<=1}).length>=.7*k.length)for(const x of k)LN[bs*16+x]=LN[c*16+x];(seen[key]=seen[key]||[]).push(bs)}}
 const mg=[.4,.31,.24,.155][d],RL={},last=[-9,-9,-9,-9],busy=[-9,-9,-9,-9],out=[];let pl=null;
 for(const j of slots){const tj=t(j),wt=[LN[j]];if(chord.has(j)){wt.push(3-LN[j]);const nr=new Set(out.filter(o=>tj-o.t<.56*T).map(o=>o.lane));if(wt.some(x=>nr.has(x))){const c=[[0,3],[1,2],[0,2],[1,3]].find(p=>!p.some(x=>nr.has(x)));if(c)wt.splice(0,2,...c)}}const fl_=[0,1,2,3].filter(l=>RL[l]&&RL[l][0]>=[3,2,4,4][d]&&tj-RL[l][1]<1.06*T);let al=[0,1,2,3];for(const[s,l,k]of fh)if(t(s)-.05<=tj&&tj<=t(s+l)+.1)al=al.filter(x=>d<=1?(k===4?x>1:x<2):(k===4?x>0:x<3));
  const got=[];wt.forEach((q,x)=>{const ok=(l,m)=>al.includes(l)&&!got.includes(l)&&tj>=busy[l]&&tj-last[l]>=m-1e-6;let l=q;if(!ok(l,mg)||fl_.includes(l)){let c=[0,1,2,3].filter(y=>ok(y,mg)&&!fl_.includes(y));if(!c.length)c=[0,1,2,3].filter(y=>ok(y,Math.max(.145,st*1.5)));if(!c.length)return;l=c.sort((a,b)=>Math.abs(a-q)-Math.abs(b-q)||((a<2)===(pl<2))-((b<2)===(pl<2)))[0]}
   got.push(l);const ln=x===0&&wt.length===1?(hl[j]||0)*st:0;out.push({t:tj,lane:l,len:ln});last[l]=tj+ln;busy[l]=tj+ln+(ln?.12:0)});for(let l=0;l<4;l++)RL[l]=got.includes(l)?[RL[l]&&tj-RL[l][1]<1.06*T?RL[l][0]+1:1,tj]:[0,-9];if(got.length)pl=got[0]}
 for(const[s,l,k]of fh)out.push({t:t(s),lane:k,len:l*st});for(const s of fts)out.push({t:t(s),lane:6,len:0});
 const N=out.filter(x=>x.t>=.2&&x.t+x.len<E.dur-.05).map(x=>({t:+x.t.toFixed(4),lane:x.lane,len:+x.len.toFixed(4)})).sort((a,b)=>a.t-b.t||a.lane-b.lane);
 return{bpm:tp.bpm,ofs:Math.round(d0*1000),wings:W.map(([a,b])=>[+t(a*16).toFixed(4),+t(Math.min(n-1,b*16)).toFixed(4)]),notes:N}}
window.BephAuto={tempo,chart};
})();
