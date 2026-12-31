// BEAPHORIA：いつも最新の画面を開き、一度読んだ曲や画像は手元に置いておく
// ・ページ（html）は必ず先にネットを見る。つながらないときだけ、手元のものを使う
// ・?v= つきのファイルは中身が変わらないので手元を優先。ほかは手元を先に出し、裏で新しいものに入れかえる
const NAME='beph-1',root=new URL('./',self.location).href;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('beph-')&&k!==NAME)await caches.delete(k);await self.clients.claim()})()));
const put=async(key,res)=>{try{if(!res||res.status!==200||res.type==='opaque')return;const c=await caches.open(NAME),u=new URL(key);if(u.searchParams.has('v'))for(const q of await c.keys(key,{ignoreSearch:true}))if(q.url!==key)await c.delete(q);await c.put(key,res)}catch(e){}};
const net=(url,ms)=>{const f=fetch(url,{cache:'no-cache',credentials:'same-origin'});return ms?Promise.race([f,new Promise((_,n)=>setTimeout(()=>n(Error('timeout')),ms))]):f};
// 音の途中から（Range）の求めに、手元の全体から切り出して返す
async function part(res,range){const b=await res.arrayBuffer(),m=/bytes=(\d*)-(\d*)/.exec(range);if(!m)return new Response(b,{headers:{'Content-Type':res.headers.get('Content-Type')||'audio/mpeg'}});let a=m[1]?+m[1]:Math.max(0,b.byteLength-+m[2]),z=m[1]&&m[2]?Math.min(+m[2],b.byteLength-1):b.byteLength-1;if(a>=b.byteLength)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+b.byteLength}});return new Response(b.slice(a,z+1),{status:206,headers:{'Content-Type':res.headers.get('Content-Type')||'audio/mpeg','Content-Range':'bytes '+a+'-'+z+'/'+b.byteLength,'Content-Length':String(z-a+1),'Accept-Ranges':'bytes'}})}
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||!r.url.startsWith(root)||r.url.endsWith('/sw.js'))return;
 const u=new URL(r.url),range=r.headers.get('range');u.hash='';
 if(r.mode==='navigate'){const key=u.origin+u.pathname.replace(/index\.html$/,'');e.respondWith((async()=>{const c=await caches.match(key);try{const q=await net(u.href,c?5000:0);if(q.ok)e.waitUntil(put(key,q.clone()));return q}catch(x){return c||fetch(r)}})());return}
 const key=u.href;e.respondWith((async()=>{const c=await caches.match(key);
  if(range)return c?part(c,range):fetch(r);
  if(c){if(!u.searchParams.has('v'))e.waitUntil(net(key).then(q=>put(key,q)).catch(()=>{}));return c}
  const q=await fetch(r);if(q.status===200)e.waitUntil(put(key,q.clone()));return q})())});
