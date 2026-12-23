# Paints the backdrops behind the icon designs: b2 sled ride (b2wide for Android), b3 close-up, b4 golden acorn
from PIL import Image,ImageDraw,ImageFilter
import math,random
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
n=1024
def rad(a,b,cx=512,cy=480,R=720):
    im=Image.new('RGB',(256,256));p=im.load()
    for y in range(256):
        for x in range(256):
            t=min(1,math.hypot(x*4-cx,y*4-cy)/R);p[x,y]=tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))
    return im.resize((n,n),Image.BICUBIC)
def ov(im,polys,col,al,bl=1):
    m=Image.new('L',(n,n));d=ImageDraw.Draw(m)
    for q in polys:d.polygon(q,fill=al)
    im.paste(col,(0,0),m.filter(ImageFilter.GaussianBlur(bl)))
# 2: 1536 px wide canvas for Android; its middle 1024 px is the iPhone icon
n=1536
im=Image.new('RGB',(384,384));p=im.load()
for y in range(384):
    for x in range(384):
        t=min(1,math.hypot(x*4-956,y*4-506)/1150);p[x,y]=tuple(int(a+(c-a)*t) for a,c in zip((190,240,255),(30,140,235)))
im=im.resize((n,n),Image.BICUBIC)
random.seed(4)
def st(x,y,l,w,s=.55):return[(x,y),(x+l,y-l*s-w/2),(x+l,y-l*s+w/2)]
ov(im,[st(random.randint(300,1250),random.randint(200,900),random.randint(250,600),random.randint(8,26)) for _ in range(15)],(255,255,255),130)
d=ImageDraw.Draw(im)
f=lambda x,c:c-(x-256)*.479+256
for c,col in((985,(255,176,60)),(1010,(255,140,24)),(1065,(238,108,16))):d.polygon([(0,n),(0,f(0,c)),(n,f(n,c)),(n,n)],fill=col)
im.save('b2wide.png');im.crop((256,256,1280,1280)).save('b2.png')
import os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
n=1024
rad((255,236,110),(255,176,10)).save('b3.png')
# 4: purple with burst + trail to the upper right
im=rad((176,92,255),(66,16,150),470,560,760)
ov(im,[[(470,560),(470+1500*math.cos(t),560+1500*math.sin(t)),(470+1500*math.cos(t+.2),560+1500*math.sin(t+.2))] for t in [k*2*math.pi/16 for k in range(16)]],(255,255,255),26)
def tr(w,o):
    c,s=math.cos(-.72),math.sin(-.72);f=lambda u,v:(430+u*c-v*s,600+u*s+v*c);return[f(0,-w+o),f(1100,-w*.45+o*1.3),f(1100,w*.45+o*1.3),f(0,w+o)]
ov(im,[tr(255,0)],(255,110,40),235,5);ov(im,[tr(180,-10)],(255,176,30),255,4);ov(im,[tr(95,10)],(255,240,140),255,4)
im.save('b4.png')
