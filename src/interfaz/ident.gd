class_name Ident
extends Control
## Rótulo de T33 Studios: tres trazos que una luz pasa a cuchillo, como la rendija de una puerta.

signal terminado

var _t := 0.0
var _mat: ShaderMaterial
var _hecho := false


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var f := ColorRect.new()
	f.color = Color.BLACK
	add_child(f)
	f.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_mat = ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = """shader_type canvas_item;
uniform float t = 0.0; // 0..1 posición de la luz
uniform float fijo = 0.0;
float az(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void fragment() {
	float x = SCREEN_UV.x + (SCREEN_UV.y - 0.5) * 0.28;
	float d = x - mix(0.18, 0.86, t);
	float luz = exp(-d * d * 260.0) * 1.6 + exp(-max(d, 0.0) * 60.0) * step(0.0, d) * 0.0;
	float estela = smoothstep(0.0, -0.5, d) * 0.55 + smoothstep(0.02, -0.02, d) * 0.25;
	float v = max(luz, estela) * (1.0 - fijo) + fijo;
	vec3 c = mix(vec3(0.86, 0.84, 0.79), vec3(1.0, 0.72, 0.4), clamp(luz, 0.0, 1.0));
	float g = 0.93 + 0.07 * az(floor(SCREEN_UV * vec2(960.0, 540.0)));
	COLOR = vec4(c * v * g, COLOR.a * clamp(v * 1.6, 0.0, 1.0));
}"""
	_mat.shader = sh
	var v := VBoxContainer.new()
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", -10)
	add_child(v)
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var a := Estilo.rotulo("T 3 3", 220, "texto", Color.WHITE)
	var b := Estilo.rotulo("S T U D I O S", 34, "texto_ancha", Color.WHITE)
	for l: Label in [a, b]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.material = _mat
		v.add_child(l)
	Sonido.musica("mus_logo", 0.0, false)


func _process(delta: float) -> void:
	_t += delta
	_mat.set_shader_parameter("t", smoothstep(0.35, 3.3, _t))
	_mat.set_shader_parameter("fijo", smoothstep(2.6, 3.8, _t) * 0.9)
	(get_child(1) as Control).modulate.a = 1.0 - smoothstep(4.7, 5.9, _t)
	if _t > 6.1:
		_fin()


func _unhandled_input(ev: InputEvent) -> void:
	if _t > 0.6 and (ev is InputEventKey or ev is InputEventMouseButton or ev is InputEventJoypadButton) and ev.is_pressed():
		get_viewport().set_input_as_handled()
		_fin()


func _fin() -> void:
	if not _hecho:
		_hecho = true
		set_process(false)
		terminado.emit()
