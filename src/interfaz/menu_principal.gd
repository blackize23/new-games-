class_name MenuPrincipal
extends Control
## Portada. Detrás, en tiempo real, el salón de la casa: la nueva partida empieza sin corte desde ese mismo plano.

signal nueva
signal cargar(ranura: String)
signal ver_intro

var _raiz: Control
var _logo: Logotipo
var _lista: VBoxContainer
var _sub: Control
var _foco: Boton


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	process_mode = Node.PROCESS_MODE_ALWAYS
	var velo := TextureRect.new()
	var g := Gradient.new()
	g.set_color(0, Color(0, 0, 0, 0.78))
	g.set_color(1, Color(0, 0, 0, 0.0))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill_to = Vector2(0.72, 0.0)
	velo.texture = gt
	velo.stretch_mode = TextureRect.STRETCH_SCALE
	velo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	velo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(velo)
	velo.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_raiz = Control.new()
	add_child(_raiz)
	_raiz.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_logo = Logotipo.new(132)
	_raiz.add_child(_logo)
	_logo.position = Vector2(96, 120)
	_logo.size = Vector2(_logo.ancho() + 60, 260)
	_logo.revelar(2.6, 1.2, 5.0)
	_lista = VBoxContainer.new()
	_lista.add_theme_constant_override("separation", 6)
	_raiz.add_child(_lista)
	_lista.anchor_top = 1.0
	_lista.anchor_bottom = 1.0
	_lista.offset_left = 118
	_lista.offset_top = -520
	_lista.offset_bottom = -110
	_lista.grow_vertical = Control.GROW_DIRECTION_BEGIN
	_lista.alignment = BoxContainer.ALIGNMENT_END
	var pie := Estilo.rotulo("T33 STUDIOS   ·   " + Textos.t("demo"), 20, "texto_ancha", Estilo.TENUE)
	_raiz.add_child(pie)
	pie.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 48)
	pie.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_montar()
	_lista.modulate.a = 0.0
	var tw := create_tween()
	tw.tween_interval(1.6)
	tw.tween_property(_lista, "modulate:a", 1.0, 1.6)


func _montar() -> void:
	for h in _lista.get_children():
		h.queue_free()
	var u := Juego.ultima()
	var ops := []
	if u != "":
		ops.append(["menu_continuar", func() -> void: cargar.emit(u)])
	ops.append(["menu_nueva", _pedir_nueva])
	ops.append(["menu_cargar", _abrir_cargar])
	ops.append(["menu_ajustes", _abrir_ajustes])
	ops.append(["menu_intro", func() -> void: ver_intro.emit()])
	ops.append(["menu_creditos", _abrir_creditos])
	ops.append(["menu_salir", func() -> void: get_tree().quit()])
	var primero: Boton = null
	for o: Array in ops:
		if o[0] == "menu_intro" and u == "":
			continue
		var b := Boton.crear(Textos.t(o[0]), o[1], 42)
		if o[0] == "menu_cargar" and u == "":
			b.disabled = true
			b.focus_mode = Control.FOCUS_NONE
		_lista.add_child(b)
		if primero == null:
			primero = b
	Boton.en_circulo(_lista)
	_foco = primero
	primero.grab_focus.call_deferred()


func _abrir(p: Control) -> void:
	_foco = get_viewport().gui_get_focus_owner() as Boton
	_sub = p
	var f := ColorRect.new()
	f.color = Color(0, 0, 0, 0.72)
	f.show_behind_parent = true
	f.mouse_filter = Control.MOUSE_FILTER_IGNORE
	p.add_child(f)
	f.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(p)
	_raiz.visible = false
	p.modulate.a = 0.0
	create_tween().tween_property(p, "modulate:a", 1.0, 0.35)
	p.connect("cerrado", _cerrar)


func _cerrar() -> void:
	Sonido.sfx("ui_volver")
	if _sub is Creditos:
		Sonido.musica("mus_menu", 2.0)
	_sub.queue_free()
	_sub = null
	_raiz.visible = true
	if _foco:
		_foco.grab_focus.call_deferred()


func _abrir_ajustes() -> void:
	_abrir(MenuAjustes.new())


func _abrir_creditos() -> void:
	_abrir(Creditos.new())


func _abrir_cargar() -> void:
	var m := MenuPartidas.new()
	m.elegida.connect(func(r: String) -> void: cargar.emit(r))
	_abrir(m)


func _pedir_nueva() -> void:
	if Juego.leer("auto").is_empty():
		nueva.emit()
		return
	for h in _lista.get_children():
		h.queue_free()
	var l := Estilo.rotulo(Textos.t("menu_confirmar_nueva"), 28, "cursiva", Color(Estilo.TINTA, 0.8))
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(620, 0)
	_lista.add_child(l)
	_lista.add_child(Boton.crear(Textos.t("menu_si"), func() -> void: nueva.emit(), 42))
	var no := Boton.crear(Textos.t("menu_no"), _montar, 42)
	_lista.add_child(no)
	no.grab_focus.call_deferred()
