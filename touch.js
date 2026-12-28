// スマホ向け：ダブルタップ・ピンチでの拡大と、長押しで出るメニュー（コピー・画像の保存など）を止める
(function(){
 const field=e=>e.target&&e.target.closest&&e.target.closest('input,textarea,select');
 for(const ev of ['gesturestart','gesturechange','gestureend'])document.addEventListener(ev,e=>e.preventDefault(),{passive:false});
 document.addEventListener('dblclick',e=>{if(!field(e))e.preventDefault()},{passive:false});
 document.addEventListener('touchmove',e=>{if(e.touches&&e.touches.length>1)e.preventDefault()},{passive:false});
 document.addEventListener('contextmenu',e=>{if(!field(e))e.preventDefault()});
 document.addEventListener('selectstart',e=>{if(!field(e))e.preventDefault()});
 document.addEventListener('dragstart',e=>e.preventDefault());
 // 2回目のタップが速いと拡大する古い端末向け：タップ（指が動いていないとき）だけ自前でクリックにする
 let last=0,sx=0,sy=0,moved=false;
 document.addEventListener('touchstart',e=>{const t=e.touches&&e.touches[0];if(!t)return;sx=t.clientX;sy=t.clientY;moved=e.touches.length>1},{passive:true});
 document.addEventListener('touchmove',e=>{const t=e.touches&&e.touches[0];if(!t)return;if(Math.abs(t.clientX-sx)>10||Math.abs(t.clientY-sy)>10)moved=true},{passive:true});
 document.addEventListener('touchend',e=>{const n=Date.now(),fast=n-last<330;last=n;
  if(!fast||moved||field(e)||e.target.tagName==='CANVAS')return;
  const b=e.target.closest('button,a,label,.card');e.preventDefault();if(b&&!b.disabled)b.click()},{passive:false});
})();
