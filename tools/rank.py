"""ランキング用の一覧 charts/rank.json を作る：譜面 → [判定の数, 中身のハッシュ, 秒数, レベル]。譜面を変えたら動かす"""
import json,hashlib,os
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','charts/');s=open(D+'meta.js',encoding='utf-8').read();M=json.loads(s[s.index('{'):s.rindex('}')+1]);R={}
for sid in sorted(M):
    for d in range(4):
        N=json.load(open(f'{D}{sid}_{d}.json',encoding='utf-8'))['notes'];h=hashlib.sha1(json.dumps([[x['t'],x['lane'],x['len']] for x in N]).encode()).hexdigest()[:8]
        R[f'{sid}_{d}']=[sum(2 if x['len']>0 else 1 for x in N),h,round(max(x['t']+x['len'] for x in N)),M[sid]['levels'][d]]
json.dump(R,open(D+'rank.json','w'),separators=(',',':'));print(R)
