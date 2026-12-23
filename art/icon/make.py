"""Write every app icon and loading-screen size from the two rendered masters.

  pip install pillow && python3 art/icon/make.py

Masters come from Blender as a Python module (pip install bpy):
  python3 art/icon/backgrounds.py
  python3 art/icon/designs.py 2 1024 32 art/icon/icon.png          # finished square icon
  python3 art/icon/designs.py 2fg 1024 24 art/icon/character.png   # Nutmeg on the sled alone, for Android
  python3 art/icon/ride.py 12 1024 20 art/icon/ride               # Nutmeg riding, for the animated opening
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parent.parent
RES = ROOT / 'android/app/src/main/res'
IOS = ROOT / 'ios/App/App/Assets.xcassets'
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

# Opening screen. The phone shows a still picture first: "Powered by" and the Abdali Tech logo on black.
# www/intro.js paints the same pixels (studio.webp) in the same place and animates from there,
# so its SHOT and LOGO numbers have to match the ones here.
S = 2732
IMG = ROOT / 'www/img'
IMG.mkdir(exist_ok=True)
splash = Image.new('RGB', (S, S), 'black')
k = 900 / 335  # the lettering is 335 px wide in the logo file; 900 fits the narrowest phones
logo = Image.open(HERE / 'abdali-tech.png').convert('RGB').crop((60, 190, 453, 322))
logo = logo.resize((round(393 * k), round(132 * k)), L).point(lambda v: max(0, v - 8) * 255 // 247)  # drops JPEG noise in the black
splash.paste(logo, (S // 2 - round((256.5 - 60) * k), 1396 - round((256 - 190) * k)))
font = ImageFont.truetype(str(ROOT / 'www/fonts/fredoka-latin-500-normal.woff2'), 74)
ImageDraw.Draw(splash).text((S // 2, 1190), 'Powered by', font=font, fill=(214, 214, 220), anchor='mm')
splash.crop((S // 2 - 610, S // 2 - 280, S // 2 + 610, S // 2 + 280)).save(IMG / 'studio.webp', quality=95, method=6)

# Nutmeg's riding loop, 12 frames in rows of 4 (RIDE in www/intro.js)
# The big frames aren't in the repo (6 MB); without them the finished sheet stays as it is.
if (HERE / 'ride/11.png').exists():
    sheet = Image.new('RGBA', (4 * 672, 3 * 832))
    for i in range(12):
        f = Image.open(HERE / f'ride/{i}.png').convert('RGBA').crop((224, 150, 896, 982))
        sheet.paste(f, (i % 4 * 672, i // 4 * 832))
    sheet.save(IMG / 'ride.webp', quality=82, method=6)

for f in ('splash.png', 'splash-dark.png'):
    splash.save(ROOT / 'assets' / f)
for f in (IOS / 'Splash.imageset').glob('*.png'):
    splash.save(f)
for f in RES.glob('drawable*/splash.png'):
    w, h = Image.open(f).size
    m = max(w, h)
    big = splash.resize((m, m), L)
    big.crop(((m - w) // 2, (m - h) // 2, (m - w) // 2 + w, (m - h) // 2 + h)).save(f)
