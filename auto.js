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
const RATE=[1.15,1.9,3.8,6.4],TP=[[1,2],[0,3],[0,2],[1,3],[0,2,1,3],[3,1,2,0],[1,0,2,3],[2,3,1,0],[0,1,2,3,2,1],[3,2,1,0,1,2],[0,2,1,3,2,0,3,1]];
function rand(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const runLim=(d,dt)=>d===0?(dt<.2?1:dt<.45?3:dt<.7?8:99):d===1?(dt<.2?2:dt<.3?4:dt<.45?6:99):d===2?(dt<.1?3:dt<.15?5:99):dt<.1?9:99;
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
 const full=[.5,.27,.16,0][d],half=[.26,.15,.08,0][d],w=[4*T,2*T,T,T/2,T/4].map(v=>v>=full?1:v>=half?.45:0);if(d===3&&T<.36)w[4]=.8;
 const P=S.map((v,j)=>(d<=1&&fts.has(j))||(d===3&&lvOf(j%16)===4&&under(j))?0:v*(.55+.45*I[j>>4])*[1.25,1.15,1.08,1,1][lvOf(j%16)]*w[lvOf(j%16)]);
 let gf=1;for(let l=0;l<5;l++)if(w[l]>0)gf=GAP[l];
 const constrain=s0=>{const s=s0.slice();if(d<=1)for(let j=0;j<n;j++)if(s[j]&&w[lvOf(j%16)]<1){const g=GAP[lvOf(j%16)];if(!s[j-g]&&!s[j+g])s[j]=false}
  for(const g of [gf,2*gf,4*gf]){const lim=runLim(d,g*st);if(lim>=99)continue;for(let o=0;o<g;o++)for(let j=o,c=[];j<n+g;j+=g){if(j<n&&s[j]){c.push(j);if(c.length>lim){let x=c.length-1;for(let i=1;i<c.length;i++){const p=c[i],q=c[x];if(lvOf(p%16)>lvOf(q%16)||lvOf(p%16)===lvOf(q%16)&&P[p]<P[q])x=i}s[c[x]]=false;c=c.slice(x+1)}}else c=[]}}return s};
 let a0=-1,a1=0;for(let j=0;j<n;j++)if(S[j]>.2){if(a0<0)a0=j;a1=j}const nfx=fh.length+fts.size,want=Math.max(10,(Math.min(RATE[d],[9,9,2,2.88][d]/T)*(a1-a0)*st-nfx)/[1,1,1.05,1.1][d]);
 let lo=0,hi=Math.max(...P)+1e-6;for(let i=0;i<24;i++){const m=(lo+hi)/2;let c=0;for(const v of constrain(P.map(p=>p>=m)))if(v)c++;if(c>want)lo=m;else hi=m}
 let sel=constrain(P.map(p=>p>=hi&&p>.12));sel=constrain(sel);const slots=[];sel.forEach((v,j)=>{if(v)slots.push(j)});if(slots.length<8)return null;
 const r=rand(n*31+d*7919+Math.round(tp.bpm*100)),LN={},hl={},chord=new Set();
 // 長押し：次のノーツまで間があって、音が鳴り続けている所
 const rms=(a,b)=>{let s=0,c=0;for(let k=Math.floor(t(a)/E.dt);k<t(b)/E.dt&&k<E.F;k++){s+=E.rm[k];c++}return s/Math.max(1,c)};
 slots.forEach((a,i)=>{const g=(slots[i+1]??Math.min(n-1,a+24))-a;if(g<6||r()>.7)return;let l=0;const r0=rms(a,a+2);while(l<Math.min(g-(d<=1?4:2),24)&&rms(a+l,a+l+2)>r0*.3)l+=2;for(let k=0;k<=l+1;k++)if(under(a+k))return;if(l>=4&&l*st>=.4)hl[a]=l});
 if(d>=2){const pb={},ss=new Set(slots);for(const j of slots.slice().sort((a,b)=>S[b]-S[a])){const b=j>>4;if(I[b]<.62||(pb[b]||0)>=d-1||hl[j]||lvOf(j%16)>d||K[j]<.6||H[j]<.55||fts.has(j)||under(j)||d===2&&(ss.has(j-1)||ss.has(j+1)))continue;chord.add(j);pb[b]=(pb[b]||0)+1}}
 // レーン：低い音は左寄り、高い音は右寄り。速い所は階段やトリルにする
 let prev=1,fp=0,wk=1;slots.forEach((j,i)=>{const kick=K[j]>=Math.max(H[j],.35),sn=H[j]>.6&&K[j]>.4,par=(j>>6)%2;let l;
  if(kick&&!sn)l=d<=1?1-par:fp%3?1:0;else if(sn)l=d<=1?2+par:fp%3?2:3;else if(d<=1){l=prev+wk;if(l<0||l>3){wk=-wk;l=prev+wk}}else l=[1,2,0,3][fp%4];fp++;
  const dt=i?(j-slots[i-1])*st:9;if(d===0&&dt<2*T&&Math.abs(l-prev)>1)l=prev+Math.sign(l-prev);if(d===1&&dt<T&&Math.abs(l-prev)>2)l=prev+2*Math.sign(l-prev);LN[j]=prev=l});
 if(d>=2)for(let i=0;i<slots.length;){let e=i;while(e+1<slots.length&&(slots[e+1]-slots[e])*st<=.2)e++;if(e-i>=2)for(let c=i;c<=e;c+=8){const pt=slots.slice(c,Math.min(e+1,c+8)),q=TP[Math.floor(r()*TP.length)],b=c>0?LN[slots[c-1]]:null;let o=0;if(b!=null)for(let k=0;k<q.length;k++)if(q[k]!==b&&(q[k]<2)!==(b<2)){o=k;break}pt.forEach((j,x)=>LN[j]=q[(x+o)%q.length])}i=e+1}
 const mg=[0,.3,.24,.15][d],last=[-9,-9,-9,-9],busy=[-9,-9,-9,-9],out=[];let pl=null;
 for(const j of slots){const tj=t(j),wt=[LN[j]];if(chord.has(j))wt.push(3-LN[j]);let al=[0,1,2,3];for(const[s,l,k]of fh)if(t(s)-.05<=tj&&tj<=t(s+l)+.05)al=al.filter(x=>d<=1?(k===4?x>1:x<2):(k===4?x>0:x<3));
  const got=[];wt.forEach((q,x)=>{const ok=(l,m)=>al.includes(l)&&!got.includes(l)&&tj>=busy[l]&&tj-last[l]>=m-1e-6;let l=q;if(!ok(l,mg)){let c=[0,1,2,3].filter(y=>ok(y,mg));if(!c.length)c=[0,1,2,3].filter(y=>ok(y,st*1.5));if(!c.length)return;l=c.sort((a,b)=>Math.abs(a-q)-Math.abs(b-q)||((a<2)===(pl<2))-((b<2)===(pl<2)))[0]}
   got.push(l);const ln=x===0?(hl[j]||0)*st:0;out.push({t:tj,lane:l,len:ln});last[l]=tj+ln;busy[l]=tj+ln+(ln?.12:0)});if(got.length)pl=got[0]}
 for(const[s,l,k]of fh)out.push({t:t(s),lane:k,len:l*st});for(const s of fts)out.push({t:t(s),lane:6,len:0});
 const N=out.filter(x=>x.t>=.2&&x.t+x.len<E.dur-.05).map(x=>({t:+x.t.toFixed(4),lane:x.lane,len:+x.len.toFixed(4)})).sort((a,b)=>a.t-b.t||a.lane-b.lane);
 return{bpm:tp.bpm,ofs:Math.round(d0*1000),wings:W.map(([a,b])=>[+t(a*16).toFixed(4),+t(Math.min(n-1,b*16)).toFixed(4)]),notes:N}}
window.BephAuto={tempo,chart};
})();
