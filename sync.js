// 曲のデコード位置のずれを測る。
// MP3 は、ブラウザによって先頭に入る無音の長さが少し違うことがあるので、
// 曲の一部分の「音の立ち上がり」を基準データ（charts/meta.js）と照らし合わせて、何秒ずれているかを返す。
window.decodeShift=function(buf,ref){try{
 const sr=buf.sampleRate,bin=ref.bin,N=ref.n,pad=60,a0=buf.getChannelData(0),a1=buf.numberOfChannels>1?buf.getChannelData(1):null;
 const raw=atob(ref.v),v=new Float32Array(N);for(let i=0;i<N;i++)v[i]=raw.charCodeAt(i);
 const M=N+2*pad+1,e=new Float32Array(M);
 for(let k=0;k<M;k++){const a=Math.round((ref.t0+(k-pad)*bin)*sr),b=Math.round((ref.t0+(k-pad+1)*bin)*sr);let s=0,c=0;
  for(let i=Math.max(0,a);i<b&&i<a0.length;i++){s+=Math.abs(a1?(a0[i]+a1[i])*.5:a0[i]);c++}e[k]=c?Math.sqrt(s/c):0}
 const d=new Float32Array(M-1);for(let k=0;k<M-1;k++)d[k]=Math.max(0,e[k+1]-e[k]);
 const sc=new Float32Array(2*pad+1);let bi=0;
 for(let L=-pad;L<=pad;L++){let s=0;for(let k=0;k<N;k++)s+=v[k]*d[k+pad+L];sc[L+pad]=s;if(s>sc[bi])bi=L+pad}
 let mean=0,sd=0;for(const x of sc)mean+=x;mean/=sc.length;for(const x of sc)sd+=(x-mean)*(x-mean);sd=Math.sqrt(sd/sc.length);
 if(!(sc[bi]-mean>5*sd)||!(sc[bi]>mean*1.15)||bi===0||bi===2*pad)return 0;   // はっきりした山がなければ補正しない
 const y0=sc[bi-1],y1=sc[bi],y2=sc[bi+1],fr=(y0-y2)/(2*(y0-2*y1+y2)||1);
 return (bi-pad+Math.max(-.5,Math.min(.5,fr)))*bin;
}catch(err){return 0}};
