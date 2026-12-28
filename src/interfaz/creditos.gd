class_name Creditos
extends Control
## Créditos en movimiento. Mantener una tecla los acelera; Esc/B vuelve.

signal cerrado

var con_musica := true
var _txt: RichTextLabel
var _y := 0.0


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	process_mode = Node.PROCESS_MODE_ALWAYS
	clip_contents = true
	_txt = RichTextLabel.new()
	_txt.bbcode_enabled = true
	_txt.fit_content = true
	_txt.scroll_active = false
	_txt.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_txt.add_theme_font_override("normal_font", Estilo.fuente("texto"))
	_txt.add_theme_font_override("italics_font", Estilo.fuente("cursiva"))
	_txt.add_theme_font_size_override("normal_font_size", 27)
	_txt.add_theme_font_size_override("italics_font_size", 30)
	_txt.add_theme_color_override("default_color", Estilo.TINTA)
	add_child(_txt)
	_txt.text = "[center]%s[/center]" % Textos.t("cred_cuerpo")
	_txt.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	_y = get_viewport_rect().size.y * 0.98
	if con_musica:
		Sonido.musica("mus_creditos", 1.5, false)


func _process(delta: float) -> void:
	var v := 260.0 if Input.is_action_pressed("ui_accept") or Input.is_action_pressed("ui_down") else 46.0
	_y -= v * delta
	_txt.position.y = _y
	if _y < -_txt.size.y - 40.0:
		set_process(false)
		cerrado.emit()


func _unhandled_input(ev: InputEvent) -> void:
	if ev.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		set_process(false)
		cerrado.emit()
