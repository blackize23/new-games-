class_name Boton
extends Button
## Opción de menú: texto sobre la página, sin cajas. Al enfocarla, una brasa la señala.

var _k := 0.0
var tam := 40


static func crear(texto: String, efecto: Callable, tam_ := 40, alinea := HORIZONTAL_ALIGNMENT_LEFT) -> Boton:
	var b := Boton.new()
	b.tam = tam_
	b.text = texto
	b.flat = true
	b.alignment = alinea
	b.focus_mode = Control.FOCUS_ALL
	b.add_theme_font_override("font", Estilo.fuente("texto"))
	b.add_theme_font_size_override("font_size", tam_)
	var vacio := StyleBoxEmpty.new()
	vacio.content_margin_left = 26 if alinea == HORIZONTAL_ALIGNMENT_LEFT else 10
	vacio.content_margin_right = 10
	vacio.content_margin_top = 2
	vacio.content_margin_bottom = 4
	for e: String in ["normal", "hover", "pressed", "focus", "disabled", "hover_pressed"]:
		b.add_theme_stylebox_override(e, vacio)
	b.add_theme_color_override("font_color", Color(Estilo.TINTA, 0.62))
	b.add_theme_color_override("font_hover_color", Estilo.TINTA)
	b.add_theme_color_override("font_focus_color", Estilo.TINTA)
	b.add_theme_color_override("font_pressed_color", Estilo.BRASA)
	b.add_theme_color_override("font_disabled_color", Color(Estilo.TINTA, 0.2))
	b.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	b.add_theme_constant_override("shadow_outline_size", 6)
	b.pressed.connect(func() -> void:
		Sonido.sfx("ui_aceptar")
		efecto.call())
	b.focus_entered.connect(func() -> void: Sonido.sfx("ui_mover", null, -7.0))
	b.mouse_entered.connect(func() -> void:
		if not b.disabled and not b.has_focus():
			b.grab_focus())
	return b


## Cierra la lista en círculo: bajar desde la última opción lleva a la primera, y al revés.
static func en_circulo(lista: Container) -> void:
	var b := lista.get_children().filter(func(n: Node) -> bool: return n is Boton and not n.is_queued_for_deletion() and (n as Boton).focus_mode == Control.FOCUS_ALL)
	if b.size() > 1:
		(b[0] as Boton).focus_neighbor_top = (b[0] as Boton).get_path_to(b[-1])
		(b[-1] as Boton).focus_neighbor_bottom = (b[-1] as Boton).get_path_to(b[0])


func _process(delta: float) -> void:
	_k = lerpf(_k, 1.0 if has_focus() else 0.0, 1.0 - exp(-delta * 12.0))
	queue_redraw()


func _draw() -> void:
	if alignment != HORIZONTAL_ALIGNMENT_LEFT:
		var w := get_theme_font("font").get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x * _k
		draw_line(Vector2(size.x * 0.5 - w * 0.5, size.y - 3), Vector2(size.x * 0.5 + w * 0.5, size.y - 3), Color(Estilo.BRASA, _k), 1.5, true)
		return
	draw_line(Vector2(4, size.y * 0.5 + tam * 0.36 * _k), Vector2(4, size.y * 0.5 - tam * 0.36 * _k), Color(Estilo.BRASA, _k), 2.0, true)
