"""Monta el tráiler: tomas rodadas en el motor + rótulos + mezcla. Uso: monta.py <carpeta de tomas> <mezcla.wav> <salida.mp4> [prueba.jpg]"""
import sys, os, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'); D, WAV, SAL = sys.argv[1:4]
W, H, FPS, T = 1920, 1080, 24, 100.0; AL = 804; Y0 = (H - AL) // 2
TINTA, BRASA, TENUE, OXIDO = (232, 223, 204), (238, 158, 77), (165, 158, 144), (196, 82, 66)
# (inicio, fin, toma, segundo de entrada)
MONTAJE = [(1.5, 5.0, 'escalera', .3), (5.0, 8.6, 'tom', .2), (8.6, 15.2, 'eleccion', 0), (15.2, 18.4, 'decepcion', .1),
  (20.2, 28.0, 'anillo', 0), (28.0, 31.0, 'sonrisa', .5),
  (31.4, 34.9, 'cocina', .2), (34.9, 37.4, 'juego_cocina', .8), (37.4, 40.0, 'abrazo', .5), (40.0, 45.0, 'salida', 0), (45.0, 48.6, 'calle', 1.0), (48.6, 51.9, 'manos', .1),
  (54.2, 58.2, 'linterna', 0), (58.2, 62.0, 'ronda', 0), (62.0, 66.0, 'juego_sotano', .3), (66.5, 67.8, 'embiste', .1), (68.3, 70.3, 'huida', .2), (70.3, 72.22, 'portazo', 0),
  (72.22, 73.82, 'clavar1', 0), (73.82, 75.4, 'clavar2', 0), (75.4, 77.8, 'golpes', 0), (77.8, 82.2, 'llave', 0), (83.0, 90.0, 'titulo', 0), (94.0, 99.75, 'epilogo', 0)]
FUNDIDOS = [(1.5, 1.0, 1), (18.0, .4, -1), (20.2, 1.0, 1), (31.4, .8, 1), (51.4, .5, -1), (54.2, .6, 1), (81.6, .6, -1), (89.3, .7, -1), (94.0, .8, 1)]  # inicio, duración, +1 abre / −1 cierra
# subtítulos: inicio, fin, quién, texto
SUBS = [(.7, 4.6, 'RAY', 'Papá, ¿crees que se pondrá bien?'), (12.9, 15.1, 'JOE', 'Claro, hijo. Tu padre va a encontrar la solución.'),
  (55.0, 56.8, 'RAY', 'Uno…'), (59.0, 60.8, 'RAY', '…siete…'), (63.0, 65.4, 'RAY', '…quince. ¿Papá?'), (68.2, 69.7, 'RAY', '…cuarenta…'),
  (78.3, 79.9, '*', 'Tú cerraste.'), (80.1, 81.9, '*', 'Tú giraste la llave.'),
  (94.3, 95.6, 'RAY', '…sesenta.'), (96.2, 98.6, 'RAY', 'Papá, ya he contado sesenta.')]
# rótulos: inicio, fin, texto, tamaño, fuente, color, altura (0–1)
ROT = [(18.55, 20.0, 'Mentiste.', 84, 'i', TINTA, .5), (21.0, 22.7, 'No te ven.', 60, 'i', TINTA, .80), (23.0, 24.7, 'No te oyen.', 60, 'i', TINTA, .80), (25.0, 27.8, 'Sienten lo que callas.', 60, 'i', BRASA, .80),
  (31.9, 34.6, 'Un mundo sin sol.', 56, 'i', TINTA, .80), (37.6, 39.9, 'Un padre que falló a todos.', 56, 'i', TINTA, .80), (41.6, 44.7, 'Un hijo que aún le cree.', 56, 'i', TINTA, .80), (48.9, 51.5, 'Su mano calma las voces.', 56, 'i', TINTA, .80),
  (52.1, 54.1, 'Pero abajo hay que ir solo.', 64, 'i', TINTA, .5),
  (86.0, 89.5, 'Una mano te salva. Una mentira te delata.', 44, 'i', TENUE, .71),
  (90.1, 93.7, 'T 3 3   S T U D I O S', 46, 'r', TINTA, .40), (90.4, 93.7, 'Basado en el libro «The Last Hope»', 38, 'i', TENUE, .49), (90.8, 93.7, 'DEMO JUGABLE  ·  CAPÍTULO UNO', 30, 'r', BRASA, .59),
  (91.1, 93.7, 'Imágenes capturadas en el motor del juego. Incluye escenas del capítulo 2, en desarrollo.', 22, 'r', TENUE, .90)]
F = lambda k, t: ImageFont.truetype(f"{R}/assets/fonts/EBGaramond-{'Italic' if k == 'i' else 'Regular'}.otf", t)

def capa(partes, y, fondo=False):
    """partes: [(texto, fuente, color)] en una línea centrada → (alfa, color) premultiplicados"""
    im = Image.new('RGBA', (W, H)); s = Image.new('L', (W, H)); d, ds = ImageDraw.Draw(im), ImageDraw.Draw(s)
    an = sum(f.getlength(t) for t, f, _ in partes); x = (W - an) / 2
    for t, f, c in partes:
        d.text((x, y), t, font=f, fill=c + (255,), anchor='ls'); ds.text((x, y), t, font=f, fill=255, anchor='ls', stroke_width=3); x += f.getlength(t)
    s = np.asarray(s.filter(ImageFilter.GaussianBlur(9)), np.float32) / 255 * 1.5; a = np.asarray(im, np.float32); al = a[..., 3:] / 255
    return np.clip(s, 0, .8)[..., None], al, a[..., :3]
TXT = []
for a, b, q, t in SUBS:
    p = [(t, F('i', 46), OXIDO)] if q == '*' else [(q + '  ', F('r', 38), BRASA), (t, F('r', 46), TINTA)]
    TXT.append((a, b, .18, capa(p, Y0 + AL + 78)))
for a, b, t, tam, k, c, y in ROT: TXT.append((a, b, .45, capa([(t, F(k, tam), c)], int(H * y) + tam // 3)))
_u = {}
def cuadro(toma, s):
    i = int(round(s * FPS)); 
    while i >= 0 and not os.path.exists(f'{D}/{toma}_{i:04d}.jpg'): i -= 1
    if i < 0: raise SystemExit(f'falta {toma}')
    if _u.get('k') != (toma, i):
        im = Image.open(f'{D}/{toma}_{i:04d}.jpg').convert('RGB'); out = np.zeros((H, W, 3), np.float32)
        if im.height * W > im.width * 900: out[:] = np.asarray(im.resize((W, H), 3), np.float32)
        else: out[Y0:Y0 + AL] = np.asarray(im.resize((W, AL), 3).filter(ImageFilter.UnsharpMask(1.6, 55, 2)), np.float32)
        _u.update(k=(toma, i), v=out)
    return _u['v'].copy()
rng = np.random.default_rng(1); GR = [np.repeat(rng.normal(0, 1, (AL // 1, W, 1)).astype(np.float32), 3, 2) for _ in range(6)]
def imagen(n):
    t = n / FPS; x = np.zeros((H, W, 3), np.float32); tom = None
    for a, b, toma, e in MONTAJE:
        if a <= t < b - 1e-6: x = cuadro(toma, t - a + e); tom = toma
    if tom and tom != 'titulo':
        z = x[Y0:Y0 + AL]; z += GR[n % 6] * 4.2 * (1 - np.abs(z / 255 - .35)); 
    for a, d, s in FUNDIDOS:
        if s > 0 and a <= t < a + d: x *= (t - a) / d
        if s < 0 and a <= t < a + d + .02: x *= max(0, 1 - (t - a) / d)
    for a, b, f, (s, al, c) in TXT:
        if a <= t < b:
            k = min(1, (t - a) / f, (b - t) / f); x = x * (1 - s * k * (1 if tom else 0)); x = x * (1 - al * k) + c * al * k
    return np.clip(x, 0, 255).astype(np.uint8)
if len(sys.argv) > 4:  # hoja de comprobación
    ts = [2.5, 4.5, 7, 11, 13.5, 17, 19.2, 22, 26.5, 30.6, 33, 36, 39, 42.5, 47, 50, 53, 56, 60, 64.5, 67.8, 69.5, 71, 73, 74.6, 76, 81, 88, 92.5, 95.3, 97, 99.4]
    ts = [t for t in ts if True]; h = Image.new('RGB', (4 * 480, -(-len(ts) // 4) * 270))
    for i, t in enumerate(ts):
        try: h.paste(Image.fromarray(imagen(int(t * FPS))).resize((480, 270)), (i % 4 * 480, i // 4 * 270))
        except SystemExit as e: print(e)
    h.save(sys.argv[4], quality=92); sys.exit()
p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', WAV, '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-tune', 'film', '-pix_fmt', 'yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709', '-c:a', 'aac', '-b:a', '320k', '-t', str(T), '-movflags', '+faststart', SAL], stdin=subprocess.PIPE)
for n in range(int(T * FPS)): p.stdin.write(imagen(n).tobytes())
p.stdin.close(); sys.exit(p.wait())
