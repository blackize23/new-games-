class_name Onda
extends Control
## Única barra del HUD: una línea que respira. Plana cuando Joe está en calma; escritura nerviosa cuando calla demasiado.

var culpa := 0.0
var mano := 0.0
var _t := 0.0


func _process(delta: float) -> void:
	_t += delta * (1.0 + culpa * 5.0)
	queue_redraw()


func _draw() -> void:
	var w := size.x
	var pts := PackedVector2Array()
	var n := 90
	for i in n + 1:
		var x := float(i) / n
		var env := sin(x * PI)
		var a := culpa * culpa * 20.0 + 0.5
		var y := (sin(x * 34.0 + _t * 3.1) * 0.5 + sin(x * 71.0 - _t * 5.3) * 0.35 + sin(x * 143.0 + _t * 9.0) * 0.25 * culpa) * a * env
		pts.append(Vector2(x * w, size.y * 0.5 + y))
	var c := Estilo.TINTA.lerp(Estilo.SANGRE, smoothstep(0.45, 0.9, culpa)).lerp(Estilo.BRASA, mano)
	c.a = 0.35 + 0.5 * culpa + 0.3 * mano
	draw_polyline(pts, Color(0, 0, 0, c.a * 0.6), 4.0, true)
	draw_polyline(pts, c, 1.6, true)
