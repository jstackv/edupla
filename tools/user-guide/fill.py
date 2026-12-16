import sys, pymupdf
from PIL import Image
for f in sys.argv[1:]:
    d=pymupdf.open(f); low=[]
    for i in range(2,len(d)-1):
        p=d[i].get_pixmap(dpi=30); im=Image.frombytes('RGB',(p.width,p.height),p.samples).convert('L'); w,h=im.size; px=im.load()
        top=int(h*0.08); bot=int(h*0.92); last=0
        for y in range(top,bot):
            if any(px[x,y]<235 for x in range(0,w,2)): last=y
        fill=(last-top)/(bot-top)
        if fill<0.45: low.append((i+1,round(fill,2)))
    print(f.split('/')[-1], len(d),'pages; sparse pages:',low)
