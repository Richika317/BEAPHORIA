import json,pickle,sys,numpy as np
from PIL import Image,ImageDraw
def viz(sid,d,b0=0,nbars=48,out=None,path=None):
    X=pickle.load(open(f'/home/claude/an/{sid}.X.pkl','rb')); N=json.load(open(path or f'/home/claude/bephoria/charts/{sid}_{d}.json'))['notes']
    st=X['st']; d0=X['d0']; RH=13; CW=15; per=12; bw=6*CW+34; rows=(nbars+per-1)//per; bh=16*RH+16
    im=Image.new('RGB',(per*bw+10,rows*bh+6),(18,18,34)); g=ImageDraw.Draw(im)
    order=[4,0,1,2,3,5]; col={4:(255,170,60),5:(255,170,60),0:(120,220,255),1:(120,220,255),2:(160,255,190),3:(160,255,190)}
    for bi in range(nbars):
        b=b0+bi; x0=5+(bi%per)*bw; y0=3+(bi//per)*bh+16*RH
        g.text((x0,y0+1),f'{b} I{X["I"][b]:.1f}' if b<X['nb'] else '',fill=(150,150,170))
        for s in range(17):
            y=y0-s*RH; g.line([(x0,y),(x0+6*CW,y)],fill=(90,90,120) if s%4==0 else (40,40,60))
        for li in range(7): g.line([(x0+li*CW,y0),(x0+li*CW,y0-16*RH)],fill=(50,50,70))
        if b<X['nb']:
            for s in range(16):
                j=b*16+s; y=y0-s*RH
                for i,(arr,c) in enumerate(((X['Kn'],(255,80,80)),(X['Mn'],(80,255,80)),(X['Ln'],(90,140,255)),(X['Hn'],(200,200,200)))):
                    v=min(1,arr[j]); g.rectangle([x0+6*CW+3+i*6,y-3,x0+6*CW+3+i*6+4,y+2],fill=tuple(int(k*v) for k in c))
    for x in N:
        j=(x['t']-d0)/st; b=int(j//16)-b0
        if not 0<=b<nbars: continue
        s=j-16*(b+b0); x0=5+(b%per)*bw+order.index(x['lane'])*CW; y0=3+(b//per)*bh+16*RH; y=y0-s*RH
        if x['len']>0: g.rectangle([x0+3,y-x['len']/st*RH,x0+CW-3,y],fill=tuple(k//2 for k in col[x['lane']]))
        g.rectangle([x0+1,y-2,x0+CW-1,y+2],fill=col[x['lane']])
    im.save(out or f'/home/claude/an/v_{sid}_{d}.png'); return im.size
if __name__=='__main__': print(viz(sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])))
