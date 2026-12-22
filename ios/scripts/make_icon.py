#!/usr/bin/env python3
"""Al-Nesr icon: gold eagle-wing chevrons on navy, stdlib only (no Pillow)."""
import os, struct, zlib
SIZE=1024; BG=(10,22,40); GOLD=(201,162,39); WHITE=(245,247,250)
def pixels():
    px=bytearray(bytes(BG)*SIZE*SIZE)
    def setp(x,y,c=GOLD):
        if 0<=x<SIZE and 0<=y<SIZE:
            i=(y*SIZE+x)*3; px[i:i+3]=bytes(c)
    def thick_line(x0,y0,x1,y1,w,c=GOLD):
        steps=max(abs(x1-x0),abs(y1-y0),1)
        for s in range(steps+1):
            x=int(x0+(x1-x0)*s/steps); y=int(y0+(y1-y0)*s/steps)
            for dy in range(-w//2,w//2):
                for dx in range(-w//2,w//2):
                    if dx*dx+dy*dy<=(w//2)**2: setp(x+dx,y+dy,c)
    # Eagle wings: three sweeping chevrons + head dot
    for i,off in enumerate((0,120,240)):
        thick_line(150,430+off,512,240+off,54-i*6)
        thick_line(512,240+off,874,430+off,54-i*6)
    thick_line(512,560,512,820,60)
    for dy in range(-46,47):
        for dx in range(-46,47):
            if dx*dx+dy*dy<=46*46: setp(512+dx,205+dy,WHITE)
    return px
def write_png(path,px):
    def chunk(t,d):
        c=struct.pack(">I",len(d))+t+d
        return c+struct.pack(">I",zlib.crc32(t+d)&0xFFFFFFFF)
    raw=bytearray(); stride=SIZE*3
    for y in range(SIZE):
        raw.append(0); raw.extend(px[y*stride:(y+1)*stride])
    png=(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",SIZE,SIZE,8,2,0,0,0))
         +chunk(b"IDAT",zlib.compress(bytes(raw),6))+chunk(b"IEND",b""))
    os.makedirs(os.path.dirname(path),exist_ok=True)
    open(path,"wb").write(png)
if __name__=="__main__":
    out=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),"..","AlNesr","Assets.xcassets","AppIcon.appiconset","AppIcon.png"))
    write_png(out,pixels()); print("icon generated:",out)
