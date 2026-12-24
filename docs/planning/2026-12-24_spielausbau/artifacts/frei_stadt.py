# Weißen Grund entfernen, Erdsockel abschneiden, als WebP ablegen: python frei_stadt.py [name=sockel ...]
import sys,os,glob
import numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage as nd
O="F:/Comfy-Desktop/ComfyUI-Shared/output/Entwurf/"; Z="_oberflaeche-bilder/"
so={"park":"352","brunnen":"165","baum":"62","blumen":"45"}; so.update(a.split("=") for a in sys.argv[1:])
br={'ruine-theater':460,'ruine-sternwarte':360,'sternwarte':360,'theater':460,'atelier':360,'faerberei':360,'markt':360,'baum':150,'brunnen':150,'blumen':150}
for f in sorted(glob.glob(O+"stadt-*_00001_.png")):
    n=os.path.basename(f)[6:-11]; neu=sorted(glob.glob(O+f"stadt-{n}_0*.png"))[-1]
    im=Image.open(neu).convert("RGB")
    if n in('gras','pflaster'):
        # nahtlos: Rand mit versetzter Kopie überblenden
        a=np.asarray(im.resize((512,512),Image.LANCZOS)).astype(float); r=np.roll(a,(256,256),(0,1)); x=np.abs(np.linspace(-1,1,512)); m=np.clip((np.maximum.outer(x,x)-.55)/.4,0,1)[...,None]
        im=Image.fromarray((a*(1-m)+r*m).astype('uint8')); im.save(Z+f"stadt-{n}.webp",quality=78,method=6); continue
    a=np.asarray(im).astype(int); hell=(a.min(2)>232)&(a.max(2)-a.min(2)<12)
    l,k=nd.label(hell); rand=set(np.unique(np.r_[l[0],l[-1],l[:,0],l[:,-1]]))-{0}; bg=np.isin(l,list(rand))
    rein=(a.min(2)>243); l2,k2=nd.label(rein&~bg); gr=nd.sum(np.ones_like(l2),l2,range(1,k2+1)); 
    for i,g in enumerate(gr,1):
        if g>(12 if n in("baum","park","haus-3","cafe") else 150) and (n!='waschsalon' or nd.center_of_mass(l2==i)[0]>a.shape[0]*.4): bg|=(l2==i)
    vg=~nd.binary_dilation(bg,iterations=2); l3,_=nd.label(vg); gg=nd.sum(np.ones_like(l3),l3,range(1,_+1)); vg=l3==(int(np.argmax(gg))+1)
    alpha=vg.astype(float); s=int(so.get(n,30))
    if s:
        h=alpha.shape[0]; y=np.arange(h)[:,None]; unten=np.where(vg.any(0),h-1-np.argmax(vg[::-1],0),-1)
        alpha*=np.clip((unten[None,:]-s-y)/8,0,1)
    al=Image.fromarray((alpha*255).astype('uint8')).filter(ImageFilter.GaussianBlur(.8)); im.putalpha(al); im=im.crop(al.point(lambda v:255 if v>30 else 0).getbbox())
    w=br.get(n,280); im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS); im.save(Z+f"stadt-{n}.webp",quality=84,method=6); print(n,im.size,os.path.getsize(Z+f"stadt-{n}.webp")//1024,'KB')
