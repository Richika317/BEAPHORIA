// 効果音の読み込み。音は se/ にあり、作り方は tools/make_se.py（CC0の録音素材を重ねたもの）
(()=>{const W=['h_tap','h_crisp','h_clap','h_kick','h_snare','h_snap','h_wood','h_glass','h_metal','h_hat','h_digi','space','mv','tick','ui','open','back','diff'],M=['ok','ready','wing','mile','f_ap','f_fc','f_cl','f_fl','rank','rec','mis'];
const B=window.BephAudio={buf:{},get:n=>B.buf[n]||null,
 // 音の中で「一撃」が鳴る位置（秒）。画面の動きと合わせるために使う
 at:{ready:.91,wing:.89,f_ap:.28,f_fc:.28,rank:.28}};
const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;let dc=null;try{dc=new O(2,1,48000)}catch(e){}
const dec=a=>new Promise((ok,ng)=>{const p=dc.decodeAudioData(a,ok,ng);if(p&&p.catch)p.catch(ng)});
const one=async(n,x)=>{for(let i=0;i<2&&!B.buf[n];i++)try{const r=await fetch('se/'+n+x+'?v=285');if(!r.ok)throw 0;B.buf[n]=await dec(await r.arrayBuffer())}catch(e){await new Promise(r=>setTimeout(r,800))}};
// 出口：曲と効果音をここで混ぜる。合計が大きくなっても割れないように、上のほうだけなめらかに丸める（遅れは増えない）
const BUS=new WeakMap();B.out=c=>{let m=BUS.get(c);if(m)return m;m=c.createGain();const ws=c.createWaveShaper(),N=4097,v=new Float32Array(N),R=3,K=.72;for(let i=0;i<N;i++){const x=(i/(N-1)*2-1)*R,a=Math.abs(x);v[i]=Math.sign(x)*(a<=K?a:K+(.985-K)*Math.tanh((a-K)/(.985-K)))}m.gain.value=1/R;ws.curve=v;m.connect(ws);ws.connect(c.destination);BUS.set(c,m);return m};
// 効果音を鳴らす。打鍵音（g='hit'）は、同時に重なったら2つ目を小さく、次を叩いたら前の余韻をすばやく引っ込める
let prev=[],lastW=-9;
// 打鍵音の大きさをそろえる：低い音を軽く見た（耳に近い）50ミリ秒の強さで測り、標準の音との差の8割をならす
const HG=new WeakMap();
B.hitGain=b=>{let g=HG.get(b);if(g!=null)return g;const d=b.getChannelData(0),R=b.sampleRate,W=Math.floor(R*.05),a=Math.exp(-2*Math.PI*400/R),q=new Float32Array(d.length);let x=0,y=0,e=0,m=0;
 for(let i=0;i<d.length;i++){y=a*(y+d[i]-x);x=d[i];q[i]=y*y;e+=q[i];if(i>=W)e-=q[i-W];if(e>m)m=e}
 g=m>0?Math.max(.2,Math.min(1.3,Math.pow(B.HREF/Math.sqrt(m/W),.8))):1;HG.set(b,g);return g};B.HREF=.1304;
B.play=(c,buf,vol,when=0,rate=1,g='')=>{const s=c.createBufferSource(),v=c.createGain(),w=Math.max(when,c.currentTime);if(rate!==1)s.playbackRate.value=rate;s.buffer=buf;let k=g==='hit'?vol*B.hitGain(buf):vol;
 if(g){if(Math.abs(w-lastW)<.014)k*=g==='space'?.8:.4;else{for(const p of prev)try{p.gain.setTargetAtTime(0,w,p.sp?.05:.022)}catch(e){}prev=[];lastW=w}if(g==='space')k*=.82;v.sp=g==='space';prev.push(v)}
 v.gain.value=k;s.connect(v);v.connect(B.out(c));s.start(when);return s};
// 曲ごとの大きさをそろえる倍率。静かな所を除いた平均の大きさで決める
const LG=new WeakMap();B.gain=buf=>{let g=LG.get(buf);if(g)return g;const sr=buf.sampleRate,A=buf.getChannelData(0),C=buf.numberOfChannels>1?buf.getChannelData(1):A,st=Math.max(1,Math.round(sr/22050)),bl=Math.round(sr*.4/st),q=[],k=Math.exp(-2*Math.PI*180*st/sr);let e=0,n=0,x0=0,y=0;for(let i=0;i<A.length;i+=st){const x=(A[i]+C[i])*.5;y=k*(y+x-x0);x0=x;e+=y*y;if(++n>=bl){q.push(e/n);e=n=0}}
 const mx=Math.max(...q,1e-9),z=q.filter(v=>v>mx*.03);g=Math.max(.45,Math.min(2.5,B.REF/Math.sqrt(z.reduce((a,b)=>a+b,0)/Math.max(1,z.length))));LG.set(buf,g);return g};B.REF=.0855;
B.ready=dc?Promise.all(W.map(n=>one(n,'.wav'))).then(()=>Promise.all(M.map(n=>one(n,'.mp3')))):Promise.resolve();
})();
