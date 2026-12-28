extends CanvasLayer
## Capa de interfaz en juego: fundidos, bandas de cine, subtítulos, avisos, objetivos, elecciones, documentos y HUD.

signal hablando(quien: String, si: bool)
signal eleccion_hecha(indice: int)

var post: ColorRect
var hud: Control
var onda: Onda
var saltando := false  ## Cine lo activa para vaciar la secuencia en curso

var _negro: ColorRect
var _bandas: Array[ColorRect] = []
var _sub: RichTextLabel
var _sub_fondo: ColorRect
var _aviso: HBoxContainer
var _aviso_tecla: Label
var _aviso_txt: Label
var _aviso_barra: ColorRect
var _obj: Label
var _obj_marca: ColorRect
var _rec: Label
var _guardando: Label
var _salto: Label
var _consejo: Label
var _consejo_id := 0
var _elec: Control
var _elec_ops: Array[Label] = []
var _elec_barra: ColorRect
var _elec_ix := -1
var _elec_activa := false
var _doc: Control
var _doc_img: TextureRect
var _doc_txt: Label
var _titulo: Control
var _dano := 0.0
var _ebrio := 0.0
var _cola_sub := 0


func _ready() -> void:
	layer = 10
	process_mode = Node.PROCESS_MODE_ALWAYS
	var copia := BackBufferCopy.new()
	copia.copy_mode = BackBufferCopy.COPY_MODE_VIEWPORT
	add_child(copia)
	post = _rect(Color.WHITE)
	var sm := ShaderMaterial.new()
	sm.shader = load("res://assets/shaders/post.gdshader")
	post.material = sm
	hud = Control.new()
	_lleno(hud)
	_montar_hud()
	for i in 2:
		var b := ColorRect.new()
		b.color = Color.BLACK
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(b)
		b.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE if i == 0 else Control.PRESET_BOTTOM_WIDE)
		_bandas.append(b)
	bandas(0.0, 0.0)
	_negro = _rect(Color.BLACK)
	_negro.modulate.a = 0.0
	_montar_documento()
	_montar_titulo()
	_montar_subtitulos()
	_montar_eleccion()
	_salto = Estilo.rotulo("", 22, "cursiva", Estilo.TENUE)
	add_child(_salto)
	_salto.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 40)
	_salto.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_salto.modulate.a = 0.0
	_guardando = Estilo.rotulo("", 22, "cursiva", Estilo.TENUE)
	add_child(_guardando)
	_guardando.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 44)
	_guardando.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_guardando.modulate.a = 0.0
	Juego.guardado.connect(func(_r: String) -> void: _parpadea_guardado())
	Juego.recuerdos_cambiados.connect(refrescar_recuerdos)
	Ajustes.dispositivo_cambiado.connect(func(_m: bool) -> void: refrescar_recuerdos())
	mostrar_hud(false, 0.0)


func _lleno(c: Control) -> void:
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(c)
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)


func _rect(color: Color) -> ColorRect:
	var r := ColorRect.new()
	r.color = color
	_lleno(r)
	return r


func _montar_hud() -> void:
	onda = Onda.new()
	hud.add_child(onda)
	onda.mouse_filter = Control.MOUSE_FILTER_IGNORE
	onda.anchor_left = 0.5
	onda.anchor_right = 0.5
	onda.anchor_top = 1.0
	onda.anchor_bottom = 1.0
	onda.offset_left = -150
	onda.offset_right = 150
	onda.offset_top = -74
	onda.offset_bottom = -30
	_obj_marca = ColorRect.new()
	_obj_marca.color = Estilo.BRASA
	hud.add_child(_obj_marca)
	_obj_marca.position = Vector2(56, 62)
	_obj_marca.size = Vector2(2, 34)
	_obj = Estilo.rotulo("", 27, "cursiva")
	Estilo.sombra(_obj)
	hud.add_child(_obj)
	_obj.position = Vector2(72, 58)
	_obj.modulate.a = 0.0
	_obj_marca.modulate.a = 0.0
	_rec = Estilo.rotulo("", 23, "cursiva", Color(Estilo.TINTA, 0.7))
	Estilo.sombra(_rec)
	hud.add_child(_rec)
	_rec.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 44)
	_rec.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_rec.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_aviso = HBoxContainer.new()
	_aviso.add_theme_constant_override("separation", 14)
	_aviso.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_child(_aviso)
	_aviso.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_aviso.grow_horizontal = Control.GROW_DIRECTION_BOTH
	_aviso.offset_top = -190
	_aviso.offset_bottom = -150
	var caja := PanelContainer.new()
	var est := StyleBoxFlat.new()
	est.bg_color = Color(0, 0, 0, 0.45)
	est.border_color = Color(Estilo.TINTA, 0.8)
	est.set_border_width_all(1)
	est.set_corner_radius_all(3)
	est.content_margin_left = 11
	est.content_margin_right = 11
	est.content_margin_top = 0
	est.content_margin_bottom = 3
	caja.add_theme_stylebox_override("panel", est)
	_aviso_tecla = Estilo.rotulo("E", 24)
	caja.add_child(_aviso_tecla)
	_aviso.add_child(caja)
	_aviso_txt = Estilo.rotulo("", 28)
	Estilo.sombra(_aviso_txt)
	_aviso.add_child(_aviso_txt)
	_consejo = Estilo.rotulo("", 26, "cursiva", Color(Estilo.TINTA, 0.85))
	Estilo.sombra(_consejo)
	_consejo.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_consejo.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	hud.add_child(_consejo)
	_consejo.anchor_left = 0.5
	_consejo.anchor_right = 0.5
	_consejo.offset_left = -420
	_consejo.offset_right = 420
	_consejo.offset_top = 150
	_consejo.modulate.a = 0.0
	_aviso_barra = ColorRect.new()
	_aviso_barra.color = Estilo.BRASA
	hud.add_child(_aviso_barra)
	_aviso_barra.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_aviso_barra.offset_top = -142
	_aviso_barra.offset_bottom = -140
	_aviso.modulate.a = 0.0


func _montar_subtitulos() -> void:
	_sub_fondo = ColorRect.new()
	_sub_fondo.color = Color(0, 0, 0, 0.42)
	_sub_fondo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_sub_fondo)
	_sub = RichTextLabel.new()
	_sub.bbcode_enabled = true
	_sub.fit_content = true
	_sub.scroll_active = false
	_sub.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for k: String in ["normal_font", "italics_font"]:
		_sub.add_theme_font_override(k, Estilo.fuente("texto" if k == "normal_font" else "cursiva"))
	_sub.add_theme_color_override("default_color", Estilo.TINTA)
	_sub.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.9))
	_sub.add_theme_constant_override("shadow_outline_size", 6)
	add_child(_sub)
	_sub.anchor_left = 0.5
	_sub.anchor_right = 0.5
	_sub.anchor_top = 1.0
	_sub.anchor_bottom = 1.0
	_sub.offset_left = -560
	_sub.offset_right = 560
	_sub.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_sub.offset_bottom = -96
	_sub.modulate.a = 0.0


func _montar_eleccion() -> void:
	_elec = Control.new()
	_lleno(_elec)
	_elec.modulate.a = 0.0
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 10)
	_elec.add_child(v)
	v.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	v.grow_horizontal = Control.GROW_DIRECTION_BOTH
	v.offset_top = -400
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	for i in 3:
		var l := Estilo.rotulo("", 36, "texto", Estilo.TENUE)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		Estilo.sombra(l)
		l.mouse_filter = Control.MOUSE_FILTER_STOP
		l.mouse_entered.connect(func() -> void: if _elec_activa: _marcar_eleccion(i))
		l.gui_input.connect(func(ev: InputEvent) -> void:
			if _elec_activa and ev is InputEventMouseButton and ev.pressed and ev.button_index == MOUSE_BUTTON_LEFT:
				_marcar_eleccion(i)
				eleccion_hecha.emit(i))
		v.add_child(l)
		_elec_ops.append(l)
	_elec_barra = ColorRect.new()
	_elec_barra.color = Color(Estilo.TINTA, 0.7)
	_elec_barra.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_elec.add_child(_elec_barra)
	_elec_barra.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_elec_barra.offset_top = -222
	_elec_barra.offset_bottom = -221
	_elec.visible = false


func _montar_documento() -> void:
	_doc = Control.new()
	_lleno(_doc)
	var f := ColorRect.new()
	f.color = Color(0, 0, 0, 0.8)
	f.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_doc.add_child(f)
	f.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_doc_img = TextureRect.new()
	_doc_img.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_doc_img.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_doc_img.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_doc.add_child(_doc_img)
	_doc_img.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 110)
	_doc_txt = Estilo.rotulo("", 32, "maquina")
	_doc_txt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_doc_txt.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_doc_txt.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_doc.add_child(_doc_txt)
	_doc_txt.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 300)
	_doc.visible = false


func _montar_titulo() -> void:
	_titulo = Control.new()
	_lleno(_titulo)
	_titulo.visible = false


# ---------------------------------------------------------------- fundidos y bandas
func negro(si: bool, dur := 1.0) -> void:
	if dur <= 0.0 or saltando:
		_negro.modulate.a = 1.0 if si else 0.0
		return
	var tw := create_tween()
	tw.tween_property(_negro, "modulate:a", 1.0 if si else 0.0, dur)
	await tw.finished


func color_fundido(c: Color) -> void:
	_negro.color = c


func bandas(k: float, dur := 1.2) -> void:
	var alto := 122.0 * k
	for i in 2:
		var b := _bandas[i]
		var tw := create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)
		tw.tween_property(b, "offset_bottom" if i == 0 else "offset_top", alto if i == 0 else -alto, maxf(dur, 0.001))


func mostrar_hud(si: bool, dur := 0.6) -> void:
	create_tween().tween_property(hud, "modulate:a", 1.0 if si else 0.0, maxf(dur, 0.001))


# ---------------------------------------------------------------- subtítulos
## Muestra una línea y espera. `quien` vacío = pensamiento/narración de Joe (cursiva).
func decir(quien: String, clave: String, dur := -1.0) -> void:
	if saltando:
		return
	var txt := Textos.t(clave)
	if dur < 0.0:
		dur = 1.25 + txt.length() * 0.058
	_cola_sub += 1
	var id := _cola_sub
	var visible_ := bool(Ajustes.v("juego", "subtitulos"))
	var tam: int = [28, 34, 44][clampi(int(Ajustes.v("juego", "subtitulos_tam")), 0, 2)]
	_sub.add_theme_font_size_override("normal_font_size", tam)
	_sub.add_theme_font_size_override("italics_font_size", tam)
	var cuerpo := txt
	if quien == "":
		cuerpo = "[i]%s[/i]" % txt
	elif quien == "voz":
		cuerpo = "[i][color=#b9493c]%s[/color][/i]" % txt
	elif Ajustes.v("juego", "nombres"):
		cuerpo = "[color=#ee9e4d]%s[/color]  %s" % [Textos.t("nombre_" + quien), txt]
	_sub.text = "[center]%s[/center]" % cuerpo
	_sub_fondo.visible = Ajustes.v("juego", "subtitulos_fondo")
	if visible_:
		create_tween().tween_property(_sub, "modulate:a", 1.0, 0.18)
	hablando.emit(quien, true)
	var t := 0.0
	while t < dur and not saltando and id == _cola_sub:
		await get_tree().process_frame
		if not get_tree().paused:
			t += get_process_delta_time()
	hablando.emit(quien, false)
	if id == _cola_sub:
		create_tween().tween_property(_sub, "modulate:a", 0.0, 0.25)


func callar_subtitulo() -> void:
	_cola_sub += 1
	_sub.modulate.a = 0.0


# ---------------------------------------------------------------- avisos
func aviso(accion: String, texto: String, progreso := 0.0) -> void:
	_aviso_tecla.text = Ajustes.glifo(accion)
	_aviso_txt.text = texto
	_aviso.modulate.a = move_toward(_aviso.modulate.a, 1.0, 0.16)
	var w := 130.0 * progreso
	_aviso_barra.offset_left = -w
	_aviso_barra.offset_right = w
	_aviso_barra.visible = progreso > 0.0


func quitar_aviso() -> void:
	_aviso.modulate.a = move_toward(_aviso.modulate.a, 0.0, 0.16)
	_aviso_barra.visible = false


## Consejo breve de control o de reglas; desaparece solo o cuando `hasta` devuelve true.
func consejo(clave: String, vars := {}, dur := 7.0, hasta := Callable()) -> void:
	_consejo_id += 1
	var id := _consejo_id
	_consejo.text = Textos.t(clave, vars)
	create_tween().tween_property(_consejo, "modulate:a", 1.0, 0.6)
	var t := 0.0
	while t < dur and id == _consejo_id:
		await get_tree().process_frame
		t += get_process_delta_time()
		if t > 1.2 and hasta.is_valid() and hasta.call():
			break
	if id == _consejo_id:
		create_tween().tween_property(_consejo, "modulate:a", 0.0, 0.6)


## Olvida el consejo en curso (al cambiar de nivel su condición ya no es válida).
func cancelar_consejo() -> void:
	_consejo_id += 1
	_consejo.modulate.a = 0.0


func ocultar_aviso() -> void:
	_aviso.modulate.a = 0.0
	_aviso_barra.visible = false


func objetivo(clave: String) -> void:
	if clave == "":
		create_tween().tween_property(_obj, "modulate:a", 0.0, 0.5)
		create_tween().tween_property(_obj_marca, "modulate:a", 0.0, 0.5)
		return
	_obj.text = Textos.t(clave)
	var fijo := 0.45 if Ajustes.v("acceso", "guia") else 0.0
	for c: CanvasItem in [_obj, _obj_marca]:
		c.modulate.a = 0.0
		var tw := create_tween()
		tw.tween_property(c, "modulate:a", 1.0, 0.8)
		tw.tween_interval(7.0)
		tw.tween_property(c, "modulate:a", fijo, 1.5)


func refrescar_recuerdos() -> void:
	if Juego.recuerdos.is_empty():
		_rec.text = ""
		return
	var i := wrapi(Juego.recuerdo_activo, 0, Juego.recuerdos.size())
	_rec.text = "%s   [%s]" % [Textos.t("rec_" + String(Juego.recuerdos[i])), Ajustes.glifo("recuerdo")]
	if Juego.recuerdos.size() > 1:
		_rec.text += "\n%s [%s]" % [Textos.t("hud_cambiar"), Ajustes.glifo("recuerdo_sig")]


func _parpadea_guardado() -> void:
	_guardando.text = Textos.t("hud_guardado")
	var tw := create_tween()
	tw.tween_property(_guardando, "modulate:a", 1.0, 0.4)
	tw.tween_interval(1.2)
	tw.tween_property(_guardando, "modulate:a", 0.0, 0.8)


func aviso_salto(k: float) -> void:
	_salto.text = Textos.t("hud_saltar", {"t": Ajustes.glifo("saltar")})
	_salto.modulate.a = clampf(k, 0.0, 1.0)


# ---------------------------------------------------------------- elecciones
## Devuelve el índice elegido, o -1 si Joe se queda callado (tiempo agotado). `tiempo`<=0: sin límite.
func elegir(claves: Array, tiempo := 8.0) -> int:
	if saltando:
		return -1
	_elec_activa = true
	_elec.visible = true
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	for i in 3:
		_elec_ops[i].visible = i < claves.size()
		if i < claves.size():
			_elec_ops[i].text = Textos.t(claves[i])
	_marcar_eleccion(0, false)
	create_tween().tween_property(_elec, "modulate:a", 1.0, 0.35)
	var mult := float(Ajustes.v("acceso", "tiempo_eleccion"))
	var total := tiempo * mult if mult > 0.0 else 0.0
	var queda := total
	var res := [-2]
	var cb := func(i: int) -> void: res[0] = i
	eleccion_hecha.connect(cb, CONNECT_ONE_SHOT)
	while res[0] == -2:
		await get_tree().process_frame
		if get_tree().paused:
			continue
		if total > 0.0:
			queda -= get_process_delta_time()
			var w := 240.0 * clampf(queda / total, 0.0, 1.0)
			_elec_barra.offset_left = -w
			_elec_barra.offset_right = w
			if queda <= 0.0:
				res[0] = -1
		_elec_barra.visible = total > 0.0
	if eleccion_hecha.is_connected(cb):
		eleccion_hecha.disconnect(cb)
	_elec_activa = false
	Sonido.sfx("ui_eleccion")
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	var tw := create_tween()
	tw.tween_property(_elec, "modulate:a", 0.0, 0.4)
	tw.tween_callback(func() -> void: _elec.visible = _elec_activa)
	return res[0]


func eligiendo() -> bool:
	return _elec_activa


func _marcar_eleccion(i: int, suena := true) -> void:
	if i == _elec_ix and suena:
		return
	_elec_ix = i
	if suena:
		Sonido.sfx("ui_mover", null, -6.0)
	for k in 3:
		_elec_ops[k].add_theme_color_override("font_color", Estilo.TINTA if k == i else Estilo.TENUE)


func _unhandled_input(ev: InputEvent) -> void:
	if not _elec_activa or get_tree().paused:
		return
	var n := 0
	for l in _elec_ops:
		n += 1 if l.visible else 0
	if ev.is_action_pressed("mover_adelante") or ev.is_action_pressed("ui_up"):
		_marcar_eleccion(wrapi(_elec_ix - 1, 0, n))
	elif ev.is_action_pressed("mover_atras") or ev.is_action_pressed("ui_down"):
		_marcar_eleccion(wrapi(_elec_ix + 1, 0, n))
	elif ev.is_action_pressed("interactuar") or ev.is_action_pressed("saltar") or ev.is_action_pressed("ui_accept"):
		eleccion_hecha.emit(_elec_ix)


# ---------------------------------------------------------------- documentos
func documento(textura: Texture2D, clave := "") -> void:
	_doc_img.texture = textura
	_doc_img.visible = textura != null
	_doc_txt.text = Textos.t(clave) if clave != "" else ""
	_doc.visible = true
	_doc.modulate.a = 0.0
	create_tween().tween_property(_doc, "modulate:a", 1.0, 0.35)
	Sonido.sfx("foto_papel")


func cambiar_documento(textura: Texture2D) -> void:
	_doc_img.texture = textura


func cerrar_documento() -> void:
	var tw := create_tween()
	tw.tween_property(_doc, "modulate:a", 0.0, 0.3)
	tw.tween_callback(func() -> void: _doc.visible = false)
	Sonido.sfx("foto_papel", null, -4.0)


## Superpone un nodo (logotipo, rótulo de capítulo) y lo devuelve.
func poner_titulo(c: Control) -> void:
	for h in _titulo.get_children():
		h.queue_free()
	_titulo.visible = true
	_titulo.add_child(c)


## Muestra el logotipo y su revelación. Devuelve el control para poder fundirlo.
func logotipo(entra := 3.0, espera_ := 1.6, deshace := 4.5) -> Logotipo:
	var l := Logotipo.new(170)
	l.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	poner_titulo(l)
	l.revelar(entra, espera_, deshace)
	return l


func quitar_titulo() -> void:
	for h in _titulo.get_children():
		h.queue_free()
	_titulo.visible = false


func capitulo(clave_num: String, clave_nombre: String) -> void:
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var a := Estilo.rotulo(Textos.t(clave_num), 28, "texto_ancha", Estilo.TINTA)
	var b := Estilo.rotulo(Textos.t(clave_nombre), 64, "cursiva")
	for l: Label in [a, b]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		Estilo.sombra(l)
		v.add_child(l)
	poner_titulo(v)
	v.modulate.a = 0.0
	var tw := create_tween()
	tw.tween_property(v, "modulate:a", 1.0, 1.4)
	tw.tween_interval(2.6)
	tw.tween_property(v, "modulate:a", 0.0, 1.4)
	tw.tween_callback(quitar_titulo)


# ---------------------------------------------------------------- sensaciones
func golpe() -> void:
	_dano = 1.0


func ebriedad(k: float) -> void:
	_ebrio = k


func param(nombre: String, valor: Variant) -> void:
	(post.material as ShaderMaterial).set_shader_parameter(nombre, valor)


func _process(delta: float) -> void:
	_dano = move_toward(_dano, 0.0, delta * 0.9)
	_ebrio = move_toward(_ebrio, 0.0, delta * 0.045)
	var herida := 1.0 - Juego.salud / 100.0
	param("dano", clampf(_dano * 0.7 + herida * 0.75, 0.0, 1.0))
	param("ebrio", _ebrio)
	param("culpa", smoothstep(0.25, 1.0, Juego.culpa / 100.0) if hud.modulate.a > 0.05 or Juego.jugando else 0.0)
	param("grano", 0.045 if Ajustes.v("video", "grano") else 0.0)
	param("brillo", float(Ajustes.v("video", "brillo")))
	param("quieto", 1.0 if Ajustes.v("acceso", "reducir_destellos") else 0.0)
	onda.culpa = lerpf(onda.culpa, Juego.culpa / 100.0, 1.0 - exp(-delta * 4.0))
	var aw := float(_sub.get_content_width()) + 56.0
	_sub_fondo.position = _sub.position + Vector2((_sub.size.x - aw) * 0.5, -6)
	_sub_fondo.size = Vector2(aw, _sub.size.y + 14)
	_sub_fondo.modulate.a = _sub.modulate.a
