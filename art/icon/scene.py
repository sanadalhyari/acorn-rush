import bpy,math,sys,random
from mathutils import Vector as V, noise, Matrix
variant,size,spp,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
FUR=len(sys.argv)<6
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene;C=S.collection
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in(0,2,4)];return tuple(x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c)
def mat(n,col=None,rough=.5,sheen=0,sss=0,coat=0,emit=None,attr=None,strength=1):
    m=bpy.data.materials.new(n);m.use_nodes=True;nt=m.node_tree;b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED')
    if col:b.inputs['Base Color'].default_value=(*lin(col),1)
    if attr:
        a=nt.nodes.new('ShaderNodeAttribute');a.attribute_name=attr;nt.links.new(a.outputs['Color'],b.inputs['Base Color'])
    b.inputs['Roughness'].default_value=rough;b.inputs['Sheen Weight'].default_value=sheen;b.inputs['Coat Weight'].default_value=coat
    b.inputs['Subsurface Weight'].default_value=sss;b.inputs['Subsurface Radius'].default_value=(.2,.08,.04)
    if emit:b.inputs['Emission Color'].default_value=(*lin(emit),1);b.inputs['Emission Strength'].default_value=strength
    return m
def sph(loc,sc,m=None,rot=(0,0,0),seg=48,parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,location=loc,rotation=rot);o=bpy.context.object
    o.scale=sc if hasattr(sc,'__len__') else(sc,)*3
    bpy.ops.object.shade_smooth()
    if m:o.data.materials.append(m)
    if parent:o.parent=parent
    return o
def fuse(objs,vox,smooth=6,name='o'):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    if len(objs)>1:bpy.ops.object.join()
    o=bpy.context.object;o.name=name
    r=o.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=vox;r.use_smooth_shade=True
    s=o.modifiers.new('s','SMOOTH');s.iterations=smooth;s.factor=.5
    for x in('r','s'):bpy.ops.object.modifier_apply(modifier=x)
    return o
def ss(a,b,x):
    t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)
def mix(a,b,t):return tuple(a[i]+(b[i]-a[i])*t for i in range(3))
OR,DOR,LOR,CR,PK=map(lin,('fa7d12','d9540a','ffab35','fff3da','ff8f7a'))
def paint(o,f):
    at=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT');cc=[None]*len(o.data.vertices);vg=o.vertex_groups.new(name='den')
    ln=o.vertex_groups.new(name='len')
    for v in o.data.vertices:
        c,d,l=f(v.co,v.normal);at.data[v.index].color=(*c,1);cc[v.index]=c
        vg.add([v.index],d,'REPLACE');ln.add([v.index],l,'REPLACE')
    o.data.color_attributes.active_color=at
    for nm,ix in(('u1',(0,1)),('u2',(2,2))):
        u=o.data.uv_layers.new(name=nm)
        for lp in o.data.loops:c=cc[lp.vertex_index];u.data[lp.index].uv=(c[ix[0]],c[ix[1]])
furM=mat('fur',rough=.5,sheen=.25)
nt=furM.node_tree;_b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED');cb=nt.nodes.new('ShaderNodeCombineXYZ')
for nm,k in(('u1',2),('u2',1)):
    u=nt.nodes.new('ShaderNodeUVMap');u.uv_map=nm;sp=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(u.outputs[0],sp.inputs[0])
    for i in range(k):nt.links.new(sp.outputs[i],cb.inputs[i if k==2 else 2])
nt.links.new(cb.outputs[0],_b.inputs['Base Color'])
def fur(o,count,length,seed=1,comb=(0,0,0),clump=.25):
    if not FUR:return
    bpy.context.view_layer.objects.active=o
    pm=o.modifiers.new('fur','PARTICLE_SYSTEM');ps=o.particle_systems[-1];p=ps.settings;ps.seed=seed
    p.type='HAIR';p.count=count;p.use_advanced_hair=True;p.hair_length=4
    p.hair_step=4;p.render_step=3
    p.normal_factor=length*.55;p.object_align_factor=tuple(length*c for c in comb);p.factor_random=length*.12
    p.child_type='INTERPOLATED';p.rendered_child_count=14;p.clump_factor=clump;p.roughness_1=length*.12;p.roughness_1_size=.4;p.roughness_endpoint=length*.08
    p.root_radius=.9;p.tip_radius=.15;p.radius_scale=.007
    ps.vertex_group_density='den';ps.vertex_group_length='len'
# ---------- rig ----------
rig=bpy.data.objects.new('rig',None);C.objects.link(rig)
# ---------- head ----------
parts=[sph((0,0,0),(1.12,.95,.95)),sph((.5,-.33,-.33),(.56,.52,.48)),sph((-.5,-.33,-.33),(.56,.52,.48)),sph((0,-.72,-.27),(.42,.32,.3)),sph((0,-.1,.55),(.62,.55,.5))]
for s in(-1,1):
    parts.extend([sph((s*.64,.1,.98),(.27,.17,.52),rot=(0,s*.22,0)),sph((s*.74,.1,1.36),(.13,.1,.26),rot=(0,s*.2,0))])
head=fuse(parts,.03,10,'head')
# mouth cut: open D-shaped smile
bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,location=(0,0,0));mc=bpy.context.object
for v in mc.data.vertices:
    if v.co.z>0:v.co.z*=.12
    v.co.z+=.28*v.co.x*v.co.x
mc.scale=(.36,.3,.33);mc.location=(0,-.93,-.47);bpy.ops.object.transform_apply(location=True,rotation=False,scale=True)
b=head.modifiers.new('b','BOOLEAN');b.operation='DIFFERENCE';b.object=mc;b.solver='EXACT'
bpy.context.view_layer.objects.active=head;bpy.ops.object.modifier_apply(modifier='b')
r=head.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=.02;r.use_smooth_shade=True;bpy.ops.object.modifier_apply(modifier='r')
q=head.modifiers.new('s','SMOOTH');q.iterations=2;bpy.ops.object.modifier_apply(modifier='s')
bpy.data.objects.remove(mc)
def inmouth(c):
    x,y,z=c.x/.38,(c.y+.93)/.33,(c.z+.47)/.36;z-=.28*x*x
    if z>0:z/=.2
    return x*x+y*y+z*z
EY=[(s*.43,-.775,.13) for s in(-1,1)]
def headpaint(c,n):
    x,y,z=c;ax=abs(x);nz=noise.noise(c*5)*.05
    col=mix(OR,LOR,ss(.2,1,z)*.45);col=mix(col,DOR,ss(.1,.9,y)*.5)
    d=1;l=.75
    # cream muzzle + cheeks + brow spots
    m=((ax-.3)/.5)**2+((z+.42)/.4)**2+nz*2
    k=1-ss(.75,1.15,m)
    m2=(x/.3)**2+((z+.2)/.42)**2;k=max(k,1-ss(.75,1.15,m2+nz*2))
    m3=((ax-.43)/.37)**2+((z-.15)/.43)**2;k=max(k,(1-ss(.8,1.15,m3+nz*2)))
    k*=1-ss(-.35,-.1,y);col=mix(col,CR,k)
    bl=((ax-.8)/.2)**2+((z+.23)/.13)**2;col=mix(col,PK,(1-ss(.2,1.2,bl))*.75*(1-ss(-.2,0,y)))
    if z>.8 and ax>.35: # ears
        e=((ax-.67)/.17)**2+((z-1.02)/.36)**2
        if n.y<-.3:
            kk=1-ss(.5,1,e);col=mix(col,lin('ffb09a'),kk);l=mix((l,)*3,(.35,)*3,kk)[0]
        t=ss(1.28,1.5,z);col=mix(col,lin('a83a08'),t);l=l+t*1.0
    if y<-.4:
        l*=.45+.55*ss(-.95,-.4,y)
        im=inmouth(c)
        if im<1.0:return lin('7a1420'),0,0
        if im<1.35:d=.0
        for e in EY:
            if ((x-e[0])/.31)**2+((z-e[2])/.38)**2<1:d=0
    return col,d,l
paint(head,headpaint);head.data.materials.clear();head.data.materials.append(furM);fur(head,9000,.085,comb=(0,.45,-.2))
# eyes
def eyeMat():
    m=mat('eye',rough=.04,coat=1);nt=m.node_tree;b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED')
    tc=nt.nodes.new('ShaderNodeTexCoord');sx=nt.nodes.new('ShaderNodeSeparateXYZ');nt.links.new(tc.outputs['Object'],sx.inputs[0])
    cb=nt.nodes.new('ShaderNodeCombineXYZ');nt.links.new(sx.outputs[0],cb.inputs[0]);nt.links.new(sx.outputs[2],cb.inputs[1])
    ln=nt.nodes.new('ShaderNodeVectorMath');ln.operation='LENGTH';nt.links.new(cb.outputs[0],ln.inputs[0])
    r=nt.nodes.new('ShaderNodeValToRGB');nt.links.new(ln.outputs['Value'],r.inputs[0]);e=r.color_ramp.elements
    e[0].position=.66;e[0].color=(.004,.002,.002,1);e[1].position=.71;e[1].color=(*lin('7a3208'),1)
    for p,c in((.84,'c8640f'),(.90,'2a0f05'),(1,'180803')):
        q=e.new(p);q.color=(*lin(c),1)
    nt.links.new(r.outputs[0],b.inputs['Base Color']);return m
EM=eyeMat();HL=mat('hl','ffffff',emit='ffffff',strength=1.6)
hp=[head]
for s,e in zip((-1,1),EY):
    o=sph(e,(.29,.2,.36),EM,rot=(-.05,0,s*.30));hp.append(o)
    hp.append(sph((e[0]+.085,e[1]-.185,e[2]+.125),(.09,.03,.105),HL,rot=(-.3,0,s*.2)))
    hp.append(sph((e[0]-.09,e[1]-.185,e[2]-.12),(.036,.02,.04),HL))
# nose, teeth, tongue
hp.append(sph((0,-1.045,-.2),(.125,.085,.085),mat('nose','e8436a',rough=.2,coat=.8,sss=.2)))
hp.append(sph((0,-.76,-.655),(.19,.14,.08),mat('tongue','ff6f7d',rough=.3,sss=.2)))
TW=mat('tooth','fffdf5',rough=.15,coat=.5)
for s in(-1,1):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(s*.062,-1.0,-.52));o=bpy.context.object;o.scale=(.11,.06,.13)
    bpy.ops.object.transform_apply(location=False,scale=True);bv=o.modifiers.new('b','BEVEL');bv.width=.028;bv.segments=5;bpy.ops.object.shade_smooth();o.data.materials.append(TW);hp.append(o)
hr=bpy.data.objects.new('hr',None);C.objects.link(hr);hr.parent=rig
for o in hp:o.parent=hr
hr.rotation_euler=(-.10,.10,.24)
# ---------- body ----------
body=fuse([sph((0,.25,-1.35),(.72,.62,.8)),sph((0,.1,-.8),(.5,.45,.4))],.04,8,'body')
def bp(c,n):
    k=1-ss(.8,1.1,(c.x/.5)**2+((c.z+1.4)/.75)**2+noise.noise(c*4)*.1)
    return mix(OR,CR,k*(1 if c.y<.1 else 0)),1,.9
paint(body,bp);body.data.materials.clear();body.data.materials.append(furM);fur(body,4000,.14,2,(0,0,-.5));body.parent=rig
# ---------- tail: big S-curl plume ----------
pts=[V(p) for p in((.35,.85,-1.8),(1.0,1.0,-1.45),(1.36,1.05,-.75),(1.32,1.05,0),(1.2,.95,.6),(1.42,.8,1.0),(1.72,.7,.72))]
def cr(t):
    n=len(pts)-1;i=min(int(t*n),n-1);u=t*n-i;p=[pts[max(0,min(n,j))] for j in(i-1,i,i+1,i+2)]
    return .5*((2*p[1])+(p[2]-p[0])*u+(2*p[0]-5*p[1]+4*p[2]-p[3])*u*u+(3*p[1]-p[0]-3*p[2]+p[3])*u**3)
N=26;tp=[]
for i in range(N):
    t=i/(N-1);r=.14+.42*math.sin(math.pi*min(1,t*.8+.1))**.9*(1 if t<.8 else 1-.45*(t-.8)/.2)
    tp.append(sph(cr(t),(r,r*.8,r),seg=24))
tail=fuse(tp,.05,8,'tail')
cl=[cr(i/60) for i in range(61)]
def tpnt(c,n):
    j=min(range(61),key=lambda i:(cl[i]-c).length_squared);t=j/60
    k=ss(.55,1,t);side=(c-cl[j]).x
    col=mix(DOR,OR,ss(-.5,.3,side+noise.noise(c*3)*.25));col=mix(col,LOR,ss(.2,.6,side)*.7);col=mix(col,lin('ffd9a0'),ss(.74,.95,t+noise.noise(c*4)*.08))
    return col,1,1
paint(tail,tpnt);tail.data.materials.clear();tail.data.materials.append(furM);fur(tail,6000,.17,3,(.1,-.1,.35),.45);tail.parent=rig
# ---------- scarf ----------
SC=mat('scarf','009a70',rough=.7,sheen=.6)
bpy.ops.mesh.primitive_torus_add(location=(0,-.12,-.9),major_radius=.66,minor_radius=.2,major_segments=64,minor_segments=24,rotation=(.12,0,0));o=bpy.context.object;bpy.ops.object.shade_smooth();o.data.materials.append(SC);o.parent=rig
# ---------- giant acorn ----------
ac=bpy.data.objects.new('ac',None);C.objects.link(ac)
def lathe(prof,m,seg=96,wob=None):
    vs=[];fs=[]
    for i,(r,z) in enumerate(prof):
        for j in range(seg):
            a=j/seg*2*math.pi;rr=r;vs.append((rr*math.cos(a),rr*math.sin(a),z))
    for i in range(len(prof)-1):
        for j in range(seg):
            a=i*seg+j;b=i*seg+(j+1)%seg;fs.append((a,b,b+seg,a+seg))
    me=bpy.data.meshes.new('l');me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new('l',me);C.objects.link(o)
    for p in me.polygons:p.use_smooth=True
    me.materials.append(m);o.parent=ac;return o
prof=[]
for i in range(41):
    t=i/40;a=t*math.pi*.5;prof.append((.5*math.sin(a)**.8+.0001,-.62*math.cos(a)**1.15))
prof=[(.0001,-.72),(.03,-.68)]+[p for p in prof if p[0]>.05]+[(.49,.08)]
NM=mat('nut','f0a019',rough=.18,coat=1,sss=.05)
nt=NM.node_tree;pb=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED');tc=nt.nodes.new('ShaderNodeTexCoord');sx=nt.nodes.new('ShaderNodeSeparateXYZ');rp=nt.nodes.new('ShaderNodeValToRGB')
nt.links.new(tc.outputs['Object'],sx.inputs[0]);mr=nt.nodes.new('ShaderNodeMapRange');mr.inputs[1].default_value=-.7;mr.inputs[2].default_value=.05;nt.links.new(sx.outputs[2],mr.inputs[0]);nt.links.new(mr.outputs[0],rp.inputs[0])
rp.color_ramp.elements[0].color=(*lin('ffcf3f'),1);rp.color_ramp.elements[1].color=(*lin('e07a10'),1);nt.links.new(rp.outputs[0],pb.inputs['Base Color'])
lathe(prof,NM)
CM=mat('cap','7a3d16',rough=.55,coat=.2)
lathe([(.0001,.42),(.2,.405),(.38,.33),(.5,.2),(.555,.08),(.56,.0),(.52,-.04),(.44,-.03)],CM)
# scales on the cap
for k,(r,z,n) in enumerate([(.555,.04,20),(.525,.14,19),(.45,.24,16),(.34,.335,12),(.2,.395,8)]):
    for j in range(n):
        a=(j+(k%2)*.5)/n*2*math.pi;o=sph((r*math.cos(a),r*math.sin(a),z),(.035,.09,.07),CM,rot=(0,-.5-k*.2,a),seg=16,parent=ac)
sph((.02,0,.5),(.06,.06,.14),CM,rot=(0,.25,0),parent=ac)
ac.parent=rig
# paws
def paw(loc,rot):
    ps=[sph((0,0,0),(.2,.17,.18))]+[sph((x,-.07,-.13+abs(x)*.35),(.066,.075,.1)) for x in(-.13,0,.13)]
    p=fuse(ps,.02,3,'paw');paint(p,lambda c,n:(mix(OR,DOR,.15),1,.35));p.data.materials.clear();p.data.materials.append(furM);fur(p,900,.08,5)
    p.location=loc;p.rotation_euler=rot;p.parent=rig;return p
def arm(a,b):
    ps=[sph(V(a).lerp(V(b),i/7),.19,seg=20) for i in range(8)];p=fuse(ps,.035,4,'arm');paint(p,lambda c,n:(OR,1,.6));p.data.materials.clear();p.data.materials.append(furM);fur(p,900,.11,6,(0,0,-.3));p.parent=rig
ac.location=(-.02,-1.1,-1.33);ac.scale=(1.0,)*3;ac.rotation_euler=(-.12,.42,0)
for s in(-1,1):
    paw((s*.54-.06+(.03 if s>0 else -.02),-1.4,-1.52+s*.05),(.1,s*-1.0,s*.7));arm((s*.68,.0,-1.1),(s*.62,-1.2,-1.56))
rig.location=(-.2,0,.27)
# ---------- background: sunburst, unlit ----------
bpy.ops.mesh.primitive_plane_add(size=40,location=(0,9,0),rotation=(math.pi/2,0,0));bg=bpy.context.object
m=bpy.data.materials.new('bg');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear()
im=bpy.data.images.load(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'background.png'));ti=nt.nodes.new('ShaderNodeTexImage');ti.image=im;tc=nt.nodes.new('ShaderNodeTexCoord');nt.links.new(tc.outputs['Window'],ti.inputs[0])
em=nt.nodes.new('ShaderNodeEmission');nt.links.new(ti.outputs[0],em.inputs[0]);om=nt.nodes.new('ShaderNodeOutputMaterial');nt.links.new(em.outputs[0],om.inputs[0]);bg.data.materials.append(m)
bg.visible_diffuse=bg.visible_glossy=False;bg.visible_shadow=False
# ---------- light ----------
def area(loc,to,sz,e,col):
    l=bpy.data.lights.new('a','AREA');l.size=sz;l.energy=e;l.color=lin(col);o=bpy.data.objects.new('a',l);C.objects.link(o);o.location=loc;o.rotation_euler=(V(to)-V(loc)).to_track_quat('-Z','Y').to_euler()
area((-3.2,-4.5,4),(0,0,0),2.6,470,'ffeccc')
area((4,-4,.5),(0,0,-.3),4,130,'ffd9b8')
area((3.2,3.8,3.6),(.3,0,.2),2.2,750,'fff0c8')
area((-4,3,1.5),(0,0,0),2,260,'d8f0ff')
area((0,-3.5,-4),(0,0,-.8),3,190,'ffe0b8')
w=bpy.data.worlds.new('w');S.world=w;w.use_nodes=True
bk=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND');bk.inputs[0].default_value=(*lin('cfe6ff'),1);bk.inputs[1].default_value=.45
cd=bpy.data.cameras.new('c');cam=bpy.data.objects.new('c',cd);C.objects.link(cam);S.camera=cam;cd.lens=77*(72/108 if variant=='fg' else 1);cam.location=(0,-8.6,-.15)
cam.rotation_euler=(V((0,0,.04))-cam.location).to_track_quat('-Z','Y').to_euler()
S.render.engine='CYCLES';y=S.cycles;y.samples=spp;y.use_denoising=True;y.max_bounces=5;y.adaptive_threshold=.02
S.render.resolution_x=S.render.resolution_y=size;S.view_settings.view_transform='Standard';S.render.filepath=out
S.render.film_transparent=(variant=='fg')
if variant=='fg':bg.hide_render=True
S.render.image_settings.color_mode='RGBA' if variant=='fg' else 'RGB'
bpy.ops.render.render(write_still=True)
