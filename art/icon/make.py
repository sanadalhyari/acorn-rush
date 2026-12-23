"""Write every app icon and loading-screen size from the two rendered masters.

  pip install pillow && python3 art/icon/make.py

Masters come from Blender as a Python module (pip install bpy):
  python3 art/icon/backgrounds.py
  python3 art/icon/designs.py 2 1024 32 art/icon/icon.png          # finished square icon
  python3 art/icon/designs.py 2fg 1024 24 art/icon/character.png   # Nutmeg on the sled alone, for Android and the loading screen
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
RES = ROOT / 'android/app/src/main/res'
IOS = ROOT / 'ios/App/App/Assets.xcassets'
BLUE = (127, 182, 224)  # same as backgroundColor in capacitor.config.json
L = Image.LANCZOS

icon = Image.open(HERE / 'icon.png').convert('RGB')  # Apple rejects icons with transparency
char = Image.open(HERE / 'character.png').convert('RGBA')
rays = Image.open(HERE / 'b2wide.png').convert('RGB')

icon.save(IOS / 'AppIcon.appiconset/AppIcon-512@2x.png')
icon.save(ROOT / 'assets/icon-only.png')
char.save(ROOT / 'assets/icon-foreground.png')
rays.save(ROOT / 'assets/icon-background.png')


def masked(size, radius):
    m = Image.new('L', (1024, 1024), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, 1023, 1023), radius, fill=255)
    out = icon.convert('RGBA')
    out.putalpha(m)
    return out.resize((size, size), L)


# Android: older phones use the flat icons, Android 8+ layers foreground over background (108dp each)
for name, k in dict(ldpi=.75, mdpi=1, hdpi=1.5, xhdpi=2, xxhdpi=3, xxxhdpi=4).items():
    d = RES / f'mipmap-{name}'
    masked(round(48 * k), 200).save(d / 'ic_launcher.png')
    masked(round(48 * k), 512).save(d / 'ic_launcher_round.png')
    n = round(108 * k)
    char.resize((n, n), L).save(d / 'ic_launcher_foreground.png')
    rays.resize((n, n), L).save(d / 'ic_launcher_background.png')

# Loading screen: Nutmeg above the name
S = 2732
splash = Image.new('RGB', (S, S), BLUE)
body = char.crop(char.getbbox())
h = 900
body = body.resize((round(body.width * h / body.height), h), L)
splash.paste(body, ((S - body.width) // 2, 740), body)
font = ImageFont.truetype(str(ROOT / 'www/fonts/fredoka-latin-700-normal.woff2'), 190)
ImageDraw.Draw(splash).text((S // 2, 1800), 'Acorn Rush', font=font, fill='white', anchor='mm')
for f in ('splash.png', 'splash-dark.png'):
    splash.save(ROOT / 'assets' / f)
for f in (IOS / 'Splash.imageset').glob('*.png'):
    splash.save(f)
for f in RES.glob('drawable*/splash.png'):
    w, h = Image.open(f).size
    m = max(w, h)
    big = splash.resize((m, m), L)
    big.crop(((m - w) // 2, (m - h) // 2, (m - w) // 2 + w, (m - h) // 2 + h)).save(f)
