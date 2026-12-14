"""Run with Blender in background mode. Build the night desk additions separately."""
import bpy, math, random, numpy as np
from pathlib import Path
from math import pi, sin, cos
from mathutils import Vector
root = Path(__file__).resolve().parents[2]
out = root/'public/models'
scene = bpy.data.scenes.new('Night accessories')
bpy.context.window.scene = scene
random.seed(23)
choice = random.choice
uniform = random.uniform
vertices, faces, colors = [], [], []
def face(points, color):
    faces.append(tuple(range(len(vertices),len(vertices)+len(points))))
    vertices.extend(points)
    palette = [color]*len(points) if isinstance(color,str) else color
    colors.extend(tuple((c/255)**2.2 for c in bytes.fromhex(tint))+(1,) for tint in palette)

def finish(name,location):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    attr=mesh.color_attributes.new('Tint','BYTE_COLOR','POINT')
    for p,c in zip(attr.data,colors): p.color=c
    ob=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(ob)
    ob.location=location
    vertices.clear();faces.clear();colors.clear()

# millimetres, front is negative Y
def rings(x,y,levels,n,axis=False):
    rows=[]
    for h,r,c in levels:
        row=[]
        for i in range(n):
            a=2*pi*i/n
            u,v=r*cos(a),r*sin(a)
            row.append((h,x+u,y+v) if axis else (x+u,y+v,h))
        if rows:
            for i in range(n): face([rows[-1][i-1],rows[-1][i],row[i],row[i-1]],c)
        rows.append(row)
    face(rows[0][::-1],levels[0][2]);face(rows[-1],levels[-1][2])

def box(x,y,z,w,d,h,c,b=0):
    w/=2;d/=2;h/=2
    loop=[(-w,-d),(w,-d),(w,d),(-w,d)] if not b else [(-w+b,-d),(w-b,-d),(w,-d+b),(w,d-b),(w-b,d),(-w+b,d),(-w,d-b),(-w,-d+b)]
    lo=[(x+i,y+j,z-h) for i,j in loop]
    hi=[(x+i,y+j,z+h) for i,j in loop]
    face(lo[::-1],c);face(hi,c)
    for i in range(len(loop)):face([lo[i-1],lo[i],hi[i],hi[i-1]],c)

# Split-window camper. Rounded transverse sections keep the roof and belt continuous.
ivory='fff0ce'; red='f34117'; tire='14101c'; glass='193451'; gold='f8bd61'
chrome='dce2df'
def coachwork(sections):
    previous=None
    for z,w,d,r,color in sections:
        rim=[]
        for k in range(4):
            for j in range(4):
                a=(k+j/3)*pi/2
                rim.append(((w-r)*(1 if k in (0,3) else -1)+r*cos(a),
                            (d-r)*(1 if k<2 else -1)+r*sin(a),z))
        if previous:
            for i in range(len(rim)):
                face([previous[i-1],previous[i],rim[i],rim[i-1]],color)
        else: face(rim[::-1],color)
        previous=rim
    face(rim,color)
coachwork([(9,29,63,8,'86210f'),(13,32,66,9,'b22c14'),(38,32,66,9,red),
           (40,32.7,66.6,9,chrome),(42,32,66,9,ivory),(64,30,64,9,ivory),
           (65,33,67,10,'cca875'),(67,33,67,10,ivory),(71,29,63,12,ivory),
           (73,23,56,14,ivory)])
for end in (-1,1):
    box(0,66*end,12,67,7,5,chrome,3)
    for x in (-19,19): box(x,69*end,12,4,3,8,'625548')
face([(-24,-66.85,41),(0,-66.85,20),(24,-66.85,41)],ivory)
def pane(center,width,side,front=False):
    def point(u,z,depth):
        edge=(66 if front else 32)-(z-42)/11+depth
        return (center+u,-edge,z) if front else (side*edge,center+u,z)
    for inset,c in [(0,'483d38'),(1,glass)]:
        w=width/2-inset
        low,high=43+inset,62-inset
        face([point(u,z,.24+inset*.22) for u,z in
              [(-w+2,low),(w-2,low),(w,low+2),(w,high-2),(w-2,high),(-w+2,high),(-w,high-2),(-w,low+2)]],c)
    face([point(u,z,.65) for u,z in [(-w+1,59),(-w+1,53),(w-2,58),(w-2,60)]],'517494')
def disc(x,z,y,r,c,n=16):
    face([(x+r*cos(i*2*pi/n),y,z+r*sin(i*2*pi/n)) for i in range(n)],c)
for s in (-1,1):
    pane(s*12,22,s,True)
    for i in range(5): pane(-44+i*22,20,s)
    box(s*34,-51,46,7,3,3,chrome)
    box(s*37,-51,50,3,6,10,ivory,1)
    for y in (-33,-10,14):
        box(s*32.12,y,27, .5,.85,22,'ab2817')
    for y in (-38,-14,9):box(s*32.55,y,34,1.4,6,2,chrome)
    for i in range(5):box(s*32.2,47,27+i*2,1,13,1,'912016')
    box(s*32,0,14,1,46,2,chrome)
    for y in (-39,39):
        x=32*s
        rings(y,12,[(x-4,12,tire),(x+4,12,tire)],16,True)
        rings(y,12,[(x-4.4,8,ivory),(x+4.4,8,ivory)],16,True)
        rings(y,12,[(x-5,6,'b73110'),(x+5,6,'b73110')],12,True)
        rings(y,12,[(x-5.6,4,chrome),(x+5.6,4,chrome)],12,True)
        for i in range(10):
            face([(s*32.8,y+r*cos(a),12+r*sin(a)) for a,r in
                  [(i*pi/10,13),(i*pi/10,15),((i+1)*pi/10,15),((i+1)*pi/10,13)]],'ff8561')
    disc(s*21,24,-66.9,6,chrome);disc(s*21,24,-67.1,4.5,'fffcb8')
    disc(s*21,35,-67,2,'ffad1a')
disc(0,34,-67,8,chrome)
disc(0,34,-67.2,7,glass)
for points in [[(-5,38),(-3,38),(0,31),(3,38),(5,38),(1,29),(-1,29)],[(-6,35),(-5,35),(-3,30),(0,34),(3,30),(5,35),(6,35),(3,28),(0,32),(-3,28)]]:
    face([(x,-67.5,z) for x,z in points[::-1]],ivory)
finish('Camper',(323,-195,0))

# Turned white ceramic bowl with a rolled lip and recessed soil.
pot_origin=(514,90,0)
profile=[(0,34),(2,38),(5,44),(10,49),(17,53),(25,55),(34,55.5),
         (42,55),(49,53.5),(51,52),(51,49),(49,48),(43,47)]
rings(0,0,[(z,r,'fffefa') for z,r in profile],32)
finish('WhiteCeramic',pot_origin)
rings(0,0,[(45,49,'211814'),(47,49,'32241a')],28)

# Fleshy, tapered aloe leaves. Each cross-section follows the blade's tilt.
def blade(angle,reach,rise,width):
    radial=Vector((cos(angle),sin(angle),0))
    side=Vector((-sin(angle),cos(angle),0))
    up=Vector((0,0,1))
    normal=(reach*up-rise*radial).normalized()
    prev=None
    for t,w,edge,core,back in [
        (0,.56,'3a661c','133808','193e11'),
        (.27,1,'8ecf47','286d21','40832c'),
        (.59,.72,'c7ec78','49982c','6fb740'),
        (.86,.27,'aace57','38842a','47882c')]:
        mid=radial*(reach*t)+up*(44+rise*(.64*t+.36*t*t))
        rim=mid+normal*(width*w*.2)
        row=[rim-side*w*width,mid,rim+side*w*width,mid-normal*width*w*.42]
        palette=[edge,core,edge,back]
        if prev:
            for k in range(4):
                face([prev[k-1],row[k-1],row[k],prev[k]],
                     [last[k-1],palette[k-1],palette[k],last[k]])
        prev,last=row,palette
    tip=radial*reach+up*(44+rise)
    for k in range(4):
        face([prev[k-1],tip,prev[k]],[last[k-1],'285f1e',last[k]])

for layer,(count,r,h,w) in enumerate([(7,85,36,22),(6,82,76,23),(5,64,111,21),(4,34,131,17),(2,13,119,12)]):
    for i in range(count):
        a=2*pi*i/count+layer*1.03
        blade(a,r+4*cos(i*3),h+9*sin(i*4+layer),w)
finish('Succulent',pot_origin)

# Weld the repeated profile vertices so the client can recover smooth normals.
import bmesh
for name in ('WhiteCeramic','Succulent'):
    mesh=scene.objects[name].data
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.0001)
    bm.to_mesh(mesh)
    bm.free()

for x,y,w in [(-392,-140,164),(383,8,112)]:
    box(x,y,6,w,80,12,'373442',6)
    box(x,y-32,14,w-7,11,15,'514539',3)
    box(x,y+23,29,w-18,12,40,'252338',3)
    box(x,y-40,6,23,1,2,'75deff')
finish('Cradles',(0,0,0))
# Plaster wall with a real opening, deep reveals, inner sash and projecting sill.
plaster='c6a98b'
box(0,467,-50,6000,62,340,plaster)
# Keep the header beyond even the tallest portrait camera frustum.
head=3600
height=head-120
middle=120+height/2
box(0,467,head+200,6000,62,400,plaster)
for side in (-1,1):
    box(side*1810,467,middle,2380,62,height,plaster)
    box(side*617,432,middle,22,18,height+32,'f4ddbb')
    box(side*601,471,middle,18,52,height,'684d3f')
    box(side*591,492,middle,6,12,height,'2c2b38')
    box(side*409,488,middle,11,16,height,'443932')
for z in (129,head-9):box(0,471,z,1210,52,18,'674c3e')
box(0,432,head,1256,18,22,'f4ddbb')
box(0,430,112,1290,110,19,'f4dfc4',4)
box(0,431,96,1244,13,14,'997a61')
finish('Window',(0,0,0))
for ob in scene.objects:
    ob.scale=(.001,)*3
    ob.location*=.001
bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(out/'night.glb'),use_active_scene=True,export_normals=False,export_texcoords=False,export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_materials='NONE')


import sys
if "--model-only" in sys.argv:
    sys.exit(0)

# Pre-filter the view through the glass once, in Blender.
rng=np.random.default_rng(14)
def save(rgb,name,quality):
    h,w,_=rgb.shape
    im=bpy.data.images.new(name,width=w,height=h)
    rgba=np.ones((h,w,4),dtype=np.float32)
    rgba[:,:,:3]=np.clip(rgb[::-1]/255,0,1)
    im.pixels.foreach_set(rgba.ravel())
    im.file_format='JPEG'
    im.filepath_raw=str((root/'assets/workstation' if name=='grain.jpg' else out)/name)
    im.save(quality=quality)

H,W=720,1800
Y,X=np.ogrid[:H,:W]
sky=np.broadcast_to(np.array([7,10,37])+np.array([66,94,150])*(Y[:,:,None]/H)**1.7,(H,W,3)).copy()
def circle(x,y,r,c):
    sky[(X-x)**2+(Y-y)**2<r*r]=c
# Moon
old=sky.copy()
circle(1170,383,23,[345,340,257])
cut=(X-1179)**2+(Y-375)**2<22**2
sky[cut]=old[cut]
for layer in range(3):
    x=0
    while x<W:
        w=random.randrange(65,195)
        y=random.randrange(425,614)+layer*22
        c=np.array([15,17,38])+(2-layer)*np.array([13,18,23])+uniform(-6,5)
        sky[y:,x:x+w]=c
        sky[y:,x:x+w//4]=c*.7
        sky[y-4:y,x:x+w]=c*.56
        if uniform(0,1)<.65:
            sky[y-25:y,x+13:x+44]=c*.55
            sky[y-28:y,x+17:x+40]=c*.52
            sky[y-50:y,x+53:x+55]=c*.66
        for j in range(y+10,H,29):
            sky[j+18:j+23,x:x+w]=c*.56
            for i in range(x+6,x+w-12,23):
                light=choice([[347,173,62],[374,260,140],[120,165,224]]) if uniform(0,1)<.25 else c*.48
                sky[j:j+14,i:i+13]=light
                sky[j:j+14,i+6:i+7]=c
        x+=w+random.randrange(3,35)
for x,y in [(393,413),(1355,466),(1510,387),(310,510)]:
    for t in range(300):
        i=int(x+36*(t/300)**2)
        sky[y+t:y+t+2,i-5:i+6]=[9,14,28]
    for i in range(13):
        a=i*2.4
        for t in range(100):
            u=int(x+cos(a)*t);v=int(y+sin(a)*t*.53+t*t*.006)
            b=int(12*sin(t*pi/100)*uniform(.55,1.3))
            sky[v-3:v+b,u-3:u+3]=[8,15,26]
for i in range(92):
    circle(random.randrange(W),random.randrange(525,680),random.randrange(3,9),choice([[535,292,96],[265,376,545]]))
for axis in [0,1]*3:
    pad=[(0,0)]*3
    pad[axis]=(4,3)
    summed=np.pad(sky,pad,mode='edge').cumsum(axis)
    sky=(summed[7:]-summed[:-7] if axis==0 else summed[:,7:]-summed[:,:-7])/7
save(sky,'suburb.jpg',87)

Y,X=np.ogrid[:144,:256]
art=np.broadcast_to(np.array([19,18,73])+np.array([224,96,56])*np.minimum(1,Y[:,:,None]/83)**1.6,(144,256,3)).copy()
for i in range(96):
    art[random.randrange(56),random.randrange(256)]=[255,220,167]
for i in range(18):
    x=random.randrange(256); y=random.randrange(27,80)
    for j in range(7):
        a=x+random.randrange(-12,12)
        art[y-j:y+1,max(0,a):a+random.randrange(5,30)]=[213,78+j*6,132]
for k,c in enumerate([[131,64,146],[68,46,123],[32,32,86],[14,21,55]]):
    for i in range(256):
        h=int(69+k*14+31*sin(i*.024-1.3)+6*cos(.11*i+k)+uniform(-2,2))
        art[h:,i]=c
        if h<144 and k==3 and uniform(0,1)<.5:
            for t in range(random.randrange(5,22)):art[h-t,i-t//6:i+t//6+1]=c
save(art,'dusk.jpg',92)
grain=rng.normal(0,1,(256,1024))
for n in (8,32,128):
    grain+=rng.normal(0,1,(256,1024//n)).repeat(n,axis=1)
for i in range(1024):
    grain[:,i]=np.roll(grain[:,i],int(3*sin(i/165)))
save(np.array([132,74,46])+grain[::2,::2,None]*5,'grain.jpg',76)




# Swap the old baked top-down lightmap for neutral wood. Preserve all original meshes.
import struct,json
path=out/'workstation.glb'
data=path.read_bytes()
size=struct.unpack_from('<I',data,12)[0]
doc=json.loads(data[20:20+size])
binary=data[28+size:]
image=next(i for i in doc['images'] if i['name'].startswith('walnut'))
view=doc['bufferViews'][image['bufferView']]
start=view['byteOffset']
end=start+((view['byteLength']+3)//4)*4
grain=(root/'assets/workstation/grain.jpg').read_bytes()
view['byteLength']=len(grain)
image['name']='walnut_grain'
grain+=bytes(-len(grain)%4)
for v in doc['bufferViews']:
    if v.get('byteOffset',0)>=end:v['byteOffset']+=len(grain)-(end-start)
binary=binary[:start]+grain+binary[end:]
doc['buffers'][0]['byteLength']=len(binary)
mat=next(m for m in doc['materials'] if m['name'].startswith('Walnut'))
mat.clear()
mat.update(name='Walnut',pbrMetallicRoughness=dict(baseColorTexture=dict(index=0),metallicFactor=0,roughnessFactor=.48))
header=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
header+=b' '*(-len(header)%4)
path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(header)+len(binary),len(header),b'JSON')+header+struct.pack('<I4s',len(binary),b'BIN\0')+binary)

