class_name Casa
extends Nivel
## Capítulo 1. La casa de Joe: salón, cocina, pasillo, cuarto de Ray y el sótano de Tom.
## Planta: x→este, z→sur. Salón x0-6 z0-5 · cocina x6-11 z0-5 · pasillo z5-6.4 · cuarto x7-11 z6.4-10.4 · escalera x4-5.1 z6.4-10.6 · sótano y-2.7

const ALTO := 2.62
const G := 0.16

var tom: Infectado
var p_sotano: Puerta
var p_cuarto: Puerta
var p_calle: Puerta
var tv_luz: OmniLight3D
var tv_mat: ShaderMaterial
var quinque_luz: OmniLight3D
var quinque: Node3D
var radio: Node3D
var tren: Node3D
var maleta: Node3D
var _luces := []
var _parpadeo := 0.0
var reja: Node3D
var sot_luz: OmniLight3D
var sot_bombilla: MeshInstance3D


func construir() -> void:
	preparar(11)
	_arquitectura()
	_atrezo()
	_luz()
	c.entregar()
	particulas_ceniza(260, Vector3(6, 1.4, 5), 0.07, true)
	ceniza.set_script(null)


func limites() -> AABB:
	return AABB(Vector3(-0.1, -3, -0.1), Vector3(11.2, 5.4, 21.6))


func _hueco_marco(x: float, z: float, ancho: float, alto: float, eje_x: bool) -> void:
	## Jambas y dintel de madera alrededor de un paso.
	var g := G + 0.05
	for s: float in [-1.0, 1.0]:
		var p := Vector3(x + s * (ancho * 0.5 + 0.03), alto * 0.5, z) if eje_x else Vector3(x, alto * 0.5, z + s * (ancho * 0.5 + 0.03))
		c.caja("madera_pintada", p, Vector3(0.085, alto, g) if eje_x else Vector3(g, alto, 0.085), Vector3.ZERO, 0.008)
	c.caja("madera_pintada", Vector3(x, alto + 0.035, z), Vector3(ancho + 0.17, 0.09, g) if eje_x else Vector3(g, 0.09, ancho + 0.17), Vector3.ZERO, 0.008)


func _rodapie(a: Vector2, b: Vector2) -> void:
	var m := (a + b) * 0.5
	var l := a.distance_to(b)
	var ex := absf(b.x - a.x) > absf(b.y - a.y)
	c.caja("madera_oscura", Vector3(m.x, 0.055, m.y), Vector3(l, 0.11, 0.022) if ex else Vector3(0.022, 0.11, l), Vector3.ZERO, 0.005, false, 1 if ex else 0)


func _arquitectura() -> void:
	# suelos y techos
	c.suelo("parque", 0, 0, 6, 5, 0)
	c.suelo("baldosa", 6, 0, 11, 5, 0)
	c.suelo("parque", 0, 5, 11, 6.4, 0)
	c.suelo("parque", 7, 6.4, 11, 10.4, 0)
	c.techo("yeso", 0, 0, 11, 5, ALTO)
	c.techo("yeso", 0, 5, 11, 6.4, ALTO)
	c.techo("yeso", 7, 6.4, 11, 10.4, ALTO)
	c.techo("yeso_oscuro", 3.9, 6.4, 5.2, 10.7, ALTO)
	# exteriores
	c.muro("ladrillo", "papel", Vector2(0, 0), Vector2(6, 0), 0, ALTO, G, [[3.0, 1.4, 0.95, 1.3]])
	c.muro("ladrillo", "azulejo", Vector2(6, 0), Vector2(11, 0), 0, ALTO, G, [[2.5, 1.3, 1.1, 1.05]])
	c.muro("ladrillo", "azulejo", Vector2(11, 0), Vector2(11, 5), 0, ALTO, G)
	c.muro("ladrillo", "papel", Vector2(11, 5), Vector2(11, 6.4), 0, ALTO, G)
	c.muro("ladrillo", "papel", Vector2(11, 6.4), Vector2(11, 10.4), 0, ALTO, G, [[2.0, 1.2, 0.95, 1.2]])
	c.muro("ladrillo", "papel", Vector2(11, 10.4), Vector2(7, 10.4), 0, ALTO, G)
	c.muro("ladrillo", "papel", Vector2(0, 5), Vector2(0, 0), 0, ALTO, G)
	c.muro("ladrillo", "papel", Vector2(0, 6.4), Vector2(0, 5), 0, ALTO, G, [[0.7, 1.0, 0.0, 2.08]])
	# tabiques
	c.muro("papel", "azulejo", Vector2(6, 5), Vector2(6, 0), 0, ALTO, G, [[2.4, 1.3, 0.0, 2.15]])
	c.muro("papel", "papel", Vector2(0, 5), Vector2(6, 5), 0, ALTO, G, [[1.9, 1.35, 0.0, 2.15]])
	c.muro("azulejo", "papel", Vector2(6, 5), Vector2(11, 5), 0, ALTO, G)
	c.muro("papel", "yeso_oscuro", Vector2(0, 6.4), Vector2(7, 6.4), 0, ALTO, G, [[4.55, 0.95, 0.0, 2.08]])
	c.muro("papel", "papel", Vector2(7, 6.4), Vector2(11, 6.4), 0, ALTO, G, [[1.2, 0.95, 0.0, 2.08]])
	c.muro("papel", "ladrillo", Vector2(7, 6.4), Vector2(7, 10.4), 0, ALTO, G)
	for h: Array in [[1.9, 5.0, 1.35, 2.15, true], [4.55, 6.4, 0.95, 2.08, true], [8.2, 6.4, 0.95, 2.08, true], [6.0, 2.6, 1.3, 2.15, false], [0.0, 5.7, 1.0, 2.08, false]]:
		_hueco_marco(h[0], h[1], h[2], h[3], h[4])
	for r: Array in [[0.09, 0.1, 5.9, 0.1], [0.1, 0.1, 0.1, 4.9], [0.1, 4.9, 1.15, 4.9], [2.65, 4.9, 5.9, 4.9], [5.9, 3.3, 5.9, 4.9], [5.9, 0.1, 5.9, 1.9], [0.1, 6.3, 4.0, 6.3], [5.1, 6.3, 7.65, 6.3], [8.75, 6.3, 10.9, 6.3], [2.65, 5.1, 10.9, 5.1], [7.1, 6.5, 7.1, 10.3], [10.9, 6.5, 10.9, 10.3], [7.1, 10.3, 10.9, 10.3]]:
		_rodapie(Vector2(r[0], r[1]), Vector2(r[2], r[3]))
	# marcos de ventana + persianas medio caídas
	for v: Array in [[3.0, 0.0, 1.4, 0.95, 1.3], [8.5, 0.0, 1.3, 1.1, 1.05]]:
		var y: float = v[3]
		var al: float = v[4]
		for s: float in [-0.5, 0.0, 0.5]:
			c.caja("madera_pintada", Vector3(v[0] + s * (v[2] - 0.05), y + al * 0.5, 0), Vector3(0.05, al, 0.05), Vector3.ZERO, 0.006)
		for s: float in [0.0, 1.0]:
			c.caja("madera_pintada", Vector3(v[0], y + s * al, 0), Vector3(v[2], 0.05, 0.06), Vector3.ZERO, 0.006, false, 1)
		c.caja("madera_pintada", Vector3(v[0], y - 0.03, 0.12), Vector3(v[2] + 0.16, 0.035, 0.16), Vector3.ZERO, 0.008, false, 1)
		for i in 5:
			c.caja("persiana", Vector3(v[0], y + al - 0.03 - i * 0.052, -0.05), Vector3(v[2] - 0.04, 0.048, 0.012), Vector3(0, 0, 0.006 * i), 0.004)
	c.caja("madera_pintada", Vector3(10.98, 1.55, 8.4), Vector3(0.05, 1.2, 0.05), Vector3.ZERO, 0.006)
	# viga vista y molduras
	c.caja("madera_oscura", Vector3(3, ALTO - 0.07, 2.5), Vector3(6, 0.14, 0.16), Vector3.ZERO, 0.012, false, 1)
	# ---- escalera al sótano: 14 peldaños
	var n := 14
	for i in n:
		var y := -0.193 * (i + 1)
		var z := 6.55 + 0.27 * i
		c.caja("madera_clara", Vector3(4.55, y - 0.02 + 0.193 * 0.0, z + 0.14), Vector3(1.02, 0.045, 0.31), Vector3.ZERO, 0.008, false, 1)
		c.caja("madera_oscura", Vector3(4.55, y - 0.12, z + 0.27), Vector3(1.0, 0.19, 0.02), Vector3.ZERO, 0.003, false, 1)
	var largo := 0.27 * n
	var pend := atan2(0.193 * n, largo)
	c.colision(Vector3(4.55, -0.193 * n * 0.5 - 0.06, 6.42 + largo * 0.5), Vector3(1.05, 0.12, sqrt(largo * largo + pow(0.193 * n, 2)) + 0.12), Vector3(pend, 0, 0))
	c.muro("ladrillo", "yeso_oscuro", Vector2(4.0, 6.4), Vector2(4.0, 10.4), -2.9, ALTO + 2.9, 0.12)
	c.muro("yeso_oscuro", "ladrillo", Vector2(5.1, 6.4), Vector2(5.1, 10.4), -2.9, ALTO + 2.9, 0.12)
	c.muro("hormigon_int", "yeso_oscuro", Vector2(5.2, 10.4), Vector2(3.9, 10.4), -0.55, ALTO + 0.55, 0.12)
	# pasamanos
	c.cilindro("madera_oscura", Vector3(4.12, 0.78, 6.7), Vector3(4.12, -1.85, 10.35), 0.022)
	# ---- sótano x1.4-8 z10.4-15.4
	var s := -2.7
	c.suelo("hormigon_int", 1.4, 10.3, 8, 15.4, s)
	c.techo("hormigon_int", 1.4, 10.4, 8, 15.4, s + 2.3)
	c.muro("hormigon_int", "ladrillo", Vector2(1.4, 10.4), Vector2(8, 10.4), s, 2.3, G, [[3.15, 1.1, 0.0, 2.15]])
	c.muro("ladrillo", "hormigon_int", Vector2(8, 10.4), Vector2(8, 15.4), s, 2.3, G)
	c.muro("ladrillo", "hormigon_int", Vector2(8, 15.4), Vector2(1.4, 15.4), s, 2.3, G, [[1.15, 1.15, 0.0, 2.05], [5.55, 1.15, 0.0, 2.05]])
	_trastero(s)
	c.muro("ladrillo", "hormigon_int", Vector2(1.4, 15.4), Vector2(1.4, 10.4), s, 2.3, G)
	for x: float in [2.6, 4.6, 6.6]:
		c.caja("madera_oscura", Vector3(x, s + 2.2, 12.9), Vector3(0.14, 0.2, 5.0), Vector3.ZERO, 0.012)
	# tubería, caldera y la columna de Tom
	for r: Array in [[Vector3(1.6, s + 1.95, 10.6), Vector3(1.6, s + 1.95, 15.2)], [Vector3(1.6, s + 1.95, 15.2), Vector3(7.8, s + 1.95, 15.2)], [Vector3(7.8, s, 15.2), Vector3(7.8, s + 1.95, 15.2)]]:
		c.cilindro("oxido", r[0], r[1], 0.045)
	c.cilindro("oxido", Vector3(7.3, s, 20.3), Vector3(7.3, s + 1.5, 20.3), 0.36, 0.36, 18)
	c.cilindro("oxido", Vector3(7.3, s + 1.5, 20.3), Vector3(7.3, s + 1.72, 20.3), 0.36, 0.1, 18)
	c.colision(Vector3(7.3, s + 0.8, 20.3), Vector3(0.7, 1.6, 0.7))
	c.caja("hormigon_int", Vector3(4.55, s + 1.15, 14.0), Vector3(0.38, 2.3, 0.38), Vector3.ZERO, 0.02, true)
	# reja improvisada con somier y tablas entre Tom y la escalera
	reja = Node3D.new()
	reja.name = "Reja"
	add_child(reja)
	var r_ := Constructor.new(reja, 12)
	for i in 7:
		if i in [3]:
			continue
		r_.caja("madera_clara", Vector3(1.7 + i * 1.0, s + 1.05, 12.75), Vector3(0.11, 2.1, 0.05), Vector3(0, 0, c.azar.randf_range(-0.03, 0.03)), 0.006)
	for y: float in [0.45, 1.35]:
		r_.caja("madera_clara", Vector3(2.7, s + y, 12.71), Vector3(2.5, 0.13, 0.035), Vector3(0, 0, 0.012), 0.006, false, 1)
		r_.caja("madera_clara", Vector3(6.5, s + y + 0.03, 12.71), Vector3(2.9, 0.13, 0.035), Vector3(0, 0, -0.01), 0.006, false, 1)
	r_.colision(Vector3(2.7, s + 1.0, 12.73), Vector3(2.6, 2.0, 0.12))
	r_.colision(Vector3(6.5, s + 1.0, 12.73), Vector3(2.9, 2.0, 0.12))
	r_.colision(Vector3(4.6, s + 1.0, 12.9), Vector3(1.4, 2.0, 0.1))
	r_.entregar()


## Segunda pieza del sótano: el trastero de lo que Joe no quiere ver. Dos pasos la unen a la de Tom y forman un anillo.
func _trastero(s: float) -> void:
	c.suelo("hormigon_int", 1.4, 15.4, 8, 21.0, s)
	c.techo("hormigon_int", 1.4, 15.4, 8, 21.0, s + 2.3)
	c.muro("ladrillo", "hormigon_int", Vector2(8, 15.4), Vector2(8, 21.0), s, 2.3, G)
	c.muro("ladrillo", "ladrillo", Vector2(8, 21.0), Vector2(1.4, 21.0), s, 2.3, G)
	c.muro("ladrillo", "hormigon_int", Vector2(1.4, 21.0), Vector2(1.4, 15.4), s, 2.3, G)
	for x: float in [2.6, 4.6, 6.6]:
		c.caja("madera_oscura", Vector3(x, s + 2.2, 18.2), Vector3(0.14, 0.2, 5.4), Vector3.ZERO, 0.012)
	c.caja("hormigon_int", Vector3(4.6, s + 1.15, 17.2), Vector3(0.38, 2.3, 0.38), Vector3.ZERO, 0.02, true)
	c.prop("estanteria", Vector3(3.55, s, 18.5), 90, 0.2)
	c.prop("estanteria", Vector3(3.9, s, 18.5), -90, 0.2)
	c.prop("armario", Vector3(5.7, s, 18.4), 90, 0.2)
	c.prop("sillaruedas", Vector3(2.2, s, 20.2), 150, 0.2)
	c.prop("caja_carton", Vector3(5.6, s, 20.5), 15, 0.2)
	c.prop("caja_carton", Vector3(6.2, s, 20.3), -30, 0.2, "caja", 0.8)
	c.prop("sillon", Vector3(3.6, s, 20.3), 165, 0.2)
	c.prop("lampara_pie", Vector3(4.6, s, 20.6), 0, 0.2)
	c.prop("caja_carton", Vector3(7.5, s, 16.4), 70, 0.2)
	# sábanas olvidadas en la cuerda de tender
	c.cable(Vector3(1.5, s + 2.0, 17.0), Vector3(4.5, s + 2.0, 17.0), 0.1, 0.006)
	for x: float in [2.6, 3.7]:
		c.caja("yeso", Vector3(x, s + 1.3, 17.0), Vector3(0.85, 1.35, 0.012), Vector3(0, 0, 0.02), 0.0)


func _atrezo() -> void:
	c.prop("alfombra", Vector3(2.35, 0.004, 2.5), 90, 0, "")
	c.prop("sofa_viejo", Vector3(4.35, 0, 2.5), -90)
	c.prop("sillon", Vector3(3.2, 0, 4.15), 200)
	c.prop("mesa_centro", Vector3(3.15, 0, 2.55), 88)
	c.prop("mueble_tv", Vector3(0.42, 0, 2.5), 90)
	var tv := c.prop("televisor", Vector3(0.46, _alto_de("mueble_tv"), 2.5), 90, 0, "")
	tv_mat = ShaderMaterial.new()
	tv_mat.shader = load("res://assets/shaders/tv.gdshader")
	Atrezo.sustituir(tv, "m_pantalla", tv_mat)
	c.prop("estanteria", Vector3(5.0, 0, 0.3), 0)
	c.prop("lampara_pie", Vector3(0.55, 0, 0.7), 40)
	c.prop("tablones_ventana", Vector3(3.0, 1.6, 0.1), 0, 0, "")
	c.prop("tablones_ventana", Vector3(8.5, 1.62, 0.1), 0, 0, "", 0.93)
	c.prop("tablones_ventana", Vector3(10.9, 1.55, 8.4), -90, 0, "", 0.86)
	c.prop("cortina", Vector3(1.95, 0.2, 0.16), 0, 0, "")
	c.prop("cortina", Vector3(4.05, 0.2, 0.16), 0, 0, "")
	# cocina
	c.prop("cocina_mueble", Vector3(8.4, 0, 0.42), 0)
	c.prop("cocina_gas", Vector3(10.0, 0, 0.42), 0)
	c.prop("nevera", Vector3(10.55, 0, 1.5), -90)
	c.prop("mesa_comedor", Vector3(8.3, 0, 3.0), 0)
	c.prop("silla", Vector3(8.3, 0, 3.85), 176)
	c.prop("silla", Vector3(9.35, 0, 2.7), -65)
	c.prop("silla", Vector3(7.3, 0, 2.3), 60)
	# pasillo
	c.prop("espejo", Vector3(3.2, 1.5, 6.31), 180, 0, "")
	c.prop("caja_carton", Vector3(10.4, 0, 5.75), 20)
	c.prop("caja_carton", Vector3(10.45, 0, 5.4), -35, 0, "", 0.7)
	c.prop("caja_herramientas", Vector3(5.5, 0, 6.08), 90)
	c.prop("martillo", Vector3(5.52, 0.27, 6.05), 0, 0, "", 1.0, Vector3(0, 0.3, PI * 0.5))
	# cuarto de Ray
	c.prop("cama_individual", Vector3(10.1, 0, 9.2), 0)
	c.prop("armario", Vector3(7.5, 0, 9.3), 90)
	c.prop("alfombra", Vector3(8.7, 0.004, 8.3), 0, 0, "", 0.6)
	c.prop("mesa_centro", Vector3(9.0, 0, 10.0), 0, 0, "caja", 0.75)
	# sótano
	c.prop("cama_individual", Vector3(2.6, -2.7, 14.3), 8)
	c.prop("caja_carton", Vector3(6.6, -2.7, 11.0), 12)
	c.prop("caja_carton", Vector3(7.3, -2.7, 11.3), -20, 0, "caja", 1.15)
	c.prop("estanteria", Vector3(7.78, -2.7, 12.0), -90)
	p_sotano = Puerta.crear(self, Vector3(5.025, 0, 6.4), 180, "madera_pintada", 0.95, 2.05, "sotano")
	p_cuarto = Puerta.crear(self, Vector3(7.725, 0, 6.42), 0)
	p_calle = Puerta.crear(self, Vector3(0.0, 0, 5.2), -90, "madera_oscura", 1.0, 2.05)
	radio = c.prop("radio_antigua", Vector3(3.2, _alto_de("mesa_centro"), 2.35), -100, 0, "")
	tren = c.prop("tren_juguete", Vector3(1.95, 0.02, 2.75), 35, 0, "", 1.35)
	quinque = c.prop("quinque", Vector3(8.05, _alto_de("mesa_comedor"), 2.75), 0, 0, "")
	var foto := Foto.material(1)
	var m := c.prop("marco_foto", Vector3(0.4, _alto_de("mueble_tv"), 1.72), 70, 0, "")
	Atrezo.sustituir(m, "m_foto", foto)


static func _alto_de(nombre: String) -> float:
	if not Atrezo.existe(nombre):
		return 0.5
	var n := Atrezo.crear(nombre)
	var a := Atrezo.caja_de(n).end.y
	n.free()
	return a


func _luz() -> void:
	ambiental(Color(0.46, 0.50, 0.56), 0.6)
	entorno.environment.tonemap_exposure = 1.85
	niebla(0.009, Color(0.72, 0.76, 0.82), 22.0, 0.45)
	# luz gris del exterior que entra a cuchillo entre los tablones
	foco(Vector3(4.6, 3.6, -4.2), Vector3(2.4, 0.2, 2.6), Color(0.62, 0.74, 0.92), 42.0, 13.0, 17.0, true, 3.4)
	foco(Vector3(10.0, 3.8, -4.0), Vector3(8.0, 0.1, 2.8), Color(0.62, 0.74, 0.92), 38.0, 13.0, 16.0, true, 3.0)
	foco(Vector3(15.0, 3.4, 7.2), Vector3(9.4, 0.2, 8.7), Color(0.62, 0.74, 0.92), 38.0, 13.0, 16.0, true, 3.0)
	# relleno suave: la luz que rebota en paredes y suelo
	omni(Vector3(2.6, 1.9, 1.5), Color(0.5, 0.6, 0.75), 1.0, 6.0, false, 0.0)
	omni(Vector3(8.6, 1.9, 1.7), Color(0.55, 0.6, 0.7), 0.45, 4.5, false, 0.0)
	omni(Vector3(9.0, 1.8, 8.3), Color(0.5, 0.6, 0.78), 0.9, 5.0, false, 0.0)
	quinque_luz = omni(Vector3(8.05, 1.12, 2.75), Color(1.0, 0.6, 0.27), 2.6, 6.5, true, 0.7)
	_luces.append(quinque_luz)
	tv_luz = omni(Vector3(1.0, 0.95, 2.5), Color(0.55, 0.72, 1.0), 1.7, 5.0, true, 0.8)
	var pas := omni(Vector3(6.4, 2.15, 5.7), Color(1.0, 0.66, 0.36), 0.95, 5.5, true, 0.5)
	_luces.append(pas)
	c.cilindro("negro", Vector3(6.4, ALTO, 5.7), Vector3(6.4, 2.24, 5.7), 0.006)
	var bom := MeshInstance3D.new()
	var esf := SphereMesh.new()
	esf.radius = 0.034
	esf.height = 0.075
	bom.mesh = esf
	bom.material_override = Materiales.emisivo(Color(1.0, 0.62, 0.3), 7.0)
	add_child(bom)
	bom.position = Vector3(6.4, 2.2, 5.7)
	var sot := omni(Vector3(4.9, -0.95, 12.2), Color(1.0, 0.55, 0.25), 1.15, 6.0, true, 0.9)
	_luces.append(sot)
	sot_luz = sot
	var b2 := bom.duplicate() as MeshInstance3D
	sot_bombilla = b2
	add_child(b2)
	b2.position = Vector3(4.9, -0.86, 12.2)
	c.cilindro("negro", Vector3(4.9, -0.4, 12.2), Vector3(4.9, -0.82, 12.2), 0.006)
	foco(Vector3(2.0, -0.55, 15.2), Vector3(4.4, -2.7, 13.4), Color(0.5, 0.64, 0.85), 12.0, 6.0, 30.0, true, 2.5)
	sonda(Vector3(3, 1.3, 2.5), Vector3(6.2, 2.8, 5.2))
	sonda(Vector3(8.5, 1.3, 2.5), Vector3(5.2, 2.8, 5.2))


func _process(delta: float) -> void:
	_parpadeo += delta
	for i in _luces.size():
		var l: OmniLight3D = _luces[i]
		if not l.has_meta("e"):
			l.set_meta("e", l.light_energy)
		l.light_energy = float(l.get_meta("e")) * (0.9 + 0.07 * sin(_parpadeo * 7.3 + i) + 0.05 * sin(_parpadeo * 17.1 + i * 3.0))
	if tv_luz and tv_luz.visible:
		tv_luz.light_energy = 1.2 + randf() * 0.9


## Objetos de la portada sobre la mesa baja.
func bodegon() -> void:
	quinque.position = Vector3(3.3, _alto_de("mesa_centro"), 2.72)
	quinque_luz.position = quinque.position + Vector3(0, 0.3, 0.05)
	tren.position = Vector3(2.95, _alto_de("mesa_centro"), 2.62)
	tren.rotation.y = 0.9
	var m := c.prop("marco_foto", Vector3(2.88, _alto_de("mesa_centro"), 2.36), 62, 0, "")
	Atrezo.sustituir(m, "m_foto", Foto.material(1))
	m.name = "MarcoPortada"


## Devuelve cada cosa a su sitio antes de que empiece la historia.
func recoger_bodegon() -> void:
	quinque.position = Vector3(8.05, _alto_de("mesa_comedor"), 2.75)
	quinque_luz.position = Vector3(8.05, 1.12, 2.75)
	tren.position = Vector3(1.95, 0.02, 2.75)
	tren.rotation.y = deg_to_rad(35)
	var m := find_child("MarcoPortada", true, false)
	if m:
		m.queue_free()


func apagar_tv() -> void:
	tv_mat.set_shader_parameter("encendida", 0.0)
	tv_luz.visible = false
	Sonido.sfx("tv_apagar", Vector3(0.6, 0.9, 2.5))
	Sonido.nivel_ambiente("amb_tv_estatica", 0.0)
