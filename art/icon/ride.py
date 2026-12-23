"""Nutmeg riding the sled as a loop: the moving frames of the opening screen (www/intro.js).

  python3 art/icon/ride.py 12 1024 20 art/icon/ride        # writes ride/0.png ... ride/11.png
  python3 art/icon/ride.py 12 512 8 /tmp/ride 0 6          # only frames 0 and 6, quick look
"""
import math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES, size, spp, DEST = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
ONLY = [int(a) for a in sys.argv[5:]] or range(FRAMES)
os.makedirs(DEST, exist_ok=True)

# Same character as the app icon, without its still leaves (intro.js draws flying ones), and without its one render.
src = open(os.path.join(HERE, 'designs.py')).read()
for a, b in (('for i in range(34):', 'for i in range(0):'),
             ("run('background');", "sec['light']=sec['light'].replace('bpy.ops.render.render(write_still=True)','')\nrun('background')\n")):
    assert a in src, a
    src = src.replace(a, b)
sys.argv = ['designs.py', '2fg', size, spp, os.path.join(DEST, 'x.png')]
__file__ = os.path.join(HERE, 'designs.py')
exec(src)

tail = bpy.data.objects['tail']; tail0 = [v.co.copy() for v in tail.data.vertices]
head = bpy.data.objects['head']; head0 = [v.co.copy() for v in head.data.vertices]
ends = [o for o in bpy.data.objects if o.type == 'CURVE' and o.data.materials[0] == SC]
ends0 = [[p.co.copy() for p in o.data.splines[0].points] for o in ends]
hr0 = hr.rotation_euler.copy(); hrz = hr.location.z; rig0 = rig.rotation_euler.copy()
BASE = V((.7, 1.45, -1.55))

for f in ONLY:
    a = f / FRAMES * 2 * math.pi
    for v, c in zip(tail.data.vertices, tail0):  # bends more towards the tip, which lags behind
        k = max(0, (c.z - BASE.z) / 2.5)
        w = .30 * k * math.sin(a - 1.1 * k); d = .16 * k * math.cos(a - 1.1 * k)
        v.co = BASE + Matrix.Rotation(w, 3, 'Y') @ Matrix.Rotation(d, 3, 'X') @ (c - BASE)
    for v, c in zip(head.data.vertices, head0):  # ears flap back in the wind
        k = max(0, c.z - .85) if abs(c.x) > .3 else 0
        v.co = (c.x + .22 * k * math.sin(a * 2 + (1 if c.x > 0 else 0)), c.y + k * (.30 + .28 * math.sin(a * 2)), c.z - .1 * k)
    for o, ps in zip(ends, ends0):
        for i, (p, c) in enumerate(zip(o.data.splines[0].points, ps)):
            p.co = (c.x + .10 * i * math.sin(a * 2 - i), c.y, c.z + .09 * i * math.cos(a * 2 - i), 1)
    tail.data.update(); head.data.update()
    hr.rotation_euler = (hr0.x + .05 * math.sin(a), hr0.y + .05 * math.cos(a), hr0.z + .04 * math.sin(a))
    hr.location.z = hrz + .035 * math.sin(a * 2)
    rig.rotation_euler = (rig0.x + .025 * math.sin(a), rig0.y + .02 * math.cos(a), rig0.z)
    S.render.filepath = os.path.join(DEST, f'{f}.png')
    bpy.ops.render.render(write_still=True)
