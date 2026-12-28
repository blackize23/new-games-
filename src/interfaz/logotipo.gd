class_name Logotipo
extends Control
## El logotipo del juego: AUSENCIA con la E que falta. La letra está hecha de ceniza y nunca termina de quedarse.
## `aparicion` 0..1 dibuja las letras; `hueco` 0..1 deshace la E.

const LETRAS := "AUSENCIA"
const HUECO := 3

var tam := 150
var aparicion := 1.0
var hueco := 0.0
var con_subtitulo := true
var color := Estilo.TINTA
var _t := 0.0
var _motas: Array = []
var _az := RandomNumberGenerator.new()


func _init(tam_ := 150) -> void:
	tam = tam_
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_az.seed = 9
	for i in 150:
		_motas.append([_az.randf(), _az.randf(), _az.randf(), _az.randf()])


## Reproduce la revelación completa: letras, y después la E que se va.
func revelar(entra := 3.0, espera := 1.6, deshace := 4.5) -> void:
	aparicion = 0.0
	hueco = 0.0
	var tw := create_tween()
	tw.tween_property(self, "aparicion", 1.0, entra).set_trans(Tween.TRANS_SINE)
	tw.tween_interval(espera)
	tw.tween_property(self, "hueco", 1.0, deshace).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)


func ancho() -> float:
	var f := Estilo.fuente("texto")
	var w := 0.0
	for c in LETRAS:
		w += f.get_string_size(c, HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x + tam * 0.16
	return w - tam * 0.16


func _process(delta: float) -> void:
	_t += delta
	queue_redraw()


func _draw() -> void:
	var f := Estilo.fuente("texto")
	var x := size.x * 0.5 - ancho() * 0.5
	var y := size.y * 0.5 + tam * 0.3
	for i in LETRAS.length():
		var c := LETRAS[i]
		var w := f.get_string_size(c, HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x
		var k := clampf(aparicion * 2.2 - float((i * 5) % 8) / 8.0 * 1.2, 0.0, 1.0)
		k = k * k * (3.0 - 2.0 * k)
		var col := color
		if i == HUECO:
			var temblor := 0.05 + 0.04 * sin(_t * 1.3) + 0.03 * sin(_t * 3.7)
			col.a = k * lerpf(1.0, maxf(0.0, temblor), hueco)
			_ceniza(x, y, w, k)
		else:
			col.a = k
		draw_string(f, Vector2(x, y + (1.0 - k) * 7.0), c, HORIZONTAL_ALIGNMENT_LEFT, -1, tam, col)
		x += w + tam * 0.16
	if con_subtitulo:
		var fs := Estilo.fuente("texto_ancha")
		var s := Textos.t("subtitulo")
		var ts := int(tam * 0.19)
		var an := fs.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, ts).x
		var cs := Estilo.BRASA
		cs.a = clampf(aparicion * 3.0 - 2.0, 0.0, 1.0) * 0.85
		draw_string(fs, Vector2(size.x * 0.5 - an * 0.5 + 3, y + tam * 0.55), s, HORIZONTAL_ALIGNMENT_LEFT, -1, ts, cs)


## Motas que se desprenden de la E y suben.
func _ceniza(x: float, y: float, w: float, k: float) -> void:
	if hueco <= 0.01:
		return
	for m: Array in _motas:
		var vida := fmod(_t * (0.05 + 0.09 * float(m[2])) + float(m[3]), 1.0)
		var px := x + float(m[0]) * w + sin(_t * 0.7 + float(m[3]) * 20.0) * tam * 0.05 + vida * vida * tam * 0.55
		var py := y - float(m[1]) * tam * 0.64 - vida * tam * (0.35 + 0.6 * float(m[2]))
		var a := sin(vida * PI) * hueco * k * (0.25 + 0.5 * float(m[2]))
		var r := tam * (0.004 + 0.007 * float(m[0]))
		var cc := color.lerp(Estilo.BRASA, 0.55 if float(m[1]) > 0.8 else 0.0)
		cc.a = a
		draw_circle(Vector2(px, py), r, cc)
