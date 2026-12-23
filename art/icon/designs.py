"""App icon designs, built from the character parts in scene.py.

  python3 art/icon/designs.py 2 1024 32 out.png     # 2 = sled ride (the app icon), 3 = close-up, 4 = golden acorn (kept for a future update)
  python3 art/icon/designs.py 2fg 1024 24 out.png   # same, without a background, framed for Android's 108dp canvas
"""
import os,sys
HERE=os.path.dirname(os.path.abspath(__file__))
A,size,spp,out=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]
FG=A.endswith('fg');W=A[0]
src=open(os.path.join(HERE,'scene.py')).read().replace('noise.noise(','(lambda *_:0)(')
sec=dict((m.split('\n',1)[0].split(' ----')[0].split(':')[0].strip(),m) for m in src.split('# ---------- ')[1:])
__file__=os.path.join(HERE,'scene.py')
sys.argv=['x','fg' if FG else W,str(size),str(spp),out,'nofur']
exec(src.split('# ---------- ')[0])
def run(k,*subs):
    t='# '+sec[k]
    for a,b in subs:
        assert a in t,a
        t=t.replace(a,b)
    exec(t,globals())
nt=furM.node_tree;b=next(x for x in nt.nodes if x.type=='BSDF_PRINCIPLED');b.inputs['Roughness'].default_value=.32;b.inputs['Coat Weight'].default_value=.35;b.inputs['Sheen Weight'].default_value=0;b.inputs['Subsurface Weight'].default_value=.08;b.inputs['Subsurface Radius'].default_value=(.2,.08,.04)
OR,DOR,LOR=map(lin,('f56a08','dc4e04','ff8a1a'))
run('rig')
def box(loc,sc,m,rot=(0,0,0),bev=.04,parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(0,0,0));o=bpy.context.object;o.scale=sc;bpy.ops.object.transform_apply(location=False,scale=True);o.location=loc;o.rotation_euler=rot
    v=o.modifiers.new('b','BEVEL');v.width=bev;v.segments=4;bpy.ops.object.shade_smooth();o.data.materials.append(m);o.parent=parent;return o
def tube(pts,r,m,parent=None):
    c=bpy.data.curves.new('c','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=8;c.use_fill_caps=True;s=c.splines.new('NURBS');s.points.add(len(pts)-1);s.use_endpoint_u=True;s.order_u=4
    for p,q in zip(s.points,pts):p.co=(*q,1)
    o=bpy.data.objects.new('t',c);C.objects.link(o);c.materials.append(m);o.parent=parent;return o
if W in('2','3'):
    run('head',("fuse(parts,.03,10,'head')","fuse(parts,.025,12,'head')"),("voxel_size=.02;","voxel_size=%s;"%(".0145" if W=="3" else ".02")+""),("iterations=2","iterations=5"),("if im<1.0:return lin('7a1420'),0,0","if im<1.16:return mix(lin('7a1420'),col,ss(.94,1.16,im)),0,0"))
if W=='3':
    hr.rotation_euler=(.02,-.13,-.1)
    # racing goggles pushed up on the forehead
    GF=mat('gf','1f9e8a',rough=.3,coat=.6);GL=mat('gl','18203a',rough=.03,coat=1);ST=mat('st','30343f',rough=.6)
    for s in(-1,1):
        bpy.ops.mesh.primitive_torus_add(major_radius=.3,minor_radius=.075,major_segments=64,minor_segments=20,location=(s*.35,-.70,.74),rotation=(1.0,0,s*.3));o=bpy.context.object;bpy.ops.object.shade_smooth();o.data.materials.append(GF);o.parent=hr
        sph((s*.35,-.70,.74),(.29,.29,.09),GL,rot=(1.0,0,s*.3),parent=hr)
    tube([(-.12,-.83,.75),(0,-.86,.76),(.12,-.83,.75)],.06,GF,hr)
    for s in(-1,1):tube([(s*.6,-.64,.72),(s*.95,-.35,.6),(s*1.16,.1,.45),(s*1.0,.7,.4)],.085,ST,hr)
    rig.location=(.02,0,-.2)
if W=='2':
    hr.rotation_euler=(-.12,.06,.12);hr.scale=(1.2,)*3;hr.location=(0,-.05,.16);run('body');run('tail',("(1.0,1.0,-1.45),(1.36,1.05,-.75),(1.32,1.05,0),(1.2,.95,.6),(1.42,.8,1.0),(1.72,.7,.72)","(.7,1.45,-1.55),(.95,1.75,-.9),(.95,1.7,-.1),(.85,1.6,.5),(1.0,1.75,.95),(1.15,2.05,.8)"))
    run('scarf')
    for i,z in enumerate((0,.16)):tube([(.35,.5,-.85),(.5,1.0,-.7+z),(.25,1.5,-.85+z),(.5,2.1,-.6+z*2),(.4,2.5,-.75+z*2)],.1,SC,rig)
    def limb(a,b2,r=.19):
        ps=[sph(V(a).lerp(V(b2),i/7),r,seg=20) for i in range(8)]+[sph(b2,r*1.25)];p=fuse(ps,.03,4,'arm');paint(p,lambda c,n:(OR,1,1));p.data.materials.clear();p.data.materials.append(furM);p.parent=rig
    for s in(-1,1):
        limb((s*.55,.05,-1.05),(s*1.55,-.55,-.42));limb((s*.4,-.2,-1.95),(s*.5,-1.0,-1.95),.24)
    DK=mat('dk','d8402a',rough=.35,coat=.5);RN=mat('rn','ffd23a',rough=.3,coat=.6)
    for x in(-.62,0,.62):
        box((x,.2,-2.28),(.58,3.0,.16),DK,parent=rig)
        for i in range(1,5):box((x,-1.3-i*.21,-2.28+i*i*.065),(.58,.3,.15),DK,rot=(-i*.27,0,0),parent=rig)
    for y in(-.9,1.2):box((0,y,-2.17),(1.95,.2,.1),RN,parent=rig)
    for s in(-1,1):tube([(s*.75,1.8,-2.6),(s*.75,.5,-2.62),(s*.75,-1.2,-2.62),(s*.75,-2.1,-2.45),(s*.75,-2.45,-1.95),(s*.75,-2.2,-1.6)],.085,RN,rig)
    rig.rotation_euler=(.42,0,-.72);rig.scale=(.80,)*3;rig.location=(-.05,0,.205)
    random.seed(7)
    LF=[mat('lf%d'%i,c,rough=.5) for i,c in enumerate(('ff5a1f','ffc21f','e03a1a','ffe066'))]
    for i in range(34):
        u=random.random();x=.1+u*1.7+random.gauss(0,.12);z=-1.5+u*.75+random.random()*.55*(.4+u)
        o=sph((x,-.6-random.random()*1.2,z),(random.uniform(.05,.12),.02,random.uniform(.05,.09)),LF[i%4],rot=[random.random()*6 for _ in range(3)],seg=16)
if W=='4':
    sec['giant acorn']=sec['giant acorn'].split('# paws')[0].replace('-.62*math.cos','-.78*math.cos').replace('(.0001,-.72),(.03,-.68)','(.0001,-.9),(.03,-.84)').replace("'ffcf3f'","'ffc21a'").replace("'e07a10'","'f08a00'").replace("coat=1,sss=.05","coat=.5")
if W=='4':
    run('giant acorn');ac.location=(0,0,0);ac.scale=(1.95,)*3;ac.rotation_euler=(.05,.80,0);rig.location=(-.02,0,.02)
    pb.inputs['Metallic'].default_value=.15
    SM=mat('star','fff6c0',emit='fff2a0',strength=1.5)
    for x,z,r in((-1.5,1.25,.2),(1.45,-1.25,.24),(-1.55,-.35,.1),(.75,-1.65,.1)):
        for k in(0,1):sph((x,-1,z),(r*(1 if k else .2),.03,r*(.2 if k else 1)),SM,seg=24)
sec['background']=sec['background'].replace("'background.png'","'b%s.png'"%W)
run('background');
if W=='4':
    run('light',("cam.location=(0,-8.6,-.15)","cam.location=(0,-8.6,0)"),("cd.lens=77*(72/108 if variant=='fg' else 1)","cd.lens=78"),("2.6,470,'ffeccc'","2.6,520,'ffeccc'"))
elif W=='3':run('light',("cd.lens=77*(72/108 if variant=='fg' else 1)","cd.lens=138"),("2.6,470","2.6,330"),("3,190","3,120"))
else:run('light',("cd.lens=77*","cd.lens=80*"),("2.6,470","2.6,380"))
