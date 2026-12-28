class_name MenuPartidas
extends Control
## Las cuatro páginas guardadas: la automática y tres a mano. Sirve para cargar y para guardar.

signal elegida(ranura: String)
signal cerrado

var guardar := false


func _init(para_guardar := false) -> void:
	guardar = para_guardar


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	process_mode = Node.PROCESS_MODE_ALWAYS
	var v := VBoxContainer.new()
	add_child(v)
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	v.offset_left = 150
	v.offset_top = 150
	v.add_theme_constant_override("separation", 26)
	var t := Estilo.rotulo(Textos.t("pausa_guardar" if guardar else "menu_cargar"), 54, "cursiva")
	v.add_child(t)
	var primero: Boton = null
	for r: String in (["1", "2", "3"] if guardar else Juego.RANURAS):
		var d := Juego.leer(r)
		var nombre := Textos.t("menu_auto") if r == "auto" else Textos.t("menu_ranura", {"n": r})
		var caja := VBoxContainer.new()
		caja.add_theme_constant_override("separation", -4)
		v.add_child(caja)
		var b := Boton.crear(nombre, func() -> void: elegida.emit(r), 38)
		b.disabled = d.is_empty() and not guardar
		b.focus_mode = Control.FOCUS_NONE if b.disabled else Control.FOCUS_ALL
		caja.add_child(b)
		var info := Textos.t("menu_vacia")
		if not d.is_empty():
			var s := int(d.get("tiempo", 0))
			info = "%s    %02d:%02d    %s" % [Textos.t("punto_" + String(d["punto"])), s / 60, s % 60, String(d.get("fecha", "")).left(16)]
		var l := Estilo.rotulo("       " + info, 24, "cursiva", Estilo.TENUE)
		caja.add_child(l)
		if primero == null and not b.disabled:
			primero = b
	var vol := Boton.crear(Textos.t("menu_volver"), func() -> void: cerrado.emit(), 32)
	v.add_child(vol)
	(primero if primero else vol).grab_focus.call_deferred()


func _unhandled_input(ev: InputEvent) -> void:
	if ev.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		cerrado.emit()
