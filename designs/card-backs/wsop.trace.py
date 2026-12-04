from PIL import Image, ImageFilter
import numpy as np, potrace, os
D=os.path.dirname(os.path.abspath(__file__))
S=6
src=Image.open(os.path.join(D,'wsop.scan.jpg')).convert('RGB').crop((7,16,393,566))
W,H=src.size
big=src.resize((W*S,H*S),Image.LANCZOS).filter(ImageFilter.GaussianBlur(S*.45))
a=np.array(big).astype(float); r,g,b=a[...,0],a[...,1],a[...,2]
lum=.3*r+.59*g+.11*b
redm=((r-g)>100)&((r-b)>85)
blkm=(lum<120)&~redm
o=np.array(src).astype(int); ro=o[...,0];go=o[...,1];bo=o[...,2]
rm=((ro-go)>110); bm=(o.mean(2)<60)
red=tuple(np.median(o[rm],0).astype(int)); blk=tuple(np.median(o[bm],0).astype(int))
print('red',red,'blk',blk)
def path(mask):
    bm=potrace.Bitmap(~mask); pl=bm.trace(turdsize=10,alphamax=1.0,opticurve=True,opttolerance=0.2)
    d=[]
    for c in pl:
        s=c.start_point; d.append(f'M{s.x/S:.2f} {s.y/S:.2f}')
        for seg in c.segments:
            if seg.is_corner: d.append(f'L{seg.c.x/S:.2f} {seg.c.y/S:.2f}L{seg.end_point.x/S:.2f} {seg.end_point.y/S:.2f}')
            else: d.append(f'C{seg.c1.x/S:.2f} {seg.c1.y/S:.2f} {seg.c2.x/S:.2f} {seg.c2.y/S:.2f} {seg.end_point.x/S:.2f} {seg.end_point.y/S:.2f}')
        d.append('Z')
    return ''.join(d)
hx=lambda c:'#%02x%02x%02x'%c
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 350"><rect width="250" height="350" rx="16" fill="#ffffff"/>
<g transform="scale({250/W:.5f} {350/H:.5f})"><path fill-rule="evenodd" fill="{hx(red)}" d="{path(redm)}"/><path d="M124 72.6H75.3V473.4H124M264 72.6H314.2V473.4H264" fill="none" stroke="{hx(red)}" stroke-width="1.4"/><path fill-rule="evenodd" fill="{hx(blk)}" d="{path(blkm)}"/></g></svg>'''
open(os.path.join(D,'wsop.svg'),'w').write(svg); print(len(svg))
