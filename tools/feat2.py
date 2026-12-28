"""Cleaner slot features: band SuperFlux (short window) for drums, harmonic flux + f0 salience (long window) for melody."""
import numpy as np,pickle,sys
from scipy import ndimage
from tempo import load,band_env,SR
from feat import stft
def bands(fq,lo,hi,nb):
    edges=np.geomspace(lo,hi,nb+1); return [np.nonzero((fq>=a)&(fq<b))[0] for a,b in zip(edges,edges[1:])]
def superflux(S,fq,lo,hi,nb,lag=2):
    B=np.array([S[i].sum(0) if len(i) else np.zeros(S.shape[1]) for i in bands(fq,lo,hi,nb)]); B=np.log1p(20*B/(np.percentile(B,95)+1e-9))
    ref=ndimage.maximum_filter1d(B,3,axis=0); d=np.zeros_like(B); d[:,lag:]=np.maximum(0,B[:,lag:]-ref[:,:-lag]); return d.sum(0)
def adapt(v,dt,med_s=.45,scale_s=6):
    m=ndimage.median_filter(v,size=max(3,int(med_s/dt)|1)); r=np.maximum(0,v-m)
    sc=ndimage.percentile_filter(r,92,size=max(5,int(scale_s/dt)|1)); return r/(sc+.15*np.percentile(r,95)+1e-9)
def run(sid):
    f=pickle.load(open(f'/home/claude/an/{sid}.pkl','rb')); x=load(f'/home/claude/bephoria/songs/{sid}.mp3'); x/=np.max(np.abs(x))+1e-9
    n1,h1=512,128; S1=stft(x,n1,h1); f1=np.arange(S1.shape[0])*SR/n1; t1=np.arange(S1.shape[1])*h1/SR; dt1=h1/SR
    P1=ndimage.median_filter(S1,size=(9,1)); H1=ndimage.median_filter(S1,size=(1,17)); Sp=S1*(P1**2/(P1**2+H1**2+1e-12))
    mid=adapt(superflux(Sp,f1,200,3500,14),dt1); high=adapt(superflux(Sp,f1,5000,11000,6),dt1)
    le=band_env(x,None,140,30); d=np.zeros_like(le); d[6:]=np.maximum(0,np.sqrt(le[6:])-np.sqrt(le[:-6])); low=adapt(d,.001)
    n2,h2=2048,256; S2=stft(x,n2,h2); f2=np.arange(S2.shape[0])*SR/n2; t2=np.arange(S2.shape[1])*h2/SR; dt2=h2/SR
    H2=ndimage.median_filter(S2,size=(1,13)); P2=ndimage.median_filter(S2,size=(13,1)); Hs=S2*(H2**2/(H2**2+P2**2+1e-12))
    mel=adapt(superflux(Hs,f2,180,4000,52,lag=2),dt2)
    sel=(f2>=150)&(f2<=4000); henv=Hs[sel].sum(0); henv/=np.percentile(henv,95)+1e-9
    # f0 salience (harmonic summation) on a log grid
    cand=np.geomspace(140,1100,144); idx=np.array([[min(len(f2)-1,int(round(c*h*n2/SR))) for h in (1,2,3,4)] for c in cand]); wh=np.array([1,.8,.6,.5])
    f.update(low=low,mid=mid,high=high,mel=mel,henv=henv,t1=t1,t2=t2,Hs=Hs.astype(np.float32),cand=cand,idx=idx,wh=wh)
    pickle.dump(f,open(f'/home/claude/an/{sid}.f2.pkl','wb')); return f
if __name__=='__main__':
    for sid in sys.argv[1:]:
        f=run(sid); T=f['T']; st=T/4; d0=f['ph']; t=d0+st*np.arange(int((f['dur']-1)/st))
        lv=np.array([0 if s==0 else 1 if s==8 else 2 if s%4==0 else 3 if s%2==0 else 4 for s in np.arange(len(t))%16])
        def g(arr,tt,ta,a,b): return np.array([arr[np.searchsorted(ta,x-a):max(np.searchsorted(ta,x+b),np.searchsorted(ta,x-a)+1)].max() for x in tt[4:-4]])
        for name,arr,ta in (('low',f['low'],np.arange(len(f['low']))/1000),('mid',f['mid'],f['t1']),('high',f['high'],f['t1']),('mel',f['mel'],f['t2'])):
            on=g(arr,t,ta,.02,.03); off=g(arr,t+st/2,ta,.012,.018); l2=lv[4:-4]
            print(sid,name,' '.join(f"L{l}:{np.median(on[l2==l]):.2f}" for l in range(5)),'| off med',round(float(np.median(off)),2),'p75',round(float(np.percentile(off,75)),2),'| on p90',round(float(np.percentile(on,90)),2))
