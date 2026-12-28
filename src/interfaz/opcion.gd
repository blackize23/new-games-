class_name Opcion
extends Control
## Una línea de ajustes: rótulo a la izquierda, valor a la derecha. Tipos: "si", "lista", "barra", "tecla".

signal movida

var seccion := ""
var clave := ""
var tipo := "si"
var rotulo := ""
var valores: Array = []      ## lista: valores guardados
var nombres: Array = []      ## lista: texto visible
var minimo := 0.0
var maximo := 1.0
var paso := 0.05
var _k := 0.0
var _escucha := false
var _arrastra := false

const ALTO := 50.0
const ZONA := 430.0


static func crear(seccion_: String, clave_: String, tipo_: String, rotulo_: String, extra := {}) -> Opcion:
	var o := Opcion.new()
	o.seccion = seccion_
	o.clave = clave_
	o.tipo = tipo_
	o.rotulo = rotulo_
	for k: String in extra:
		o.set(k, extra[k])
	o.custom_minimum_size = Vector2(1080, ALTO)
	o.focus_mode = Control.FOCUS_ALL
	return o


func _ready() -> void:
	focus_entered.connect(func() -> void: Sonido.sfx("ui_mover", null, -7.0))
	mouse_entered.connect(func() -> void: if not has_focus() and not _escucha: grab_focus())


func _valor() -> Variant:
	return Ajustes.v(seccion, clave)


func texto_valor() -> String:
	match tipo:
		"si": return Textos.t("aj_si") if _valor() else Textos.t("aj_no")
		"lista":
			var i := valores.find(_valor())
			return String(nombres[i]) if i >= 0 else str(_valor())
		"barra": return "%d %%" % roundi(float(_valor()) * 100.0)
		"tecla": return Textos.t("aj_pulsa") if _escucha else Ajustes.nombre_codigo(Ajustes.codigo_de(clave))
	return ""


func _cambia(d: int) -> void:
	match tipo:
		"si": Ajustes.fijar(seccion, clave, not _valor())
		"lista":
			var i := valores.find(_valor())
			Ajustes.fijar(seccion, clave, valores[wrapi(i + d, 0, valores.size())])
		"barra": Ajustes.fijar(seccion, clave, clampf(snappedf(float(_valor()) + d * paso, paso), minimo, maximo))
		"tecla": return
	Sonido.sfx("ui_mover", null, -3.0)
	movida.emit()


func _gui_input(ev: InputEvent) -> void:
	if _escucha:
		return
	if ev.is_action_pressed("ui_left", true):
		_cambia(-1)
		accept_event()
	elif ev.is_action_pressed("ui_right", true):
		_cambia(1)
		accept_event()
	elif ev.is_action_pressed("ui_accept"):
		if tipo == "tecla":
			_empezar_escucha()
		elif tipo != "barra":
			_cambia(1)
		accept_event()
	elif ev is InputEventMouseButton and ev.button_index == MOUSE_BUTTON_LEFT:
		_arrastra = ev.pressed and tipo == "barra" and ev.position.x > size.x - ZONA
		if ev.pressed:
			if tipo == "tecla":
				_empezar_escucha()
			elif tipo == "barra":
				_a_raton(ev.position.x)
			else:
				_cambia(-1 if ev.position.x < size.x - ZONA * 0.5 and ev.position.x > size.x - ZONA else 1)
	elif ev is InputEventMouseMotion and _arrastra:
		_a_raton(ev.position.x)


func _a_raton(x: float) -> void:
	var k := clampf((x - (size.x - ZONA)) / (ZONA - 110.0), 0.0, 1.0)
	Ajustes.fijar(seccion, clave, snappedf(lerpf(minimo, maximo, k), paso))
	movida.emit()


func _empezar_escucha() -> void:
	await get_tree().process_frame
	_escucha = true


func _input(ev: InputEvent) -> void:
	if not _escucha or not ev.is_pressed():
		return
	var cod := 0
	if ev is InputEventKey:
		cod = (ev as InputEventKey).physical_keycode
	elif ev is InputEventMouseButton:
		cod = (ev as InputEventMouseButton).button_index
	if cod == 0:
		return
	get_viewport().set_input_as_handled()
	_escucha = false
	if cod != KEY_ESCAPE:
		Ajustes.reasignar(clave, cod)
		Sonido.sfx("ui_aceptar")
		movida.emit()


func _process(delta: float) -> void:
	_k = lerpf(_k, 1.0 if has_focus() else 0.0, 1.0 - exp(-delta * 12.0))
	queue_redraw()


func _draw() -> void:
	var f := Estilo.fuente("texto")
	var c := Color(Estilo.TINTA, 0.62 + 0.38 * _k)
	var y := size.y * 0.5 + 9.0
	draw_line(Vector2(4, size.y * 0.5 + 13 * _k), Vector2(4, size.y * 0.5 - 13 * _k), Color(Estilo.BRASA, _k), 2.0, true)
	draw_string(f, Vector2(24, y), rotulo, HORIZONTAL_ALIGNMENT_LEFT, -1, 29, c)
	draw_line(Vector2(24, size.y - 1), Vector2(size.x, size.y - 1), Color(Estilo.TINTA, 0.07), 1.0)
	var x0 := size.x - ZONA
	if tipo == "barra":
		var w := ZONA - 110.0
		var k := (float(_valor()) - minimo) / (maximo - minimo)
		draw_line(Vector2(x0, size.y * 0.5), Vector2(x0 + w, size.y * 0.5), Color(Estilo.TINTA, 0.2), 1.0, true)
		draw_line(Vector2(x0, size.y * 0.5), Vector2(x0 + w * k, size.y * 0.5), Estilo.BRASA.lerp(Estilo.TINTA, 0.4 - 0.4 * _k), 2.0, true)
		draw_circle(Vector2(x0 + w * k, size.y * 0.5), 4.0 + 2.0 * _k, Estilo.BRASA.lerp(Estilo.TINTA, 0.5 - 0.5 * _k))
		draw_string(f, Vector2(size.x - 92, y), texto_valor(), HORIZONTAL_ALIGNMENT_RIGHT, 92, 27, c)
		return
	var fc := Estilo.fuente("cursiva")
	draw_string(fc, Vector2(x0, y), texto_valor(), HORIZONTAL_ALIGNMENT_CENTER, ZONA, 29, Estilo.BRASA if _escucha else c)
	if tipo != "tecla":
		for s: float in [-1.0, 1.0]:
			var cx := x0 + ZONA * 0.5 + s * (ZONA * 0.5 - 14.0)
			draw_polyline(PackedVector2Array([Vector2(cx - s * 4, size.y * 0.5 - 7), Vector2(cx + s * 3, size.y * 0.5), Vector2(cx - s * 4, size.y * 0.5 + 7)]), Color(c, 0.25 + 0.6 * _k), 1.6, true)
