// 効果音の読み込み。音は se/ にあり、作り方は tools/make_se.py（CC0の録音素材を重ねたもの）
(()=>{const W=['h_tap','h_crisp','h_clap','h_kick','h_snare','h_snap','h_wood','h_glass','h_metal','h_hat','h_digi','space','mv','tick','ui','open','back','diff'],M=['ok','ready','wing','mile','f_ap','f_fc','f_cl','f_fl','rank','rec','mis'];
const B=window.BephAudio={buf:{},get:n=>B.buf[n]||null,
 // 音の中で「一撃」が鳴る位置（秒）。画面の動きと合わせるために使う
 at:{ready:.91,wing:.89,f_ap:.28,f_fc:.28,rank:.28}};
const O=window.OfflineAudioContext||window.webkitOfflineAudioContext;let dc=null;try{dc=new O(2,1,48000)}catch(e){}
const dec=a=>new Promise((ok,ng)=>{const p=dc.decodeAudioData(a,ok,ng);if(p&&p.catch)p.catch(ng)});
const one=async(n,x)=>{for(let i=0;i<2&&!B.buf[n];i++)try{const r=await fetch('se/'+n+x+'?v=210');if(!r.ok)throw 0;B.buf[n]=await dec(await r.arrayBuffer())}catch(e){await new Promise(r=>setTimeout(r,800))}};
B.ready=dc?Promise.all(W.map(n=>one(n,'.wav'))).then(()=>Promise.all(M.map(n=>one(n,'.mp3')))):Promise.resolve();
})();
