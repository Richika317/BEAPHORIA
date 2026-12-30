import json,pickle,subprocess,base64,collections,numpy as np
import gen
OUT='/home/claude/bephoria/charts/'; A='/home/claude/an/'
meta=json.load(open(A+'meta.json'))
# --- Cool tone EXPERT = the user's own chart, snapped onto the measured grid
X=pickle.load(open(A+'s1.X.pkl','rb')); u=json.load(open(A+'charts_old/s1_3.json'))['notes']; g=X['st']/2; res=[]; notes=[]
for x in u:
    k=round((x['t']-X['d0'])/g); t=max(0.0,X['d0']+k*g); res.append((t-x['t'])*1000)
    ln=round(x['len']/g)*g; notes.append(dict(t=round(t,4),lane=x['lane'],len=round(ln,4)))
print('user chart snap: mean shift %.1f ms, max |shift| %.1f ms, n=%d'%(np.mean(res),np.max(np.abs(res)),len(notes)))
# 左右レーンはサビ（翼）だけにする：それ以外の左右同時押しは中央の同時押しに置き換え、翼の長押し中は反対の手だけで叩ける形にする
import bisect
holds,taps=gen.fx_plan(X,3); st=X['st']; slot=lambda t:(t-X['d0'])/st; tapset=set(taps)
BT=[dict(x) for x in notes if x['lane']<4]; at=collections.defaultdict(list)
for x in BT: at[round(slot(x['t'])*2)].append(x)
conv=0
for t in sorted({x['t'] for x in notes if x['lane']>3 and x['len']==0}):
    k=round(slot(t)*2)
    if at.get(k): continue
    near={x['lane'] for x in BT if 0<abs(x['t']-t)<.12}; free=[l for l in (0,3,1,2) if l not in near][:2]
    for l in free: x=dict(t=t,lane=l,len=0.0); BT.append(x); at[k].append(x)
    conv+=1
out=[]; prev=None; cut=0
for k in sorted(at):
    j=k/2; g_=at[k]; side=gen.under(holds,j)
    if any(abs(j-q)<1.1 for q in tapset): cut+=len(g_); continue
    if side is None: out+=g_; prev=g_[-1]['lane']; continue
    if k%4: cut+=len(g_); continue                        # 翼の長押し中は8分まで・単発だけ
    ok=[1,2,3] if side==4 else [0,1,2]; l=g_[0]['lane']
    if l not in ok or l==prev: l=min([c for c in ok if c!=prev],key=lambda c:(abs(c-l),abs(c-1.5)))
    out.append(dict(t=g_[0]['t'],lane=l,len=0.0)); prev=l; cut+=len(g_)-1
for j,ln,side in holds: out.append(dict(t=round(float(X['t'][j]),4),lane=side,len=round(float(ln*st),4)))
for j in taps: out+=[dict(t=round(float(X['t'][j]),4),lane=l,len=0.0) for l in (4,5)]
notes=sorted(out,key=lambda x:(x['t'],x['lane'])); print(' fx pairs moved to centre',conv,'bt removed under wings',cut)
avg,peak,lv=gen.stats(notes); lv=min(15,round(1+.8*avg+.7*peak)); print(' user chart n %d nps %.2f peak %.1f lv %d lint:'%(len(notes),avg,peak,lv),gen.lint(notes,3,X)[:5],'lag',gen.lag_test(notes,X))
json.dump(dict(title='Cool tone',difficulty='EXPERT',bpm=meta['s1']['bpm'],ofs=meta['s1']['ofs'],level=lv,author='Richika317',wings=gen.wing_times(X),notes=notes),open(OUT+'s1_3.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
meta['s1']['levels'][3]=lv; meta['s1']['notes'][3]=len(notes)
# --- decode-offset reference: positive envelope differences in 2 ms bins
BIN=.002; NB=6000
for sid in meta:
    pcm=subprocess.run(['ffmpeg','-v','error','-i',f'/home/claude/bephoria/songs/{sid}.mp3','-ac','1','-ar','44100','-f','f32le','-'],capture_output=True).stdout
    x=np.abs(np.frombuffer(pcm,np.float32)); Xs=pickle.load(open(A+sid+'.X.pkl','rb'))
    b0=int(np.argmax(Xs['I']>=.6)); t0=round(max(0.5,float(Xs['t'][b0*16])-1.0),3)
    e=np.array([np.sqrt(x[int(round((t0+k*BIN)*44100)):int(round((t0+(k+1)*BIN)*44100))].mean()) for k in range(NB+1)])
    d=np.maximum(0,np.diff(e)); v=np.clip(np.round(d/d.max()*255),0,255).astype(np.uint8)
    meta[sid]['sync']=dict(t0=t0,bin=BIN,n=NB,v=base64.b64encode(v.tobytes()).decode())
    meta[sid]['samples44k']=len(x)
open(OUT+'meta.js','w',encoding='utf-8').write('// 曲ごとのテンポ・レベル・同期用データ（自動生成）\nwindow.BEPH_META='+json.dumps(meta,ensure_ascii=False,separators=(',',':'))+';\n')
for s,m in meta.items(): print(s,m['title'],m['bpm'],m['ofs'],m['levels'],m['notes'],'sync t0',m['sync']['t0'])
