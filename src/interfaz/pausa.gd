class_name Pausa
extends CanvasLayer
## Menú de pausa: el mundo se detiene y se desenfoca detrás de la página.

signal punto_control
signal al_menu

var se_puede := false
var _raiz: Control
var _lista: VBoxContainer
var _sub: Control
var _raton := Input.MOUSE_MODE_CAPTURED


func _ready() -> void:
	layer = 20
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false


func _unhandled_input(ev: InputEvent) -> void:
	if not ev.is_action_pressed("pausa") or _sub:
		return
	if visible:
		cerrar()
	elif se_puede:
		abrir()
	else:
		return  # en la portada, Escape es de la página abierta
	get_viewport().set_input_as_handled()


func abrir() -> void:
	if visible:
		return
	_raton = Input.mouse_mode
	get_tree().paused = true
	Sonido.pausar(true)
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	visible = true
	_raiz = Control.new()
	add_child(_raiz)
	_raiz.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var f := ColorRect.new()
	var m := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = """shader_type canvas_item;
uniform sampler2D s : hint_screen_texture, filter_linear_mipmap;
void fragment() { vec3 c = textureLod(s, SCREEN_UV, 3.6).rgb; float l = dot(c, vec3(0.33)); COLOR = vec4(mix(c, vec3(l), 0.6) * 0.3, 1.0); }"""
	m.shader = sh
	f.material = m
	_raiz.add_child(f)
	f.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_lista = VBoxContainer.new()
	_lista.add_theme_constant_override("separation", 8)
	_lista.alignment = BoxContainer.ALIGNMENT_CENTER
	_raiz.add_child(_lista)
	_lista.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_lista.offset_left = 150
	_lista.add_child(Estilo.rotulo(Textos.t("pausa_titulo"), 56, "cursiva"))
	var esp := Control.new()
	esp.custom_minimum_size.y = 26
	_lista.add_child(esp)
	var seguir := Boton.crear(Textos.t("pausa_seguir"), cerrar, 42)
	_lista.add_child(seguir)
	var g := Boton.crear(Textos.t("pausa_guardar") if Juego.jugando else Textos.t("pausa_no_guardar"), _guardar, 42)
	g.disabled = not Juego.jugando
	g.focus_mode = Control.FOCUS_ALL if Juego.jugando else Control.FOCUS_NONE
	_lista.add_child(g)
	_lista.add_child(Boton.crear(Textos.t("pausa_punto"), func() -> void:
		cerrar()
		punto_control.emit(), 42))
	_lista.add_child(Boton.crear(Textos.t("menu_ajustes"), func() -> void: _abrir(MenuAjustes.new()), 42))
	_lista.add_child(Boton.crear(Textos.t("pausa_menu"), func() -> void:
		cerrar()
		al_menu.emit(), 42))
	Boton.en_circulo(_lista)
	seguir.grab_focus.call_deferred()


func _guardar() -> void:
	var m := MenuPartidas.new(true)
	m.elegida.connect(func(r: String) -> void:
		Juego.guardar(r)
		_cerrar_sub())
	_abrir(m)


func _abrir(p: Control) -> void:
	_sub = p
	_lista.visible = false
	_raiz.add_child(p)
	p.connect("cerrado", _cerrar_sub)


func _cerrar_sub() -> void:
	Sonido.sfx("ui_volver")
	_sub.queue_free()
	_lista.visible = true
	(_lista.get_child(2) as Control).grab_focus.call_deferred()
	await get_tree().process_frame
	_sub = null


func cerrar() -> void:
	if not visible:
		return
	visible = false
	_raiz.queue_free()
	get_tree().paused = false
	Sonido.pausar(false)
	Input.mouse_mode = _raton
