"""譜面づくり 第2版。gen.py の音の解析（prep）を使い、ほかの音ゲーの作譜の決まりと、公開譜面の統計から決めた目標で組み立てる。

- 難易度ごとの密度・4分/8分/16分の割合・長押しの割合・曲の中での強弱を、目標の数字に合わせる
- EASY：4分が中心。長押しは1拍以上で、押している間は何も置かない。同時押しなし
- NORMAL：4分と8分。8分は続けて3つまで（遅い曲は5つ）。同時押しは大きな音だけ。同じ鍵の3連続なし
- HARD：8分が中心で、16分は短く区切る。交互押しは9打まで。同じ鍵の5連続なし
- EXPERT：16分の流れ。流れの途中の同時押しは拍の頭だけ
- 音の高低をレーンの左右に、同じ音型の小節には同じ配置を。最後のサビをいちばん厚くする
"""
import sys,json,pickle,collections
import numpy as np
import gen
from gen import level_of,G,under,WINGS,TEMPL,DN,A,OUT,SONGS
NPS=[1.2,2.5,4.3,7.1]                    # 1秒あたり（曲全体の平均）
HOLD=[.30,.21,.14,.07]                     # 長押しの割合
CH=[0,.05,.08,.13]                         # 同時押しの割合
SHAPE=np.array([.66,.81,.83,.79,.76,.84,.93,.90])   # 曲を8つに分けたときの厚み（公開譜面の中央値）

def weights(d,q):
    fast=q<.36                             # 速い曲（167以上）
    return [[1,.95,.8,0 if fast else .25,0],[1,.95,.85,.92 if fast else .9,0],[1,1,1,.92,.66 if fast else .62],[1,1,1,1,.86 if fast else .95]][d]
def run_limit(d,dt):
    if d==0:return 1 if dt<.2 else 2 if dt<.3 else 4 if dt<.45 else 6 if dt<.7 else 99
    if d==1:return 1 if dt<.12 else 3 if dt<.2 else 5 if dt<.3 else 8 if dt<.45 else 99
    if d==2:return 3 if dt<.1 else 5 if dt<.15 else 16 if dt<.2 else 99
    return 13 if dt<.1 else 17 if dt<.15 else 99
gen.weights=weights;gen.run_limit=run_limit

def section_goal(X,sec=4):
    """4小節ごとの厚みの目標。音の強さと、曲全体の流れ（だんだん厚く、中ほどで一息、最後のサビが山）を半分ずつ"""
    nb=X['nb'];I=X['I'];on=[b for b in range(nb) if I[b]>.2];a,z=on[0],on[-1]+1;W=np.zeros(nb)
    for b in range(nb):
        u=np.clip((b-a)/max(1,z-a),0,.999);s=np.interp(u*8,np.arange(8)+.5,SHAPE);W[b]=(.45*np.clip(I[b]/.85,0,1.1)+.55*s) if a<=b<z else I[b]
        for m,(p,r) in enumerate(WINGS[X['sid']]):
            if p<=b<r:W[b]=max(W[b],[.86,.90,1.0][m] if len(WINGS[X['sid']])==3 else [.88,1.0][m])
        if I[b]<.3 and a<=b<z:W[b]*=.55
    G_=np.array([W[i:i+sec].mean() for i in range(0,nb,sec)]);return np.repeat(G_,sec)[:nb]

def pick(X,P,d,want,excl,goal):
    """区間ごとの数が目標の形になるまで、区間の重みを調整しながら選ぶ"""
    n=X['n'];bar=np.arange(n)//16;f=np.ones(X['nb']);best=None
    for it in range(9):
        s=gen.select(P*f[bar],d,X['T'],X['st'],want,excl);cnt=np.bincount(bar[s],minlength=X['nb']).astype(float)
        sec=4;c=np.array([cnt[i:i+sec].sum() for i in range(0,X['nb'],sec)]);g=np.array([goal[i:i+sec].sum() for i in range(0,X['nb'],sec)]);g=g/g.sum()*c.sum()
        e=np.abs(c-g).sum()
        if best is None or e<best[0]:best=(e,s)
        r=np.clip((g+2)/(c+2),.6,1.6)**.45;f*=np.repeat(r,sec)[:X['nb']];f=np.clip(f,.25,4)
    return list(best[1])

def settle(X,P,d,slots,excl):
    """リズムをそろえる：前に出たリズムで、その小節の音にもほぼ同じだけ合うものがあれば、それを使う"""
    nb=X['nb'];Q=P.reshape(nb,16);E=excl.reshape(nb,16);S=np.maximum(X['S'],.6*X['Hn']).reshape(nb,16);cur=[set() for _ in range(nb)]
    for j in slots:cur[j//16].add(j%16)
    tol=[.08,.17,.12,.075][d];use=collections.Counter(tuple(sorted(c)) for c in cur if c)
    for _ in range(2):
        done=[]
        for b in range(nb):
            c=cur[b]
            if len(c)<2 or(d>=1 and gen.phrase(X)[b]==7):done.append(tuple(sorted(c)));continue      # 8小節の締めは変化を残す
            own=sum(Q[b][k] for k in c);m=own/len(c);best=None;me=tuple(sorted(c))
            for v,cnt in use.items():
                if abs(len(v)-len(c))>max(1,len(c)//6) or any(E[b][k] or S[b][k]<.25 for k in v) or(d>=2 and sum(k%2 for k in v)<sum(k%2 for k in c)):continue
                near=[g for g in(1,2,3,4,8) if b>=g and done[b-g]==v]
                got=sum(Q[b][k] for k in v)+m*.8*(len(c)-len(v));loss=1-got/max(own,1e-9);bonus=(.12 if 2 in near or 4 in near else .10 if 1 in near else .08 if near else 0)+.05*np.log2(1+min(cnt,24))/2
                if v==me:loss-=.03
                sc=loss-bonus
                if loss<=tol and (best is None or sc<best[0]):best=(sc,v)
            v=best[1] if best else me
            if v!=me:use[me]-=1;use[v]+=1;use+=collections.Counter();cur[b]=set(v)
            done.append(v)
    return sorted(b*16+k for b in range(nb) for k in cur[b])

def fill_gaps(X,P,d,slots,excl,fxh,sp):
    """音が鳴っているのに何も来ない時間を短くする（EASY 6拍、ほかは4拍まで）"""
    lim=[24,16,12,8][d];have=sorted(set(slots)|set(sp)|{x for s,l,_ in fxh for x in(s,s+l)});add=[]
    a0=have[0];o=[]
    for b in have[1:]+[X['n']-1]:
        a=a0
        while b-a>lim:
            c=[j for j in range(a+(8 if d<=1 else 4),min(b-(8 if d<=1 else 4)+1,a+lim+1)) if j%4==0 and not excl[j] and X['S'][j]>.22 and X['Ldb'][j//16]>-26]
            if not c:break
            j=max(c,key=lambda j:X['S'][j]*[1.5,1.25,1][level_of(j%16)]);o.append(j);a=j
        a0=b
    return sorted(set(slots)|set(o))

def lanes_for(X,d,slots,rng):
    """レーンの割り当て：旋律の高さ→左右、流れは階段・交互押し、同じ音型の小節は同じ形"""
    t,st,q=X['t'],X['st'],X['T'];rel=X['Ln']>=.3;L={}
    rs=[j for j in slots if rel[j]];praw={}
    for j in rs:
        w=[X['pit'][i] for i in rs if abs(i-j)<=32]
        if len(w)>=4 and np.percentile(w,90)-np.percentile(w,10)>=.1:
            rk=(np.sum(np.array(w)<X['pit'][j])+.5*np.sum(np.array(w)==X['pit'][j]))/len(w);praw[j]=min(3,int(rk*4))
    prev=1;walk=1;flip=0
    for i,j in enumerate(slots):
        dt=(j-slots[i-1])*st if i else 9
        if j in praw:ln=praw[j]
        else:
            kick=X['Kn'][j]>=max(X['Mn'][j],.35);snare=X['Mn'][j]>.45 and X['Hn'][j]>.4;par=gen.phrase(X)[j//16]//4
            if d<=1:
                if kick and not snare:ln=1-par
                elif snare:ln=2+par
                else:
                    ln=prev+walk
                    if not 0<=ln<=3:walk=-walk;ln=prev+walk
            else:ln=([1,0,2][flip%3] if kick and not snare else [2,3,1][flip%3] if snare else [1,2,0,3][flip%4])
            flip+=1
        if d==0 and abs(ln-prev)>1 and dt<2.1*q:ln=prev+(1 if ln>prev else -1)
        if d==1 and abs(ln-prev)>2 and dt<1.1*q:ln=prev+(2 if ln>prev else -2)
        if ln==prev and i and dt<[1.05*q,1.05*q,.55*q,.55*q][d] and not(j in praw and dt>=.95*q and L.get(slots[i-2] if i>1 else -1)!=ln):   # 同じ鍵の続けすぎを避ける
            up=praw.get(j,ln)>=1.5;ln=ln+1 if (up and ln<3) or ln==0 else ln-1
        L[j]=ln;prev=ln
    # 速い流れ：8打ごとに、旋律の向きに合わせた形を1つ選ぶ
    i=0;hist=[]
    while i<len(slots):
        e=i
        while e+1<len(slots) and (slots[e+1]-slots[e])*st<=(.2 if d>=2 else .19):e+=1
        if e-i+1>=3:
            run=slots[i:e+1]
            for c in range(0,len(run),8):
                part=run[c:c+8];pr=[(x,X['pit'][j]) for x,j in enumerate(part) if rel[j]];shape='flat'
                if len(pr)>=max(3,.5*len(part)):
                    sl=np.polyfit([a for a,_ in pr],[b for _,b in pr],1)[0]*len(part);shape='up' if sl>=.18 else 'down' if sl<=-.18 else 'flat'
                T=TEMPL[shape]+([[0,2,1,3],[0,1,2,3,1,2]] if shape=='up' else [[3,1,2,0],[3,2,1,0,2,1]] if shape=='down' else []);T=[x for x in T if len(x)>2 or len(part)<=(4 if d<3 else 8)]   # 長い交互押しは使わない
                T=[x for x in T if x not in hist[-2:]] or T;tp=T[rng.integers(len(T))];hist.append(tp)
                k=slots.index(part[0]);bf=L.get(slots[k-1]) if k and (part[0]-slots[k-1])*st<.4 else None;rot=0
                if bf is not None:
                    for r_ in range(len(tp)):
                        if tp[r_]!=bf and (tp[r_]<2)!=(bf<2):rot=r_;break
                for x,j in enumerate(part):L[j]=tp[(x+rot)%len(tp)]
        i=e+1
    # 同じ音型の小節は同じ配置に。8小節ごとに左右を返して変化をつける
    by=collections.defaultdict(list)
    for j in slots:by[j//16].append(j%16)
    seen={}
    for b in sorted(by):
        k=tuple(by[b])
        if len(k)<3:continue
        c=next((c for c in seen.get(k,[])[::-1] if b-c<=16 and (b-c)%2==0),None)
        if c is not None:
            pb=[praw.get(b*16+s) for s in k];pc=[praw.get(c*16+s) for s in k];ok=np.mean([x is None or y is None or abs(x-y)<=1 for x,y in zip(pb,pc)])
            if ok>=.7:
                mir=(b//8)!=(c//8) and sum(x is not None for x in pb)<=.35*len(k)
                for s in k:v=L[c*16+s];L[b*16+s]=3-v if mir else v
        seen.setdefault(k,[]).append(b)
    return L

def side_holds(X,d,fxh,sp,rng):
    """HARD以上：旋律が伸びている所で、片手は端の鍵を押さえ、反対の手で刻む"""
    if d<2:return[]
    out=[];nb=X['nb'];cand=[]
    for b in range(nb):
        if any(p-1<=b<r+1 for p,r in WINGS[X['sid']]) or X['I'][b]<.3:continue
        for s,ln in((0,8),(8,7),(0,6)):
            j=b*16+s
            if j+ln>=X['n']:continue
            m=slice(j+1,j+ln-1);same=np.mean(np.abs(X['pit'][m]-X['pit'][j])<.09)
            cand.append((X['Ln'][j]*.6+X['hen'][m].mean()*.8+same*.8-(.3 if X['I'][b]>.8 else 0),j,ln))
    cand.sort(reverse=True);cap=int(nb*(.16 if d==2 else .14));used=set();side=0
    for sc,j,ln in cand:
        b=j//16
        if len(out)>=cap or sc<.8:break
        if b in used or (b-1 in used and b-2 in used):continue
        used.add(b);out.append((j,ln))
    out.sort();return[(j,ln,(0 if i%2==0 else 3)) for i,(j,ln) in enumerate(out)]

def place(X,d,slots,L,hold,chord,fxh,sh,sp):
    """弾けるようにする：押さえている手の鍵は避け、近すぎる連打をなくす"""
    t,st,q=X['t'],X['st'],X['T'];mg=[.40,.31,.24,.155][d];out=[];last=[-9.]*4;busy=[-9.]*4;pl=[];rl={}
    H=[(t[s],t[s]+ln*st,lane) for s,ln,lane in fxh]+[(t[s],t[s]+ln*st,10+l) for s,ln,l in sh]
    for s,ln,l in sh:out.append((s,l,ln))
    shs={s:l for s,ln,l in sh}
    for j in slots:
        tj=t[j];al={0,1,2,3}
        for a,b,side in H:
            if a-.05<=tj<=b+.146:
                if side>=10:al&=({2,3} if side==10 else {0,1})
                elif d<=1:al&=({2,3} if side==4 else {0,1})
                else:al&=({1,2,3} if side==4 else {0,1,2})
        if j in shs:                                   # 押さえる鍵と同時の一打は、反対の手だけ（大きな音のときだけ）
            if j not in chord:last[shs[j]]=tj;continue
        w=[L[j]]
        if j in chord and j not in shs:a=w[0];w.append({0:2,1:3,2:0,3:1}[a] if d>=2 and (j//4)%3==1 else 3-a)
        got=[]
        pj=[o for o in out if tj-t[o[0]]<.56*q and t[o[0]]<tj] ;near={o[1] for o in pj}
        if len(w)==2 and near&set(w):                 # 直前の鍵と重ならない組み合わせにする
            c=[p for p in ((0,3),(1,2),(0,2),(1,3)) if not near&set(p)]
            if c:w=list(min(c,key=lambda p:abs(p[0]-w[0])+abs(p[1]-w[1])))
        lim=[3,2,4,4][d]
        full={l for l in range(4) if rl.get(l,(0,-9))[0]>=lim and tj-rl[l][1]<1.06*q}
        for v in w:
            f=lambda l,g=mg:l in al and l not in got and tj>=busy[l]-1e-6 and tj-last[l]>=g-1e-6
            if not f(v) or v in full:
                c=[l for l in range(4) if f(l) and l!=v and l not in full] or [l for l in range(4) if f(l) and l!=v] or [l for l in range(4) if f(l,max(.145,st*1.5))]
                if not c:continue
                h=pl[-1] if pl else 1;v=min(c,key=lambda l:(abs(l-v),(l<2)==(h<2),abs(l-1.5)))
            got.append(v)
        for x,l in enumerate(got):
            ln=hold.get(j,0) if x==0 and len(got)==1 else 0;out.append((j,l,ln));last[l]=tj+ln*st;busy[l]=tj+ln*st+(.13 if ln else 0)
        for l in got:c_,u=rl.get(l,(0,-9));rl[l]=(c_+1 if tj-u<1.06*q else 1,tj)
        for l in range(4):
            if l not in got and l in rl:rl[l]=(0,-9)
        if got:pl.append(got[0])
    return sorted(out)

def build(X,d,rng):
    t,st,q,n=X['t'],X['st'],X['T'],X['n'];bar=np.arange(n)//16;act=np.nonzero(X['S']>.2)[0];span=t[act[-1]]-t[act[0]]
    tgt=min(NPS[d],[9,9,.52,.78][d]*4/q)*span;fxh,tp=gen.fx_plan(X,d);sp=gen.space_plan(X,d,tp);spset=set(sp);goal=section_goal(X)
    lv=np.array([level_of(j%16) for j in range(n)]);S=X['S'] if d<3 else np.maximum(X['S'],.72*X['Hn']*(X['I'][bar]>=.5))
    if d==2:S=np.maximum(X['S'],.5*X['Hn']*(X['I'][bar]>=.6)*(lv==3))
    P=S*(.62+.38*X['I'][bar])*np.array([1.22,1.14,1.08,1,1])[lv]
    fill=(gen.phrase(X)[bar]==7)&(np.arange(n)%16>=8)&(X['I'][bar]>=.4)                       # 8小節の終わりのフィル
    if d>=2:P=P*np.where(fill,1.25,1)
    ex=np.zeros(n,bool)
    if d<=1:ex[sp]=True
    if d<=1:                                                                                  # スペースのすぐ隣は空ける
        for j in sp:ex[max(0,j-1):j+2]=True
    if d==2:ex|=(lv==4)&(X['I'][bar]<.42)
    if d>=2:
        for j in range(n):
            if lv[j]==4 and under(fxh,j):ex[j]=True
    sh=side_holds(X,d,fxh,sp,rng)
    for s,ln,l in sh:
        for j in range(max(0,s-1),min(n,s+ln+2)):
            if lv[j]==4 or(d==2 and lv[j]==3 and q<.36 and j%4==2 and (j//4)%2):ex[j]=True
    nfx=len(fxh)+len(sp)+len(sh);want=(tgt-nfx)/(1+CH[d])
    for _ in range(5):
        slots=pick(X,P,d,max(10,want),ex,goal);slots=settle(X,P,d,slots,ex);slots=fill_gaps(X,P,d,slots,ex,fxh,sp)
        # 長押し：伸びている音ほど優先し、割合の目標まで
        C=[];mn=[4,4,3,3][d];rest=[4 if q<.45 else 2,2,2,2][d]
        for i,a in enumerate(slots):
            b=slots[i+1] if i+1<len(slots) else min(n-1,a+24);b=min([b]+[x for x in sp if x>a]) if d==0 else b;gap=b-a
            if d<=1 and a in spset or gap<mn+rest or X['Ln'][a]<.22:continue
            m=slice(a+1,b-1);same=np.abs(X['pit'][m]-X['pit'][a])<.09;k=int(np.nonzero(same)[0][-1])+2 if same.any() else mn
            ln=min(max(k,mn),gap-rest,[16,16,16,12][d]);ln=ln//2*2 if d<=2 else ln
            if ln<mn or any(under(fxh,x) for x in range(a,a+ln+2)) or any(s-1<=x<=s+l+1 for s,l,_ in sh for x in(a,a+ln)):continue
            C.append((X['Ln'][a]*.5+X['hen'][m].mean()/(X['hen'][a]+.2)*.5+same.mean()*.7+(.15 if lv[a]<=2 else 0),a,ln))
        C.sort(reverse=True);cap=max(0,int(HOLD[d]*len(slots))-len(sh));hold={a:ln for sc,a,ln in C[:cap] if sc>.55}
        # 同時押し：いちばん大きな音から。速い流れの中では拍の頭だけ
        ss=set(slots);cand=[];
        for j in slots:
            if j in hold or under(fxh,j) or (d<=2 and j in spset):continue
            near=(j-1 in ss)or(j+1 in ss);l8=(j-2 in ss)or(j+2 in ss)
            if d==0 or(d==1 and(lv[j]>1 or l8 or X['I'][bar[j]]<.45))or(d==2 and(lv[j]>2 or near))or(d==3 and(lv[j]==4 or(near and lv[j]>2))):continue
            cand.append((X['S'][j]*(.6+.4*X['I'][bar[j]])+.35*max(0,X['Mn'][j]-.4)+(.2 if lv[j]==0 else .08 if lv[j]==1 else 0),j))
        cand.sort(reverse=True);cap=int(CH[d]*len(slots));pb=collections.Counter();chord=set()
        for sc,j in cand:
            if len(chord)>=cap:break
            if pb[bar[j]]>=[0,1,2,4][d]:continue
            chord.add(j);pb[bar[j]]+=1
        L=lanes_for(X,d,slots,rng);bt=place(X,d,slots,L,hold,chord,fxh,sh,sp);tot=len(bt)+len(fxh)+len(sp)
        if abs(tot-tgt)<=.03*tgt:break
        want*=np.clip((tgt-nfx)/max(1,tot-nfx),.75,1.3)
    N=[dict(t=float(t[j]),lane=int(l),len=float(ln*st)) for j,l,ln in bt]+[dict(t=float(t[s]),lane=l,len=float(ln*st)) for s,ln,l in fxh]+[dict(t=float(t[j]),lane=6,len=0.) for j in sp]
    N=[x for x in N if x['t']>=.2];N.sort(key=lambda x:(x['t'],x['lane']));return N

def lint2(N,d,X):
    bad=gen.lint(N,d,X);bad=[b for b in bad if not b.startswith('jack')];st=X['st'];q=X['T'];mg=[.40,.31,.24,.145][d]
    by=collections.defaultdict(list)
    for x in N:by[x['lane']].append(x)
    for l in range(4):
        for a,b in zip(by[l],by[l][1:]):
            if b['t']-a['t']-a['len']<min(mg,.145 if d>=2 else mg)-1e-4:bad.append(f'連打 lane{l} @{b["t"]:.2f}')
    if d<=1:                                               # 長押し中は何も置かない（翼の長押しは反対の手だけ）
        for a in N:
            if a['lane']<4 and a['len']>0 and any(a['t']+.01<x['t']<a['t']+a['len']-.01 for x in N if x['lane']!=a['lane'] and x['lane']!=6):bad.append(f'長押し中の打鍵 @{a["t"]:.2f}')
    # 手が足りるか：同じ瞬間に、押さえている鍵も含めて4つまで
    ev=sorted({round(x['t'],4) for x in N})
    for e in ev:
        h=[x['lane'] for x in N if x['t']-1e-4<=e<=x['t']+x['len']+1e-4]
        L_=[l for l in h if l in(4,0,1)];R_=[l for l in h if l in(5,2,3)]
        if len(L_)>2 or len(R_)>2:bad.append(f'片手に3つ @{e:.2f} {h}')
    at=collections.defaultdict(set)
    for x in N:
        if x['lane']<4:at[round(x['t'],4)].add(x['lane'])
    rn={};pt=-9
    for u in sorted(at):
        for l in range(4):
            rn[l]=(rn.get(l,0)+1 if u-pt<1.05*q else 1) if l in at[u] else 0
            if rn[l]>=[4,3,5,5][d]:bad.append(f'同じ鍵{rn[l]}連 @{u:.2f}');rn[l]=0
        pt=u
    return bad

if __name__=='__main__':
    dst=sys.argv[1] if len(sys.argv)>1 else OUT;meta=json.load(open(A+'meta.json'))
    only=sys.argv[2:] or list(SONGS)                           # 曲を指定すると、その曲だけ作り直す
    for sid in only:
        X=pickle.load(open(A+sid+'.X.pkl','rb'));meta[sid]['levels']=[];meta[sid]['notes']=[]
        for d in range(4):
            if sid=='s1' and d==3:                             # 作者の手づくり譜面はそのまま
                c=json.load(open(OUT+'s1_3.json'));json.dump(c,open(f'{dst}{sid}_{d}.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'));meta[sid]['levels'].append(c['level']);meta[sid]['notes'].append(len(c['notes']));continue
            best=None
            for seed in range(14):                              # 乱数を変えて作り、決まりに反する所がいちばん少ないものを採る
                N=build(X,d,np.random.default_rng(int(sid[1])*100+d*10+seed));b=lint2(N,d,X)
                if best is None or len(b)<len(best[1]):best=(N,b)
                if not b:break
            N,b=best;avg,pk,lv=gen.stats(N);lag,ct=gen.lag_test(N,X)
            for x in N:x['t']=round(x['t'],4);x['len']=round(x['len'],4)
            json.dump(dict(title=X['title'],difficulty=DN[d],bpm=round(X['bpm'],3),ofs=round(X['d0'],4),level=lv,wings=gen.wing_times(X),notes=N),open(f'{dst}{sid}_{d}.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
            meta[sid]['levels'].append(lv);meta[sid]['notes'].append(len(N));c=collections.Counter(x['lane'] for x in N)
            print(f"{sid} {DN[d]:6s} n={len(N):4d} nps={avg:.2f} peak={pk:.1f} Lv{lv:2d} 長押し={sum(x['len']>0 for x in N):3d} レーン={[c[i] for i in range(7)]} ずれ={lag:+d}ms {'OK' if not b else str(len(b))+'件 '+str(b[:3])}")
    if dst==OUT:                                               # レベルとノーツ数を meta.js に書き戻す（同期用データはそのまま）
        src=open(OUT+'meta.js',encoding='utf-8').read();i=src.index('{');j=src.rindex('}')+1;m=json.loads(src[i:j])
        for sid in only:
            X=pickle.load(open(A+sid+'.X.pkl','rb'));m[sid]['levels']=meta[sid]['levels'];m[sid]['notes']=meta[sid]['notes'];m[sid]['ofs']=round(X['d0'],4)
        open(OUT+'meta.js','w',encoding='utf-8').write(src[:i]+json.dumps(m,ensure_ascii=False,separators=(',',':'))+src[j:])
