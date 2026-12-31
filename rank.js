// ネットのランキング。サーバーは server/ にあるもの。URL が空の間は、ゲームに何も出ない
window.BephRank=(()=>{const URL_=window.BEPH_RANK_URL||'',KEY='bephoria-rank',B={ready:!!URL_};let C=null,busy=null;
 let D;try{D=JSON.parse(localStorage.getItem(KEY))||{}}catch(e){D={}}D.pend=D.pend||{};D.sent=D.sent||{};
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(D))}catch(e){}},hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join(''),wait=ms=>new Promise(r=>setTimeout(r,ms));
 const id=async()=>D.k?hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('beaphoria:'+D.k))).slice(0,20):'';
 const call=async(path,body)=>{const a=new AbortController(),t=setTimeout(()=>a.abort(),9000);try{const r=await fetch(URL_+path,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,signal:a.signal,cache:'no-store',credentials:'omit',referrerPolicy:'origin'}),j=await r.json().catch(()=>({}));if(!r.ok){const e=Error(j.e||'http');e.s=r.status;throw e}return j}finally{clearTimeout(t)}};
 const boards=async()=>C||(C=await(await fetch('charts/rank.json?v=282')).json());
 B.joined=()=>B.ready&&!!D.on;
 B.board=async b=>(await boards())[b]||null;
 B.top=async b=>call('/top?b='+encodeURIComponent(b)+'&p='+await id());
 B.all=async()=>call('/all?p='+await id());
 B.join=async name=>{if(!D.k){D.k=hex(crypto.getRandomValues(new Uint8Array(16)));save()}await call('/name',{k:D.k,n:name});D.on=1;D.last=Date.now();save()};
 B.rename=async name=>{if(!B.joined())return;await gap();await call('/name',{k:D.k,n:name});D.last=Date.now();save()};
 B.leave=async()=>{if(D.k)await call('/bye',{k:D.k});D={pend:{},sent:{}};save()};
 const gap=()=>wait(Math.max(0,2700-(Date.now()-(D.last||0)))),LO='ech f';
 // 1曲終わるたびに呼ぶ。まだ送っていない、良くなった記録だけをためて送る。送れなければ次の機会に送り直す
 B.add=async r=>{if(!B.joined())return null;const c=await B.board(r.b);if(!c||r.c.reduce((a,b)=>a+b,0)>c[0])return null;const o=D.sent[r.b],p=D.pend[r.b],better=x=>!x||x.h!==c[1]||r.s>x.s||r.s===x.s&&LO.indexOf(r.l||'e')>LO.indexOf(x.l||'e');if(better(o)&&better(p)){D.pend[r.b]={h:c[1],c:r.c,m:r.m,s:r.s,l:r.l};save()}return r.b};
 B.flush=(name,want)=>busy=(busy||Promise.resolve()).catch(()=>{}).then(async()=>{let got=null;if(!B.joined())return got;const L=Object.keys(D.pend).sort((a,b)=>(b===want)-(a===want));for(const b of L){const p=D.pend[b];await gap();try{const r=await call('/score',{k:D.k,n:name,b,...p});D.sent[b]={h:p.h,s:p.s,l:p.l};delete D.pend[b];if(b===want)got=r}catch(e){if([400,404,409,413].includes(e.s))delete D.pend[b];else{save();throw e}}D.last=Date.now();save()}return got});
 B.pending=()=>Object.keys(D.pend).length;return B})();
