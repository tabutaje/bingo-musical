"""Graba los anuncios de las canciones (título, artista y año) en app/voces/<voz>/<clave>.mp3.

Solo graba lo que falte. Para repetir una canción, borra su mp3 y vuelve a ejecutarlo.
Necesita ffmpeg, «pip install "sherpa-onnx<2" numpy» y, en la carpeta que se le pasa, estos dos modelos
descomprimidos, de https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models :
  kokoro-multi-lang-v1_0 (Dora, licencia Apache 2.0) y vits-piper-es_ES-davefx-medium (David, CC0)

    python herramientas/voces.py CARPETA_DE_MODELOS
"""
import json, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
import sherpa_onnx as so

RAIZ = Path(__file__).resolve().parent.parent
SALIDA = RAIZ / 'app' / 'voces'

# Títulos del catálogo internacional que no están en inglés
OTRAS = {'Il mondo': 'it', 'Ti amo': 'it', 'Gloria': 'it', 'ZITTI E BUONI': 'it', 'Tous les garçons et les filles': 'fr',
         'Ai se eu te pego': 'pt', 'Lambada': 'pt', 'Dragostea Din Tei': 'ro', 'La isla bonita': 'es', 'Macarena': 'es', 'Bella ciao': 'it',
         # Películas y series que aquí se conocen por su nombre en español
         **dict.fromkeys(['Los Simpson', 'Pokémon', 'La pantera rosa', 'El bueno, el feo y el malo', 'El padrino',
                         'Marcha imperial (Star Wars)', 'Indiana Jones', 'Regreso al futuro', 'Piratas del Caribe', 'La historia interminable',
                         'Misión: Imposible', 'Verano azul', 'El coche fantástico', 'El príncipe de Bel-Air', 'Expediente X',
                         'Juego de tronos'], 'es')}
# Cómo se escribe lo que se leería mal (vale para las dos voces)
COMO = {'Nothing Compares 2 U': 'Nothing compares to you', 'good 4 u': 'Good for you', 'Reel 2 Real': 'Reel to Real',
        'APT.': 'Apateu', 'HUNTR/X': 'Huntrix', 'ABC': 'A B C', 'Y.M.C.A.': 'Y M C A', 'AC/DC': 'A C D C', 'R.E.M.': 'R E M',
        't.A.T.u.': 'Tatu', 'JAY-Z': 'Jay Z', 'MNEK': 'M N E K', 'U2': 'U 2', 'PSY': 'Psy', 'Boney M.': 'Boney M', "Summer of '69": 'Summer of sixty nine',
        'Ray Parker Jr.': 'Ray Parker Junior', "TEXAS HOLD 'EM": "Texas hold them", 'Ha*Ash': 'Ha Ash', 'Juan Luis Guerra 4.40': 'Juan Luis Guerra cuatro cuarenta',
        'TQG': 'T Q G', 'OBK': 'O B K', 'CNCO': 'C N C O', 'DtMF': 'D T M F', 'Lucho RK': 'Lucho R K', 'BbY WOW': 'Baby wow',
        'C. Tangana': 'Ce Tangana', 'a-ha': 'Aha', 'O-Zone': 'Ozone', 'P!nk': 'Pink', 'Mambo No. 5': 'Mambo number five'}
# Nombres extranjeros en canciones en español, escritos como suenan
SUENA = {'Bad Bunny': 'Bad Bani', 'Daddy Yankee': 'Dadi Yanki', 'Nicky Jam': 'Niki Yam', 'Nicki Minaj': 'Niki Minash', 'Nicki Nicole': 'Niki Nicol',
         'J Balvin': 'Yei Balvin', 'Becky G': 'Beki Yi', 'KAROL G': 'Karol Yi', 'JHAYCO': 'Yeico', 'Prince Royce': 'Prins Rois', 'Willy William': 'Güili Güiliam',
         'W Sound': 'Dobliu Saund', 'Ovy On The Drums': 'Ovi on de Drams', 'Snow': 'Snou', 'Björk': 'Biork', 'Yves Tumor': 'If Tumor', 'ATL Jacob': 'Ei Ti El Yeicob',
         'Johnny & Charley': 'Yoni y Charli', 'Jesse & Joy': 'Yesi y Yoi', 'Wisin': 'Güisin', 'La La Love You': 'La La Lav Yu', 'Duncan Dhu': 'Duncan Du',
         'Myke Towers': 'Maik Tauers', 'Danny Ocean': 'Dani Oushan', 'Raphael': 'Rafael', 'Georgie Dann': 'Yoryi Dan', 'Eslabon': 'Eslabón', 'Las Ketchup': 'Las Kétchup',
         'Europe\'s Living a Celebration': 'Iurops livin a selebreishon', 'Lady Madrid': 'Leidi Madrid', 'Moving': 'Muvin', 'Madrid City': 'Madrid Siti', 'Baby wow': 'Beibi uau',
         'Livin\' la vida loca': 'Livin la vida loca', 'SAOKO': 'Saoco', 'NUEVAYoL': 'Nueva Yol', 'DÁKITI': 'Dákiti', 'Waka Waka': 'Guaka Guaka', 'pa ti toa': 'Pa ti toa', 'Hawái': 'Jawái', 'ye yé': 'yeyé',
         'Heidi': 'Jeidi', 'Bel-Air': 'Beler', 'Indiana Jones': 'Indiana Yons', 'Expediente X': 'Expediente equis', 'Mazinger Z': 'Mazinguer zeta', 'Hakuna': 'Jakuna', 'Toy Story': 'Toi Estori',
         'Gisela': 'Yisela', 'Oliver y Benji': 'Óliver y Benyi', 'UPA Dance': 'Upa Dans', 'David el Gnomo': 'David el Nomo', 'Soy un gnomo': 'Soy un nomo'}
# David necesita además estos
DAVID = {'Shakira': 'Sakira', 'Daddy Yankee': 'Dadi Ianki',
         'Bella ciao': 'Bela chao', 'Jurassic Park': 'Yurásic Park', 'John Williams': 'Yon Güiliams', 'Danger Zone': 'Déinyer Soun',
         'Skyfall': 'Skáifol', 'Adele': 'Adel', 'Gonna Fly Now': 'Gona flai nau', "You'll Be in My Heart": 'Yul bi in mai jart',
         'Take My Breath Away': 'Teik mai brez auéi', 'See You Again': 'Si yu aguén', "I'll Be There for You": 'Ail bi der for yu', 'Can You Feel the Love Tonight': 'Can yu fil de lav tunáit',
         'The Power of Love': 'De páuer of lav', 'The Rembrandts': 'De Rémbrants', 'Wiz Khalifa': 'Güis Kalifa', 'John Barry': 'Yon Barri',
         'Huey Lewis & The News': 'Jiui Luis and de nius', 'DJ Jazzy Jeff & The Fresh Prince': 'Di yei Yasi Yef y de Fresh Prins', 'Phil Collins': 'Fil Colins', 'Stu Phillips': 'Stu Filips'}
# Artistas del catálogo internacional que se dicen a la española
A_LA_ESPANOLA = {'ABBA', 'Kaoma', 'Umberto Tozzi', 'Jimmy Fontana', 'Michel Teló', 'Dover', 'Gala', 'Baltimora', 'Opus', 'Corona', 'Dibujos animados', 'Carmelo Bernaola', 'Manu Pilas', 'Ennio Morricone', 'Nino Rota'}

def clave(c):
    """La misma cuenta que hace clave() en app.js: FNV-1a de 32 bits sobre «título|artista|año»."""
    h = 0x811c9dc5
    for b in f"{c['t']}|{c['a']}|{c['y']}".encode('utf-16-le'):
        h = ((h ^ b) * 0x01000193) & 0xffffffff
    return f'{h:08x}'

def legible(s, l, propias={}):
    s = re.sub(r'(?<=\S)\s*\([^)]*\)', '', s)
    s = re.sub(r'<3|[()"“”]', '', s).strip()
    for tabla in (propias, COMO, SUENA if l == 'es' else {}):
        for a, b in tabla.items():
            s = re.sub(r'(?<!\w)' + re.escape(a) + r'(?!\w)', b, s)
    s = re.sub(r'\bPt\. ', 'Part ', s).replace('&', {'es': 'y', 'en': 'and'}.get(l, ',')).replace('/', ' ').replace('*', ' ')
    # Las palabras en mayúsculas se deletrearían; las siglas de una o dos letras se quedan
    return re.sub(r'\w{3,}', lambda m: m[0].capitalize() if m[0].isupper() else m[0], s).strip()

def anuncio(c):
    l = 'es' if c['l'] == 'e' else OTRAS.get(c['t'], 'en')
    la = 'es' if l == 'es' or c['a'].startswith('Los ') or c['a'] in A_LA_ESPANOLA else 'en'
    return [(c['t'], l), (c['a'], la), (str(c['y']), 'es')]

class Kokoro:
    LENGUA = {'es': 'es', 'en': 'en-us', 'it': 'it', 'fr': 'fr', 'pt': 'pt-br', 'ro': 'ro'}
    def __init__(self, d, sid): self.d, self.sid, self.m = f'{d}/kokoro-multi-lang-v1_0/', sid, {}
    def __call__(self, s, l):
        if l not in self.m:
            d = self.d
            self.m[l] = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=4, kokoro=so.OfflineTtsKokoroModelConfig(
                model=d + 'model.onnx', voices=d + 'voices.bin', tokens=d + 'tokens.txt', data_dir=d + 'espeak-ng-data', lang=self.LENGUA[l]))))
        return self.m[l].generate(legible(s, l), sid=self.sid, speed=0.95)

class Piper:
    def __init__(self, d, n):
        d = f'{d}/{n}/'
        self.m = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(num_threads=4, vits=so.OfflineTtsVitsModelConfig(
            model=str(next(Path(d).glob('*.onnx'))), tokens=d + 'tokens.txt', data_dir=d + 'espeak-ng-data'))))
    def __call__(self, s, l): return self.m.generate(legible(s, 'es', DAVID) + '.', sid=0, speed=0.95)

def recorta(a):
    x, r = np.array(a.samples, np.float32), a.sample_rate
    k = np.where(np.abs(x) > 0.01)[0]
    if not len(k): raise ValueError('silencio')
    x = x[max(0, k[0] - r // 25):k[-1] + r // 12]
    return x * min(0.1 / np.sqrt((x ** 2).mean()), 0.95 / np.abs(x).max()), r # mismo volumen en todas

def guarda(x, r, f):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(r), '-ac', '1', '-i', '-', '-b:a', '32k', '-map_metadata', '-1', str(f)], input=x.tobytes(), check=True)

def main(modelos):
    js = (RAIZ / 'app' / 'catalogo.js').read_text(encoding='utf8')
    cat = json.loads(re.sub(r',\s*\]$', ']', js[js.index('['):js.rindex(']') + 1]))
    claves = {clave(c) for c in cat}
    assert len(claves) == len(cat), 'dos canciones con la misma clave'
    for nombre, voz in (('dora', Kokoro(modelos, 28)), ('david', Piper(modelos, 'vits-piper-es_ES-davefx-medium'))):
        d = SALIDA / nombre; d.mkdir(parents=True, exist_ok=True)
        dichos, mal = {}, []
        with ThreadPoolExecutor(2) as cola:
            for n, c in enumerate(cat):
                f = d / (clave(c) + '.mp3')
                if f.exists(): continue
                try:
                    o = []
                    for frase in anuncio(c):
                        if frase not in dichos: dichos[frase] = recorta(voz(*frase))
                        x, r = dichos[frase]; o += [x, np.zeros(int(r * .28), np.float32)]
                    cola.submit(guarda, np.concatenate(o[:-1]), r, f)
                except Exception as e: mal.append((c['t'], c['a'], repr(e)))
                if n % 100 == 0: print(nombre, n, flush=True)
        for f in d.glob('*.mp3'):
            if f.stem not in claves: f.unlink() # canciones quitadas o corregidas
        print(nombre, 'grabadas', len(list(d.glob('*.mp3'))), 'de', len(cat), 'fallos', mal, flush=True)

if __name__ == '__main__': main(sys.argv[1])
