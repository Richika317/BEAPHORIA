import subprocess,numpy as np,json,sys
from scipy import signal
SR=22050
def load(p,sr=SR):
    pcm=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(pcm,np.float32).astype(np.float64)
def band_env(x,lo,hi,sm_ms=5):
    if lo and hi: sos=signal.butter(4,[lo,hi],'bandpass',fs=SR,output='sos')
    elif hi: sos=signal.butter(4,hi,'lowpass',fs=SR,output='sos')
    else: sos=signal.butter(4,lo,'highpass',fs=SR,output='sos')
    y=np.abs(signal.sosfiltfilt(sos,x))
    n=max(3,int(SR*sm_ms/1000)|1); k=np.hanning(n+2)[1:-1]; k/=k.sum()
    e=np.convolve(y,k,'same')            # zero-phase smoothing
    t=np.arange(0,len(x)/SR,0.001); return np.interp(t,np.arange(len(x))/SR,e)   # 1 kHz
def onset(e):
    c=np.sqrt(e); d=np.zeros_like(c); d[1:-1]=c[2:]-c[:-2]; d=np.maximum(0,d)
    return d/(np.percentile(d,99)+1e-9)
def analyze(p):
    x=load(p); x/=np.max(np.abs(x))+1e-9
    lo=onset(band_env(x,None,150,8)); mi=onset(band_env(x,200,3000)); hi=onset(band_env(x,5000,None,3))
    o=lo+mi+.5*hi; N=len(o); t=np.arange(N)
    # coarse tempo by autocorrelation (FFT)
    oc=o-o.mean(); F=np.fft.rfft(oc,2*N); ac=np.fft.irfft(F*np.conj(F))[:N]
    cands=[]
    for bpm in np.arange(80,200,0.25):
        L=60000/bpm; s=sum(np.interp(L*k,t,ac)/k**.3 for k in (1,2,4,8)); cands.append((s,bpm))
    b0=max(cands)[1]
    # fine fit: fold onset function modulo the beat period
    k5=np.hanning(9); k5/=k5.sum()
    def fold(T,w=o,tt=t):
        ph=np.floor((tt%T)*(400/T)).astype(int); h=np.bincount(ph,weights=w,minlength=400)[:400]
        return np.convolve(np.r_[h[-4:],h,h[:4]],k5,'valid')
    best=(0,0,0)
    for rng,step in ((1.5,0.02),(0.06,0.001)):
        c=best[1] or b0
        for bpm in np.arange(c-rng,c+rng,step):
            T=60000/bpm; h=fold(T); s=h.max()
            if s>best[0]: best=(s,bpm,h.argmax()*T/400)
    s,bpm,ph=best; T=60000/bpm
    # local drift: phase of windows relative to the global fit
    href=fold(T); drift=[]
    for a in range(0,N-8000,4000):
        seg=slice(a,a+8000); h=fold(T,o[seg],t[seg])
        if h.sum()<1e-6: drift.append((a/1000,None)); continue
        cc=[np.dot(np.roll(h,-sft),href) for sft in range(-50,51)]; j=int(np.argmax(cc))-50
        drift.append((a/1000,round(j*T/400,1), round(max(cc)/(np.linalg.norm(h)*np.linalg.norm(href)+1e-9),2)))
    return dict(bpm=round(bpm,3),phase_ms=round(ph,1),coarse=b0,dur=N/1000,drift=drift)
if __name__=='__main__':
    for s in sys.argv[1:]:
        r=analyze(f'/home/claude/bephoria/songs/{s}.mp3'); d=[x for x in r['drift'] if x[1] is not None and x[2]>.5]
        print(s,'bpm',r['bpm'],'coarse',r['coarse'],'phase',r['phase_ms'],'dur',r['dur'])
        print('  drift(ms) by 4s:',' '.join(f"{x[1]:+.0f}" if x[1] is not None else '.' for x in r['drift']))
