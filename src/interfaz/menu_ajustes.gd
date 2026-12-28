class_name MenuAjustes
extends Control
## Ajustes por páginas: Gráficos, Sonido, Controles, Juego y Accesibilidad. Todo se aplica y guarda al instante.

signal cerrado

const PAGINAS := ["graficos", "sonido", "controles", "juego", "acceso"]
const SECCION := {"graficos": ["video"], "sonido": ["sonido"], "controles": ["controles", "teclas"], "juego": ["juego"], "acceso": ["acceso"]}

var _pestanas: Array[Boton] = []
var _lista: VBoxContainer
var _scroll: ScrollContainer
var _pag := 0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	process_mode = Node.PROCESS_MODE_ALWAYS
	var v := VBoxContainer.new()
	add_child(v)
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	v.offset_left = 150
	v.offset_right = -150
	v.offset_top = 90
	v.offset_bottom = -60
	v.add_theme_constant_override("separation", 22)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 34)
	v.add_child(h)
	for i in PAGINAS.size():
		var b := Boton.crear(Textos.t("aj_" + PAGINAS[i]), abrir.bind(i), 34, HORIZONTAL_ALIGNMENT_CENTER)
		h.add_child(b)
		_pestanas.append(b)
	_scroll = ScrollContainer.new()
	_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_scroll.follow_focus = true
	v.add_child(_scroll)
	_lista = VBoxContainer.new()
	_lista.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_lista.add_theme_constant_override("separation", 4)
	_scroll.add_child(_lista)
	var pie := HBoxContainer.new()
	pie.add_theme_constant_override("separation", 60)
	v.add_child(pie)
	pie.add_child(Boton.crear(Textos.t("menu_volver"), func() -> void: cerrado.emit(), 32))
	pie.add_child(Boton.crear(Textos.t("aj_restablecer"), _restablecer, 32))
	abrir(0)


func _filas(p: String) -> Array:
	var t := func(k: String) -> String: return Textos.t(k)
	match p:
		"graficos": return [
			["video", "calidad", "lista", "aj_calidad", {"valores": [0, 1, 2, 3], "nombres": [t.call("aj_calidad_0"), t.call("aj_calidad_1"), t.call("aj_calidad_2"), t.call("aj_calidad_3")]}],
			["video", "pantalla_completa", "si", "aj_pantalla_completa"],
			["video", "resolucion", "lista", "aj_resolucion", {"valores": ["1280x720", "1600x900", "1920x1080", "2560x1440", "3840x2160"], "nombres": ["1280 × 720", "1600 × 900", "1920 × 1080", "2560 × 1440", "3840 × 2160"]}],
			["video", "escala", "barra", "aj_escala", {"minimo": 0.5, "maximo": 1.0}],
			["video", "vsync", "si", "aj_vsync"],
			["video", "fps_max", "lista", "aj_fps_max", {"valores": [0, 30, 60, 120, 144], "nombres": [t.call("aj_sin_limite"), "30", "60", "120", "144"]}],
			["video", "brillo", "barra", "aj_brillo", {"minimo": 0.6, "maximo": 1.6}],
			["video", "grano", "si", "aj_grano"], ["video", "desenfoque", "si", "aj_desenfoque"]]
		"sonido":
			var r := []
			for k: String in ["general", "musica", "efectos", "ambiente", "voces", "interfaz"]:
				r.append(["sonido", k, "barra", "aj_" + k])
			return r
		"controles":
			var r := [["controles", "sensibilidad", "barra", "aj_sensibilidad", {"minimo": 0.2, "maximo": 3.0}], ["controles", "sens_mando", "barra", "aj_sens_mando", {"minimo": 0.2, "maximo": 3.0}],
				["controles", "invertir_y", "si", "aj_invertir_y"], ["controles", "vibracion", "si", "aj_vibracion"], ["controles", "correr_alternar", "si", "aj_correr_alternar"],
				["controles", "agachar_alternar", "si", "aj_agachar_alternar"], ["controles", "mano_alternar", "si", "aj_mano_alternar"]]
			for a: String in Ajustes.REASIGNABLES:
				r.append(["teclas", a, "tecla", "ac_" + a])
			return r
		"juego": return [
			["juego", "dificultad", "lista", "aj_dificultad", {"valores": [0, 1, 2], "nombres": [t.call("aj_dificultad_0"), t.call("aj_dificultad_1"), t.call("aj_dificultad_2")]}],
			["juego", "idioma", "lista", "aj_idioma", {"valores": ["es"], "nombres": ["Español (España)"]}],
			["juego", "subtitulos", "si", "aj_subtitulos"],
			["juego", "subtitulos_tam", "lista", "aj_subtitulos_tam", {"valores": [0, 1, 2], "nombres": [t.call("aj_tam_0"), t.call("aj_tam_1"), t.call("aj_tam_2")]}],
			["juego", "subtitulos_fondo", "si", "aj_subtitulos_fondo"], ["juego", "nombres", "si", "aj_nombres"]]
	return [
		["acceso", "resaltar_culpa", "si", "aj_resaltar_culpa"], ["acceso", "alto_contraste", "si", "aj_alto_contraste"], ["acceso", "guia", "si", "aj_guia"],
		["acceso", "reducir_temblor", "si", "aj_reducir_temblor"], ["acceso", "reducir_destellos", "si", "aj_reducir_destellos"], ["acceso", "auto_forcejeo", "si", "aj_auto_forcejeo"],
		["acceso", "tiempo_eleccion", "lista", "aj_tiempo_eleccion", {"valores": [1.0, 2.0, 0.0], "nombres": [t.call("aj_t_1"), t.call("aj_t_2"), t.call("aj_t_0")]}]]


func abrir(i: int, enfoca := true) -> void:
	_pag = i
	for k in _pestanas.size():
		_pestanas[k].add_theme_color_override("font_color", Estilo.BRASA if k == i else Color(Estilo.TINTA, 0.5))
	for h in _lista.get_children():
		h.queue_free()
	var primera: Opcion = null
	for f: Array in _filas(PAGINAS[i]):
		var o := Opcion.crear(f[0], f[1], f[2], Textos.t(f[3]), f[4] if f.size() > 4 else {})
		o.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_lista.add_child(o)
		if primera == null:
			primera = o
	_scroll.scroll_vertical = 0
	if enfoca and primera:
		primera.grab_focus.call_deferred()


func _restablecer() -> void:
	for s: String in SECCION[PAGINAS[_pag]]:
		Ajustes.restablecer(s)
	abrir(_pag)


func _unhandled_input(ev: InputEvent) -> void:
	if ev.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		cerrado.emit()
	elif ev is InputEventJoypadButton and ev.pressed and ev.button_index in [JOY_BUTTON_LEFT_SHOULDER, JOY_BUTTON_RIGHT_SHOULDER]:
		abrir(wrapi(_pag + (1 if ev.button_index == JOY_BUTTON_RIGHT_SHOULDER else -1), 0, PAGINAS.size()))
