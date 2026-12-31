# 効果音づくり：CC0（自由に使える）素材を重ね、和音はその場で合成して、se/ に書き出す
# 使い方: python3 make_se.py 素材フォルダー 出力フォルダー
import sys,os,subprocess,wave
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve,resample
SR=48000;SRC,OUT=sys.argv[1],sys.argv[2];os.makedirs(OUT,exist_ok=True);rng=np.random.default_rng(7)
K=SRC+'/sfx-kit/sounds/';I=SRC+'/kenney-interface-sounds/addons/kenney_interface_sounds/';D=SRC+'/kringel-samples/'
import glob
_c={};HIT={}
def load(p):
    if p in _c:return _c[p].copy()
    if p.startswith('kit:'):f=glob.glob(K+'*/'+p[4:]+'.wav')[0]
    elif p.startswith('ui:'):f=I+p[3:]+'.wav'
    else:f=D+p
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True,check=True).stdout
    x=np.frombuffer(r,'<f4').reshape(-1,2).astype(float);m=np.abs(x).max(1);s=np.argmax(m>m.max()*.02);x=x[s:]/m.max();_c[p]=x;return x.copy()
def filt(x,kind,f,o=2):return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x,axis=0)
# 素材を1枚：at秒に置く。pitch＝高さ、hp/lp＝帯域、dec＝減衰（秒）、rev＝逆再生、cut＝長さ
def S(p,at=0,g=1,pitch=1,hp=0,lp=0,dec=0,cut=0,rev=False,pan=0,wide=0,end=False):
    x=load(p)
    if pitch!=1:x=resample(x,max(8,int(len(x)/pitch)))
    if hp:x=filt(x,'highpass',hp)
    if lp:x=filt(x,'lowpass',lp)
    if end:m=np.abs(x).max(1);z=np.nonzero(m>m.max()*.12)[0][-1];x=x[:z+1]   # 吸い込む音は、いちばん大きい所で終わらせる
    if cut:x=x[:int(cut*SR)];n=min(len(x),int(.006*SR));x[-n:]*=np.linspace(1,0,n)[:,None]
    if dec:x*=np.exp(-np.arange(len(x))/SR/dec)[:,None]
    if rev:x=x[::-1].copy()
    if wide:d=int(wide*SR/1000);x=np.stack([x[:,0],np.concatenate([np.zeros(d),x[:,1]])[:len(x)]],1)
    m=np.abs(x).max() or 1;x=x/m*g;x=x*np.array([min(1,1-pan),min(1,1+pan)]);return(at-(len(x)/SR if end else 0),x)
T=lambda d:np.arange(int(d*SR))/SR
def sweep(at,d,f0,f1,g=1,k=8,sp=.05,drive=0):
    t=T(d);f=f1+(f0-f1)*np.exp(-t/sp);y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t*k)*np.minimum(1,t/.0008)
    if drive:y=np.tanh(y*drive)/np.tanh(drive)
    n=int(.02*SR);y[-n:]*=np.linspace(1,0,n);return(at,np.stack([y,y],1)*g)
hz=lambda m:440*2**((m-69)/12)
# 厚い和音：少しずつずらしたのこぎり波を左右に広げ、明るさが閉じていく
def saw(at,d,notes,g=1,k=2.2,b0=9000,b1=1800,bt=.22,att=.004,det=.11,vo=7):
    t=T(d);L=np.zeros(len(t));R=np.zeros(len(t))
    for m in notes:
        for v in range(vo):
            o=(v-(vo-1)/2)/((vo-1)/2);ph=rng.random();f=hz(m+o*det);p=(ph+f*t)%1;y=2*p-1;dt=f/SR
            a=p<dt;u=p[a]/dt;y[a]-=u+u-u*u-1;b=p>1-dt;u=(p[b]-1)/dt;y[b]-=u*u+u+u+1
            pn=o*.85*(1 if v%2 else -1);L+=y*np.sqrt((1-pn)/2);R+=y*np.sqrt((1+pn)/2)
    x=np.stack([L,R],1)/(len(notes)*vo)**.5/2;hi=filt(x,'lowpass',b0,2);lo=filt(x,'lowpass',b1,2);e=np.exp(-t/bt)[:,None];x=hi*e+lo*(1-e);x=filt(x,'highpass',130)
    x*=(np.minimum(1,t/att)*np.exp(-t*k)*np.minimum(1,(d-t)/.05))[:,None];return(at,x/np.abs(x).max()*g)
# 鐘のような澄んだ音（FM）
def bell(at,d,m,g=1,k=5,idx=2.2,r=3.5,pan=0):
    t=T(d);f=hz(m);y=np.sin(2*np.pi*f*t+idx*np.exp(-t*k*2.2)*np.sin(2*np.pi*f*r*t))*np.exp(-t*k)*np.minimum(1,t/.001);y+=.3*np.sin(2*np.pi*f*2.001*t)*np.exp(-t*k*1.6);y*=np.minimum(1,(d-t)/.02);return(at,np.stack([y*min(1,1-pan),y*min(1,1+pan)],1)*g)
# 残響
def room(sec,damp=5200,pre=.012):
    n=int(sec*SR);t=np.arange(n)/SR;x=rng.standard_normal((n,2))*np.exp(-t*6.9/sec)[:,None];lo=filt(x,'lowpass',damp);x=lo*.85+(x-lo)*np.exp(-t*10/sec)[:,None]*.6;x=filt(x,'highpass',260);x[:int(pre*SR)]=0;return x/np.sqrt((x**2).sum()/2)
def mix(name,layers,wet=0,sec=1.2,peak=.92,drive=1.15,tail=.4,mono=False,mp3=False,maxlen=0):
    off=-min(0,min(a for a,_ in layers));n=max(int((a+off)*SR)+len(x) for a,x in layers);y=np.zeros((n+int(tail*SR if wet else 0),2))
    for a,x in layers:i=int((a+off)*SR);y[i:i+len(x)]+=x
    if wet:ir=room(sec);w=np.stack([fftconvolve(y[:,c],ir[:,c])[:len(y)] for c in(0,1)],1);y=y+w*wet
    y=filt(y,'highpass',28);y=y/np.abs(y).max();y=np.tanh(y*drive)/np.tanh(drive)
    if maxlen:y=y[:int(maxlen*SR)]
    e=np.abs(y).max(1);z=np.nonzero(e>.0025)[0];y=y[:z[-1]+1] if len(z) else y
    f=min(len(y)//4,int(.012*SR if not wet else .12*SR));y[-f:]*=(np.linspace(1,0,f)**1.5)[:,None];y=y/np.abs(y).max()*peak
    if mono:y=y.mean(1,keepdims=True);y=y/np.abs(y).max()*peak
    p=f'{OUT}/{name}.wav';w=wave.open(p,'wb');w.setnchannels(y.shape[1]);w.setsampwidth(2);w.setframerate(SR);w.writeframes((y*32767).astype('<i2').tobytes());w.close()
    if mp3:subprocess.run(['ffmpeg','-v','error','-y','-i',p,'-b:a','160k',p[:-3]+'mp3'],check=True);os.remove(p);p=p[:-3]+'mp3'
    m=y.mean(1);F=np.abs(np.fft.rfft(m))**2;fr=np.fft.rfftfreq(len(m),1/SR);q=[int(100*F[(fr>=a)&(fr<b)].sum()/F.sum()) for a,b in((0,150),(150,800),(800,3000),(3000,8000),(8000,24000))]
    HIT[name]=round(off,3)
    print(f'{name:9s} {len(y)/SR:5.2f}s peak@{np.abs(m).argmax()/48:6.0f}ms rms{np.sqrt((m**2).mean()):.3f} 帯域{q} {os.path.getsize(p)//1024}KB')
A='Fischer808/';B='SonicPiAcoustic/';E='SonicPiElectro/';P='KringelPercussion/'
# ---- ノーツを叩いた音
H=lambda n,l,**k:mix('h_'+n,l,mono=True,drive=k.pop('drive',1.6),peak=.95,**k)
H('tap',[S('kit:click-clap-firm',0,.8,hp=700,dec=.03),S(A+'rim.wav',0,.85,pitch=1.05),S(B+'sd.flac',0,.42,hp=380,dec=.035,cut=.12),S(A+'hh.wav',0,.22,dec=.02),sweep(0,.06,320,165,.5,45,.012)])
H('crisp',[S('kit:click-clip-firm',0,.9,dec=.02),S(A+'rim.wav',0,.8,pitch=1.55),S('kit:click-toggle-on-firm',0,.4,dec=.015),S(E+'cp.flac',0,.25,hp=2500,dec=.012,cut=.06)])
H('clap',[S(A+'cp.wav',0,.8,dec=.07,cut=.2),S('kit:click-clap-firm',0,.8),S(E+'cp.flac',0,.4,dec=.04,cut=.14),sweep(0,.05,260,170,.25,50,.01)])
H('kick',[S(B+'bd.flac',0,.9,dec=.06,cut=.18),S('kit:impact-medium-hard',0,.5,hp=300,dec=.04),S(A+'rim.wav',0,.55),S('kit:click-tap-firm',0,.4),sweep(0,.16,210,58,.8,17,.022,1.5)])
H('snare',[S(E+'sd.flac',0,.75,dec=.05,cut=.18),S(B+'sd.flac',0,.7,dec=.05,cut=.18),S('kit:click-clap-firm',0,.35,hp=1500),sweep(0,.06,300,185,.35,40,.012)])
H('snap',[S('kit:click-snap-firm',0,.95),S(A+'rim.wav',.007,.35,pitch=1.3),S(A+'hh.wav',.007,.12,dec=.02)])
H('wood',[S('kit:impact-light-firm',0,.7),S(P+'ta.flac',0,.55,pitch=1.35,dec=.03,cut=.12),S(A+'rim.wav',0,.55,pitch=.85)])
H('glass',[S('ui:glass_002',0,.6,dec=.09,cut=.3),bell(0,.28,93,.5,16,1.4),S('kit:click-tap-firm',0,.6),S(A+'hh.wav',0,.12,dec=.015)])
H('metal',[S('kit:click-clip-firm',0,.7),bell(0,.2,88,.35,22,3,2.76),S(B+'hh.flac',0,.3,dec=.04,cut=.15),S(A+'rim.wav',0,.5,pitch=1.2)])
H('hat',[S(B+'hh.flac',0,.8,dec=.045,cut=.14),S(A+'sh.wav',.0,.4),S('kit:click-hover-firm',0,.4)])
H('digi',[S(E+'cp.flac',0,.55,hp=1800,dec=.018,cut=.07),bell(0,.07,86,.6,55,3.5,2),S('kit:click-toggle-on-firm',0,.55),sweep(0,.05,1500,280,.4,55,.008)])
# ---- スペース：こすって落とす
mix('space',[S('KringelTextures/scratch.flac',0,1.5,pitch=1.75,hp=500,cut=.14,dec=.12),S('ui:scratch_001',0,1.1,pitch=1.1,cut=.11,dec=.06),S(B+'bd.flac',.0,.55,dec=.1),S('kit:impact-heavy-hard',0,.55,hp=120,dec=.12),S(A+'cp.wav',0,.7,dec=.05,cut=.15),S(B+'cr.flac',0,.16,hp=3500,dec=.12,cut=.4),sweep(0,.28,240,52,.6,12,.028,1.8)],wet=.05,sec=.5,tail=.05,drive=1.9,peak=.96)
# ---- 選ぶ・押す
mix('mv',[S('kit:swish-soft',0,.45,pitch=1.35,cut=.12),S('kit:click-rocker-firm',.018,.75),S('kit:click-hover-firm',.018,.4),sweep(.018,.05,720,420,.25,60,.01)],peak=.5)
mix('tick',[S('kit:click-hover-firm',0,.8),sweep(0,.022,2600,2100,.3,140,.01)],peak=.3)
mix('ui',[S('kit:click-toggle-on-firm',0,.8),S('kit:mechanical-switch-light',0,.55),bell(.004,.2,86,.26,20,1.2),sweep(0,.05,420,190,.4,50,.012)],wet=.08,sec=.5,tail=.15,peak=.55)
mix('open',[S('kit:whoosh-fast-medium',0,.55,hp=300),S('kit:mechanical-switch-heavy',.07,.65),bell(.075,.4,81,.3,9,1.6,pan=-.3),bell(.115,.42,88,.32,9,1.6,pan=.3),sweep(.07,.08,300,120,.4,35,.015)],wet=.14,sec=.8,peak=.6)
mix('back',[S('kit:click-toggle-off-firm',0,.75),S('kit:whoosh-fast-soft',.01,.5,pitch=.85),bell(.01,.3,83,.26,12,1.3,pan=.25),bell(.055,.34,76,.28,11,1.3,pan=-.25),sweep(0,.08,260,110,.35,35,.015)],wet=.12,sec=.7,peak=.55)
mix('diff',[S('kit:mechanical-latch-light',0,.6,hp=300),S('kit:click-clip-firm',0,.7),bell(0,.42,81,.42,10,2.4),bell(0,.36,88,.26,12,1.6),S(A+'hh.wav',0,.14,dec=.03),sweep(0,.09,380,140,.5,32,.014)],wet=.14,sec=.8,peak=.62)
# ---- 決定
mix('ok',[S('kit:impact-deep-hard',0,.5,dec=.3),sweep(0,.5,190,46,.5,7,.04,1.6),S(B+'cr.flac',0,.5,hp=1200,dec=.5),S(A+'cp.wav',0,.5,dec=.09),saw(0,1.5,[57,64,71,73,76,81,88],1.05,2.6,b0=11000),bell(.0,1.1,93,.16,4),bell(.09,1.1,97,.14,4,pan=.4),bell(.18,1.1,100,.13,4,pan=-.4),S('kit:shimmer-medium-bright',.05,.26),S('kit:whoosh-medium-hard',-.0,.3,hp=500)],wet=.3,sec=1.8,tail=.9,drive=1.6,peak=.93,mp3=True)
mix('ready',[S('kit:reverse-whoosh-medium-strong',.8,.75,end=True),S('kit:riser-1s-soft',.8,.4,end=True),S('kit:boom-hit-medium',.8,.5,dec=.4),S(B+'cr.flac',.8,.2,hp=2500,dec=.35),bell(.8,.8,81,.22,5),bell(.8,.8,88,.18,5)],wet=.18,sec=1.3,tail=.5,peak=.7,mp3=True)
mix('wing',[S('kit:riser-1s-strong',.62,.5,end=True,cut=0),S('kit:whoosh-slow-hard',.0,.6,hp=250,wide=9),S('kit:boom-hit-medium',.6,.35,dec=.3),S(B+'cr.flac',.6,.4,hp=2000,dec=.7),saw(.6,1.1,[69,73,76,83],.32,3,b0=12000),S('kit:shimmer-medium-sparkle',.6,.4)],wet=.28,sec=1.6,tail=.6,peak=.72,mp3=True)
mix('mile',[S('kit:shimmer-short-bright',0,.55),bell(0,.6,81,.42,7,1.5,pan=-.3),bell(.055,.7,88,.42,6,1.5,pan=.3),S('kit:click-snap-firm',0,.3),S(A+'hh.wav',0,.12)],wet=.22,sec=1.1,tail=.4,peak=.5,mp3=True)
# ---- 曲の終わり（A♭ではなく、F→G→A と上がる明るい終止）
hit=lambda t,g:[S('kit:cinematic-drum-big',t,.5*g,dec=.4),S(B+'cr.flac',t,.55*g,hp=900,dec=.8),S(A+'cp.wav',t,.5*g,dec=.1),sweep(t,.45,200,48,.45*g,8,.035,1.5)]
F_,G_,A_=[53,60,67,69,72,79],[55,62,69,71,74,81],[45,57,64,71,73,76,83,85]
mix('f_ap',[S('kit:reverse-whoosh-short-strong',0,.5,end=True)]+hit(0,.8)+[saw(0,.36,F_,1,3),*hit(.33,.8),saw(.33,.36,G_,1.05,3),*hit(.66,1.1),saw(.66,2.6,A_,1.25,1.15,b0=13000,b1=2600,bt=.7),S('kit:shimmer-long-bright',.68,.5,wide=8),S('kit:shimmer-long-sparkle',.9,.36,wide=11),S('kit:celebration-fireworks',.5,.22,hp=300),*[bell(.7+i*.085,1.2,m,.2,3.4,1.8,pan=(-1)**i*.5) for i,m in enumerate([85,88,93,97,100,105])]],wet=.34,sec=2.4,tail=1.2,drive=1.7,peak=.95,mp3=True)
mix('f_fc',[S('kit:reverse-whoosh-short-strong',0,.45,end=True)]+hit(0,.8)+[saw(0,.36,G_,1.05,3),*hit(.33,1),saw(.33,2.2,A_,1.25,1.4,b0=12000,b1=2300,bt=.55),S('kit:shimmer-long-bright',.35,.45,wide=8),*[bell(.36+i*.09,1,m,.2,3.8,1.8,pan=(-1)**i*.5) for i,m in enumerate([85,88,93,97])]],wet=.32,sec=2.1,tail=1,drive=1.65,peak=.93,mp3=True)
mix('f_cl',hit(0,.95)+[saw(0,1.8,[57,64,69,71,76,81],1.15,1.8,b0=9500),S('kit:shimmer-medium-bright',.03,.32),bell(.02,1.1,88,.2,4),bell(.12,1.1,93,.18,4,pan=.4)],wet=.3,sec=1.8,tail=.9,drive=1.6,peak=.9,mp3=True)
mix('f_fl',[S('kit:bass-sub-drop-medium',0,.4,dec=.8),S('kit:cinematic-slam-big',0,.75,hp=90),S('kit:digital-power-down',.02,.6,pitch=.8),saw(0,1.6,[45,48,52,59],.9,1.8,b0=1600,b1=500,bt=.3)],wet=.28,sec=1.9,tail=.8,peak=.82,mp3=True)
# ---- リザルト
mix('rank',[S('kit:reverse-whoosh-short-strong',0,.55,end=True),S('kit:cinematic-metal-big',0,.9,dec=.7,hp=160),S('kit:boom-hit-strong',0,.5,dec=.4),S(B+'cr.flac',0,.6,hp=1100,dec=.7),S(A+'cp.wav',0,.4,dec=.08),sweep(0,.5,170,44,.5,7,.045,1.7),saw(0,1.3,[57,64,69,76],.8,2.4,b0=7000),S('kit:shimmer-medium-bright',.05,.24)],wet=.26,sec=1.9,tail=.8,drive=1.75,peak=.95,mp3=True)
mix('rec',[saw(0,.16,[69,73,76],.45,9),saw(.11,.16,[73,76,81],.5,9),saw(.22,1.2,[76,81,85,88],.6,2.6,b0=12000),S('kit:shimmer-medium-sparkle',.22,.5,wide=8),*[bell(.22+i*.07,.8,m,.24,5,1.6,pan=(-1)**i*.4) for i,m in enumerate([88,93,97,100])],S(A+'cp.wav',.22,.3,dec=.08)],wet=.3,sec=1.5,tail=.7,peak=.74,mp3=True)
mix('mis',[bell(0,.6,81,.4,7,1.6),bell(.08,.6,85,.4,7,1.6,pan=.3),bell(.16,.9,88,.46,5,1.6,pan=-.3),S('kit:shimmer-short-bright',.17,.4),S('kit:click-snap-firm',0,.2)],wet=.24,sec=1.2,tail=.5,peak=.6,mp3=True)

import json
print('一撃の位置',json.dumps({k:v for k,v in HIT.items() if v>.05}))
