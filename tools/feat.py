import numpy as np,json,sys
from scipy import signal,ndimage
from tempo import load,band_env,onset,SR,analyze
def stft(x,n,hop):
    w=np.hanning(n+1)[:-1]; xp=np.pad(x,(n//2,n//2)); nf=1+(len(xp)-n)//hop
    idx=np.arange(n)[None,:]+hop*np.arange(nf)[:,None]
    return np.abs(np.fft.rfft(xp[idx]*w,axis=1)).T          # [bin,frame], frame i centred at i*hop
def features(sid):
    p=f'/home/claude/bephoria/songs/{sid}.mp3'; r=analyze(p); bpm=r['bpm']; T=60/bpm
    x=load(p); x/=np.max(np.abs(x))+1e-9; dur=len(x)/SR
    lo=onset(band_env(x,None,150,8)); mi=onset(band_env(x,200,3000)); hi=onset(band_env(x,5000,None,3)); full=band_env(x,30,None,10); loenv=band_env(x,None,150,20)
    t1=np.arange(len(mi))
    def foldph(w):
        Tm=T*1000; ph=np.floor((t1%Tm)*(400/Tm)).astype(int); h=np.bincount(ph,weights=w,minlength=400)[:400]
        k=np.hanning(9); h=np.convolve(np.r_[h[-4:],h,h[:4]],k/k.sum(),'valid'); return h.argmax()*Tm/400, h
    phs={n:round(foldph(w)[0],1) for n,w in (('lo',lo),('mi',mi),('hi',hi))}
    ph=foldph(mi+.6*hi)[0]/1000                      # beat phase from the sharp transients
    # --- STFT, harmonic/percussive split
    n,hop=1024,256; S=stft(x,n,hop); ft=np.arange(S.shape[1])*hop/SR; fq=np.arange(S.shape[0])*SR/n
    H=ndimage.median_filter(S,size=(1,13)); P=ndimage.median_filter(S,size=(13,1)); m=H**2/(H**2+P**2+1e-12); Hs=S*m
    sel=(fq>=150)&(fq<=4000); LH=np.log1p(30*Hs[sel]); d=np.maximum(0,LH[:,1:]-LH[:,:-1]); mel=np.r_[0,d.sum(0)]; mel/=np.percentile(mel,98)+1e-9
    lf=np.log2(fq[sel]); pit=np.r_[0,(d*lf[:,None]).sum(0)/(d.sum(0)+1e-9)]
    henv=Hs[sel].sum(0); henv/=np.percentile(henv,95)+1e-9
    # chroma per beat for downbeat
    n2=4096; S2=stft(x,n2,1024); f2=np.arange(S2.shape[0])*SR/n2; ok=(f2>60)&(f2<2000)
    pc=(np.round(12*np.log2(f2[ok]/440))%12).astype(int); C=np.zeros((12,S2.shape[1]))
    for c in range(12): C[c]=np.log1p(S2[ok][pc==c]).sum(0)
    t2=np.arange(S2.shape[1])*1024/SR
    nb=int((dur-ph)/T); bt=ph+T*np.arange(nb)
    bc=np.array([C[:,(t2>=b)&(t2<b+T)].mean(1) if ((t2>=b)&(t2<b+T)).any() else np.zeros(12) for b in bt]).T
    bc/=np.linalg.norm(bc,axis=0)+1e-9; nov=np.r_[0,1-(bc[:,1:]*bc[:,:-1]).sum(0)]
    lob=np.array([lo[max(0,int(b*1000)-25):int(b*1000)+35].max() for b in bt])
    db={r_:(round(float(nov[r_::4].mean()),4),round(float(lob[r_::4].mean()),3)) for r_ in range(4)}
    return dict(sid=sid,bpm=bpm,T=T,ph=ph,dur=dur,phs=phs,db=db,lo=lo,mi=mi,hi=hi,full=full,loenv=loenv,mel=mel,pit=pit,henv=henv,ft=ft,nov=nov,lob=lob,bt=bt)
if __name__=='__main__':
    import pickle
    for s in sys.argv[1:]:
        f=features(s); pickle.dump(f,open(f'{s}.pkl','wb'))
        print(s,'bpm',f['bpm'],'ph',round(f['ph']*1000,1),'band phases',f['phs'],'\n   downbeat(chroma-nov,kick) by r:',f['db'])
