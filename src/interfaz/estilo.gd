class_name Estilo
## Lenguaje de interfaz: la página de un libro a oscuras. Garamond, mucho aire, una sola tinta.

const TINTA := Color(0.87, 0.85, 0.80)
const TENUE := Color(0.87, 0.85, 0.80, 0.42)
const BRASA := Color(0.93, 0.62, 0.30)
const SANGRE := Color(0.70, 0.20, 0.15)

static var _f := {}


static func fuente(tipo := "texto") -> Font:
	if _f.has(tipo):
		return _f[tipo]
	var base := "res://assets/fonts/"
	var r := {"texto": "EBGaramond-Regular.otf", "cursiva": "EBGaramond-Italic.otf", "maquina": "CourierPrime.otf"}
	var f := FontVariation.new()
	f.base_font = load(base + r.get(tipo.get_slice("_", 0), r["texto"]))
	if tipo != "maquina":
		f.opentype_features = {TextServerManager.get_primary_interface().name_to_tag("lnum"): 1}  # cifras altas
	if tipo == "texto_ancha":
		f.spacing_glyph = 6
	_f[tipo] = f
	return f


static func rotulo(texto: String, tam := 28, tipo := "texto", color := TINTA) -> Label:
	var l := Label.new()
	l.text = texto
	l.add_theme_font_override("font", fuente(tipo))
	l.add_theme_font_size_override("font_size", tam)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func sombra(l: Control, fuerza := 0.85) -> void:
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, fuerza))
	l.add_theme_constant_override("shadow_offset_x", 0)
	l.add_theme_constant_override("shadow_offset_y", 2)
	l.add_theme_constant_override("shadow_outline_size", 7)
