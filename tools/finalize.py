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
avg,peak,lv=gen.stats(notes); print(' user chart nps %.2f peak %.1f lint:'%(avg,peak),gen.lint(notes,3,X)[:5],'lag',gen.lag_test(notes,X))
json.dump(dict(title='Cool tone',difficulty='EXPERT',bpm=meta['s1']['bpm'],ofs=meta['s1']['ofs'],level=15,author='Richika317',notes=notes),open(OUT+'s1_3.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
meta['s1']['levels'][3]=15; meta['s1']['notes'][3]=len(notes)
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
