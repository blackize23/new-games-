from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, glob
N=1024; rng=np.random.default_rng(3)
f=[x for x in glob.glob('/home/user/new-games-/assets/fonts/*') if x.lower().endswith(('ttf','otf')) and 'aramond' in x and 'talic' not in x][0]
bg=Image.new('RGBA',(N,N),(0,0,0,0)); m=Image.new('L',(N,N),0)
ImageDraw.Draw(m).rounded_rectangle((50,50,N-50,N-50),200,fill=255)
y=np.linspace(0,1,N)[:,None,None]; g=(1-y)*np.array([20,24,31])+y*np.array([7,8,11]); g=np.repeat(g,N,1).astype('uint8')
bg.paste(Image.fromarray(g),(0,0),m)
t=Image.new('L',(N,N),0); d=ImageDraw.Draw(t); fo=ImageFont.truetype(f,760); d.text((N/2,N/2+10),'E',font=fo,fill=255,anchor='mm')
a=np.array(t)/255.; out=np.zeros((N,N)); yy,xx=np.nonzero(a>0.5)
fade=np.clip((np.arange(N)[None,:]-430)/330,0,1)*0.55+np.clip((560-np.arange(N)[:,None])/520,0,1)*0.55
noise=np.array(Image.fromarray((rng.random((128,128))*255).astype('uint8')).resize((N,N),3))/255.
out=a*(noise>fade*1.05)
img=np.array(bg).astype(float); col=np.array([232,223,204])
img[...,:3]=img[...,:3]*(1-out[...,None])+col*out[...,None]
im=Image.fromarray(img.astype('uint8')); d=ImageDraw.Draw(im)
i=rng.choice(len(yy),900)
for k in i:
    u=rng.exponential(1.); px=xx[k]+u*95*(.4+rng.random()); py=yy[k]-u*80*(.3+rng.random())
    if fade[yy[k],xx[k]]>.35 and 90<px<N-90 and 90<py<N-90:
        r=rng.uniform(1.5,7)*np.exp(-u*.4); c=(232,150,70) if rng.random()<.16 else (200,192,176); d.ellipse((px-r,py-r,px+r,py+r),fill=c+(255,))
im.resize((512,512),1).save('/home/user/new-games-/assets/art/ui/icono.png')
im.save('/home/user/new-games-/assets/art/ui/icono.ico',sizes=[(256,256),(128,128),(64,64),(48,48),(32,32),(16,16)])
