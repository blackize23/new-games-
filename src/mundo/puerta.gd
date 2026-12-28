class_name Puerta
extends Node3D
## Puerta con bisagra. Origen en la bisagra, a ras de suelo; hoja hacia +X local.

var ancho := 0.95
var alto := 2.05
var abierta := false
var _c: Constructor


static func crear(padre: Node, pos: Vector3, giro: float, mat := "madera_pintada", ancho_ := 0.95, alto_ := 2.05, estilo := "casa") -> Puerta:
	var p := Puerta.new()
	p.ancho = ancho_
	p.alto = alto_
	padre.add_child(p)
	p.position = pos
	p.rotation.y = deg_to_rad(giro)
	p._montar(mat, estilo)
	return p


func _montar(mat: String, estilo: String) -> void:
	_c = Constructor.new(self, 3)
	var w := ancho - 0.02
	var h := alto - 0.015
	_c.caja(mat, Vector3(w * 0.5, h * 0.5, 0), Vector3(w, h, 0.036), Vector3.ZERO, 0.004, true)
	if estilo == "casa" or estilo == "sotano":
		for y: Array in [[0.5, 0.62], [1.42, 0.86]]:
			for s: float in [-1.0, 1.0]:
				# moldura de cuarterón
				var cy: float = y[0]
				var ph: float = y[1]
				for d: Array in [[Vector3(0, ph * 0.5, 0), Vector3(w - 0.24, 0.03, 0.016)], [Vector3(0, -ph * 0.5, 0), Vector3(w - 0.24, 0.03, 0.016)], [Vector3(w * 0.5 - 0.12, 0, 0), Vector3(0.03, ph, 0.016)], [Vector3(-w * 0.5 + 0.12, 0, 0), Vector3(0.03, ph, 0.016)]]:
					_c.caja(mat, Vector3(w * 0.5, cy, s * 0.022) + (d[0] as Vector3), d[1], Vector3.ZERO, 0.006)
	elif estilo == "chapa":
		for i in 5:
			_c.caja(mat, Vector3(w * 0.5, 0.3 + i * 0.38, 0.024), Vector3(w - 0.08, 0.05, 0.012), Vector3.ZERO, 0.005)
	for s: float in [-1.0, 1.0]:
		_c.caja("oxido", Vector3(w - 0.07, 1.02, s * 0.022), Vector3(0.045, 0.17, 0.007), Vector3.ZERO, 0.003)
		_c.cilindro("oxido", Vector3(w - 0.07, 1.05, s * 0.02), Vector3(w - 0.07, 1.05, s * 0.065), 0.009)
		_c.cilindro("oxido", Vector3(w - 0.07, 1.05, s * 0.062), Vector3(w - 0.19, 1.045, s * 0.062), 0.009, 0.007)
	if estilo == "sotano":
		_c.caja("oxido", Vector3(w * 0.5, 1.25, 0.03), Vector3(w * 0.9, 0.05, 0.02), Vector3.ZERO, 0.004)
		_c.cilindro("oxido", Vector3(w - 0.16, 1.25, 0.045), Vector3(w + 0.03, 1.25, 0.045), 0.012)
	_c.entregar()


func pomo() -> Vector3:
	return to_global(Vector3(ancho - 0.1, 1.05, 0))


func mover(grados: float, dur := 1.1, sonido := "puerta_abrir") -> void:
	abierta = absf(grados) > 1.0
	if sonido != "":
		Sonido.sfx(sonido, pomo())
	var base := rotation.y - float(get_meta("ang", 0.0))
	set_meta("ang", deg_to_rad(grados))
	if Pantalla.saltando:
		rotation.y = base + deg_to_rad(grados)
		return
	var tw := create_tween().set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_IN_OUT)
	tw.tween_property(self, "rotation:y", base + deg_to_rad(grados), dur)
	await tw.finished


## Sacudida: alguien golpea desde el otro lado.
func golpe(fuerza := 1.0) -> void:
	Sonido.sfx("puerta_golpe", to_global(Vector3(ancho * 0.5, 1.2, 0)), 2.0 * fuerza, 0.08, 22.0)
	var r := rotation.y
	var tw := create_tween()
	tw.tween_property(self, "rotation:y", r + 0.012 * fuerza, 0.03)
	tw.tween_property(self, "rotation:y", r - 0.006 * fuerza, 0.05)
	tw.tween_property(self, "rotation:y", r, 0.12)
