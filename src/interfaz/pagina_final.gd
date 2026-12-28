class_name PaginaFinal
extends Control
## Última página de la demo: lo que el jugador dijo, calló y se llevó. Sin puntuación: solo memoria.

signal cerrada

var _t := 0.0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	process_mode = Node.PROCESS_MODE_ALWAYS
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 12)
	add_child(v)
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var i := 0
	for l: Array in lineas():
		var r := Estilo.rotulo(l[0], l[1], l[2], l[3])
		r.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		r.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		v.add_child(r)
		r.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_interval(0.5 + i * 0.9)
		tw.tween_property(r, "modulate:a", 1.0, 1.1)
		i += 1


## [texto, tamaño, fuente, color] de cada línea según lo vivido.
func lineas() -> Array:
	var d := Juego.decisiones
	var r := [[Textos.t("fin_cap"), 28, "texto_ancha", Estilo.TENUE], [" ", 16, "texto", Estilo.TENUE]]
	r.append([Textos.t("fin_whisky_" + String(d.get("whisky", "nada"))), 34, "cursiva", Estilo.TINTA])
	r.append([Textos.t("fin_tom_" + String(d.get("tom", "callar"))), 34, "cursiva", Estilo.TINTA])
	var nombres := []
	var fuera := []
	for k: String in ["anillo", "bufanda", "petaca", "carta", "dibujo"]:
		if not k in Juego.dejados:
			(nombres if k in Juego.recuerdos else fuera).append(Textos.t("rec_corto_" + k))
	if not nombres.is_empty():
		r.append([Textos.t("fin_llevas", {"r": _enumera(nombres)}), 34, "cursiva", Estilo.TINTA])
	if not Juego.dejados.is_empty():
		r.append([Textos.t("fin_perdido", {"r": _enumera(Juego.dejados.map(func(k: String) -> String: return Textos.t("rec_corto_" + k)))}), 34, "cursiva", Estilo.TINTA])
	if not fuera.is_empty():
		r.append([Textos.t("fin_dejas", {"r": _enumera(fuera)}), 34, "cursiva", Color(Estilo.TINTA, 0.7)])
	r.append([" ", 24, "texto", Estilo.TENUE])
	r.append([Textos.t("fin_sigue"), 38, "cursiva", Estilo.BRASA])
	r.append([Textos.t("fin_proximo"), 24, "texto_ancha", Estilo.TENUE])
	return r


static func _enumera(l: Array) -> String:
	if l.size() == 1:
		return l[0]
	return "%s y %s" % [", ".join(l.slice(0, -1)), l[-1]]


func _process(delta: float) -> void:
	_t += delta
	if _t > 26.0:
		_fin()


func _unhandled_input(ev: InputEvent) -> void:
	if _t > 4.0 and (ev is InputEventKey or ev is InputEventMouseButton or ev is InputEventJoypadButton) and ev.is_pressed():
		get_viewport().set_input_as_handled()
		_fin()


func _fin() -> void:
	set_process(false)
	set_process_unhandled_input(false)
	var tw := create_tween()
	tw.tween_property(self, "modulate:a", 0.0, 1.4)
	tw.tween_callback(func() -> void: cerrada.emit())
