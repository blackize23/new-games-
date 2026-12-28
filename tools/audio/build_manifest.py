"""Escribe assets/audio/manifest.json midiendo los archivos entregados y audita nombres."""
import glob, sys
from dsp import *

def seq(b, k): return [f"{b}_{i+1}" for i in range(k)]
EXPECT = {
 "music": "mus_logo mus_menu mus_intro mus_casa mus_calle_base mus_calle_tension mus_calle_peligro mus_persecucion mus_voces mus_elisabeth mus_abrazo mus_creditos stg_descubierto stg_revelacion stg_titulo stg_derrota".split(),
 "ambience": "amb_calle amb_casa amb_sotano amb_tienda amb_edificio amb_hospital amb_tv_estatica amb_radio_estatica amb_voces_1 amb_voces_2 amb_latido amb_resp_joe amb_resp_joe_agitada amb_resp_ray".split(),
 "sfx": sum([seq(b, k) for b, k in dict(paso_madera=5, paso_asfalto=5, paso_ceniza=5, paso_cristal=5, paso_baldosa=5, ropa=4, hierro_aire=3, hierro_carne=4, hierro_pared=2, golpe_joe=3, inf_idle=5, inf_alerta=3, inf_ataque=3, inf_muerte=2, inf_arrastre=3, puerta_golpe=4, martillo=3).items()], [])
   + "mano_coger mano_soltar puerta_abrir puerta_cerrar cerrojo tablon radio_click radio_muere tv_apagar botella_beber botella_dejar botella_rompe cristal_rompe linterna_click foto_papel cremallera tren_juguete tela_chaqueta recuerdo_dejar recuerdo_atraer objeto_coger corazon_1 ui_mover ui_aceptar ui_volver ui_nueva ui_guardar ui_eleccion".split(),
 "voice": ["radio_boletin", "radio_eco", "tv_noticias"] + [f"voz_{i:02d}" for i in range(1, 13)]}
EXT = dict(music=".ogg", ambience=".ogg", sfx=".wav", voice=".wav")

def main():
    want = {f"{d}/{n}{EXT[d]}" for d, L in EXPECT.items() for n in L}
    have = {os.path.relpath(p, OUT) for p in glob.glob(OUT + "/*/*") if p.endswith((".ogg", ".wav"))}
    out = {}
    for f in sorted(have):
        x, sr = sf.read(os.path.join(OUT, f), always_2d=True); assert sr == SR
        m = json.load(open(os.path.join(META, f.replace("/", "__") + ".json")))
        out[f] = dict(duration=round(len(x) / sr, 3), loop=m["loop"], lufs=round(lufs(x), 1), peak_db=round(20 * np.log10(np.abs(x).max()), 1), channels=x.shape[1], description=m["description"], **({"note": m["note"]} if m["note"] else {}))
    json.dump(out, open(os.path.join(OUT, "manifest.json"), "w"), ensure_ascii=False, indent=1)
    print(len(out), "archivos;", "faltan:", sorted(want - have) or "ninguno", "; sobran:", sorted(have - want) or "ninguno")
    return 0 if want == have else 1
if __name__ == "__main__": sys.exit(main())
