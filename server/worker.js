// BEAPHORIA ランキングのサーバー（Cloudflare Workers + D1）
// GET  /top?b=s4_3&h=ハッシュ&p=自分のid   譜面ごとの上位と自分の順位
// GET  /all?p=自分のid                      総合（譜面ごとの値の、高いほうから10個の平均）
// POST /score {k,n,b,h,c:[P,G,O,M],m,s,l}   スコアを送る
// POST /name  {k,n}   名前を変える      POST /bye {k}   自分の記録を全部消す
// 預かるのは、名前・スコア・日時だけ。k（ひみつの番号）は保存せず、そこから作ったidだけを持つ。
const SITE='https://richika317.github.io',CHARTS=SITE+'/BEAPHORIA/charts/rank.json',W=[1,.7,.4,0],TOP=50;
const SCR=[[0,-99],[650000,-4],[800000,-1.5],[900000,0],[950000,1],[990000,2],[1000000,2.5]];
export const rateOf=(lv,sc)=>{let v=-99;for(let i=1;i<SCR.length;i++){const[a,p]=SCR[i-1],[b,q]=SCR[i];if(sc>=a)v=p+(q-p)*Math.min(1,(sc-a)/(b-a))}return Math.max(0,lv+v)};
const NG=/fuck|\bshit\b|nigg|\bcunt\b|\brape\b|porn|hitler|死ね|殺す|ころす|^しね|ちんこ|ちんぽ|まんこ|セックス|レイプ|きちがい|キチガイ|https?:|www\./i;
export function cleanName(v){let n=String(v==null?'':v).normalize('NFKC').replace(/[\p{C}\p{Z}\u115f\u1160\u3164\uffa0]+/gu,' ').replace(/\p{M}{3,}/gu,'').trim();n=[...n].slice(0,12).join('').trim();return!n?'PLAYER':NG.test(n.replace(/[\s._\-*]/g,''))||NG.test(n)?null:n}
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
export const idOf=async k=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('beaphoria:'+k))).slice(0,20);
let CH=null,CT=0;
async function charts(env){if(CH&&Date.now()-CT<3e5)return CH;try{const r=await(env.fetchCharts?env.fetchCharts():fetch(CHARTS,{cf:{cacheTtl:120}}));if(r.ok){CH=await r.json();CT=Date.now()}}catch(e){}if(!CH)throw new E(503,'charts');return CH}
class E extends Error{constructor(s,m){super(m);this.s=s}}
const int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
async function player(db,k,name){if(typeof k!=='string'||!/^[0-9a-f]{32}$/.test(k))throw new E(400,'key');const id=await idOf(k),n=name===undefined?undefined:cleanName(name);if(n===null)throw new E(422,'name');return{id,n,row:await db.prepare('SELECT * FROM players WHERE id=?').bind(id).first()}}
const RK='SELECT COUNT(*) c FROM scores WHERE b=?1 AND h=?2 AND (s>?3 OR (s=?3 AND (at<?4 OR (at=?4 AND p<?5))))';
async function rankOf(db,b,h,x,p){return x?(await db.prepare(RK).bind(b,h,x.s,x.at,p).first()).c+1:0}
const ALL="WITH q AS(SELECT p,r,ROW_NUMBER() OVER(PARTITION BY p ORDER BY r DESC) k FROM scores),t AS(SELECT p,SUM(r)/10.0 v FROM q WHERE k<=10 GROUP BY p HAVING v>0),o AS(SELECT p,v,ROW_NUMBER() OVER(ORDER BY v DESC,p) k,COUNT(*) OVER() c FROM t) SELECT o.p,o.v,o.k,o.c,pl.name n FROM o JOIN players pl ON pl.id=o.p WHERE o.k<=?1 OR o.p=?2 ORDER BY o.k";
async function route(req,env){const u=new URL(req.url),db=env.DB,C=await charts(env);
 if(req.method==='GET'&&u.pathname==='/top'){const b=u.searchParams.get('b')||'',p=u.searchParams.get('p')||'',c=Object.hasOwn(C,b)&&C[b];if(!c)throw new E(404,'board');const h=c[1];
  const[a,n,me]=await db.batch([db.prepare('SELECT s.p,s.s,s.m,s.l,s.at,pl.name n FROM scores s JOIN players pl ON pl.id=s.p WHERE s.b=? AND s.h=? ORDER BY s.s DESC,s.at,s.p LIMIT '+TOP).bind(b,h),db.prepare('SELECT COUNT(*) c FROM scores WHERE b=? AND h=?').bind(b,h),db.prepare('SELECT s,m,l,at FROM scores WHERE b=? AND h=? AND p=?').bind(b,h,p)]);const x=me.results[0];
  return{n:n.results[0].c,top:a.results.map((r,i)=>({k:i+1,n:r.n,s:r.s,m:r.m,l:r.l,me:r.p===p||undefined})),me:x?{k:await rankOf(db,b,h,x,p),s:x.s,m:x.m,l:x.l}:null}}
 if(req.method==='GET'&&u.pathname==='/all'){const p=u.searchParams.get('p')||'',r=(await db.prepare(ALL).bind(TOP,p).all()).results,me=r.find(x=>x.p===p);return{n:r[0]?r[0].c:0,top:r.filter(x=>x.k<=TOP).map(x=>({k:x.k,n:x.n,v:Math.round(x.v*100)/100,me:x.p===p||undefined})),me:me?{k:me.k,v:Math.round(me.v*100)/100}:null}}
 if(req.method!=='POST')throw new E(404,'path');
 const tx=await req.text();if(tx.length>600)throw new E(413,'size');let j;try{j=JSON.parse(tx)}catch(e){throw new E(400,'json')}if(!j||typeof j!=='object')throw new E(400,'json');
 const now=Date.now(),day=Math.floor(now/864e5);
 if(u.pathname==='/bye'){const P=await player(db,j.k);await db.batch([db.prepare('DELETE FROM scores WHERE p=?').bind(P.id),db.prepare('DELETE FROM players WHERE id=?').bind(P.id)]);return{ok:1}}
 const P=await player(db,j.k,j.n),o=P.row;
 // 送りすぎを防ぐ：2.5秒に1回、1日600回まで
 if(o&&now-o.at<2500)throw new E(429,'fast');if(o&&o.day===day&&o.cnt>=600)throw new E(429,'day');
 const up=db.prepare('INSERT INTO players(id,name,at,day,cnt) VALUES(?1,?2,?3,?4,1) ON CONFLICT(id) DO UPDATE SET name=?2,at=?3,cnt=CASE WHEN day=?4 THEN cnt+1 ELSE 1 END,day=?4').bind(P.id,P.n,now,day);
 if(u.pathname==='/name'){await up.run();return{ok:1,n:P.n}}
 if(u.pathname!=='/score')throw new E(404,'path');
 const c=typeof j.b==='string'&&Object.hasOwn(C,j.b)&&C[j.b];if(!c)throw new E(404,'board');if(j.h!==c[1])throw new E(409,'old');
 const[T,h,,lv]=c,q=j.c;if(!Array.isArray(q)||q.length!==4||!q.every(v=>int(v,0,T)))throw new E(400,'count');
 const sum=q[0]+q[1]+q[2]+q[3],s=Math.floor(1e6*(q[0]*W[0]+q[1]*W[1]+q[2]*W[2])/T+1e-6);
 // 数えた判定から計算したスコアと合わないものは受け取らない
 if(sum>T||sum<1||!int(j.s,0,1e6)||Math.abs(j.s-s)>1||!int(j.m,0,sum-q[3])||(q[3]===0&&q[2]===0&&j.m<sum-q[3])||s<1)throw new E(400,'score');
 const l=q[3]===0&&sum===T?'f':sum===T&&['e','c','h'].includes(j.l)?j.l:'',r=rateOf(lv,s);
 // 高いほうを残す。同じ譜面でも、中身が変わったら新しく始める
 await db.batch([up,db.prepare("INSERT INTO scores(b,p,h,s,m,l,r,at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT(b,p) DO UPDATE SET at=CASE WHEN h<>?3 OR ?4>s THEN ?8 ELSE at END,m=CASE WHEN h<>?3 THEN ?5 ELSE MAX(m,?5) END,l=CASE WHEN h<>?3 OR INSTR('ech f',?6)>INSTR('ech f',l) OR l='' THEN ?6 ELSE l END,r=CASE WHEN h<>?3 OR ?4>s THEN ?7 ELSE r END,s=CASE WHEN h<>?3 OR ?4>s THEN ?4 ELSE s END,h=?3").bind(j.b,P.id,h,s,j.m,l,r,now)]);
 const x=await db.prepare('SELECT s,at FROM scores WHERE b=? AND p=?').bind(j.b,P.id).first(),n=(await db.prepare('SELECT COUNT(*) c FROM scores WHERE b=? AND h=?').bind(j.b,h).first()).c;
 return{ok:1,k:await rankOf(db,j.b,h,x,P.id),n,s:x.s,name:P.n}}
export default{async fetch(req,env){const og=req.headers.get('Origin')||'',H={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':og===SITE||/^http:\/\/localhost(:\d+)?$/.test(og)?og:SITE,'Vary':'Origin','X-Content-Type-Options':'nosniff'};
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...H,'Access-Control-Allow-Methods':'GET,POST','Access-Control-Allow-Headers':'Content-Type','Access-Control-Max-Age':'86400'}});
 try{return new Response(JSON.stringify(await route(req,env)),{headers:H})}catch(e){return new Response(JSON.stringify({e:e instanceof E?e.message:'server'}),{status:e instanceof E?e.s:500,headers:H})}}};
