class_name Calle
extends Nivel
## Capítulo 2. La calle, la plaza, la tienda y el callejón. El avance va hacia +X; el norte es −Z.
## A: calle x0–30 · plaza x30–54 z±16 · C: calle x54–80 · tienda x62–72 z−16…−6 · callejón z−19.6…−16 → x88–92 → fondo z−48…−37

const CIELO := Color(0.62, 0.68, 0.78)

var persiana: Node3D
var p_trasera: Puerta
var p_refugio: Puerta
var cruz_luz: OmniLight3D
var valla_paso: Node3D
var _t := 0.0


func limites() -> AABB:
	return AABB(Vector3(-1, -1, -49), Vector3(94, 4, 66))


func construir() -> void:
	preparar(23)
	_suelos()
	_edificios()
	_tienda()
	_callejon()
	_objetos()
	_luz()
	c.entregar()
	particulas_ceniza(1100, Vector3(15, 6, 15), 0.45)
	navegacion(limites(), 0.2)


func _suelos() -> void:
	c.trozo("suelo_a")
	c.suelo("asfalto", -8, -3.6, 30, 3.6, 0, false, 4)
	c.suelo("asfalto", 54, -3.6, 88, 3.6, 0, false, 4)
	c.trozo("suelo_plaza")
	c.suelo("acera", 30, -16, 54, 16, 0.0, false, 4)
	c.suelo("asfalto", 30, -3.2, 54, 3.2, 0.004, false, 3)
	for r: Array in [[-8.0, 30.0], [54.0, 88.0]]:
		c.trozo("acera_%d" % int(r[0]))
		for s: float in [-1.0, 1.0]:
			var zc := s * 4.85
			c.caja("acera", Vector3((r[0] + r[1]) * 0.5, 0.06, zc), Vector3(r[1] - r[0], 0.12, 2.5), Vector3.ZERO, 0.02)
			var x: float = r[0]
			while x < r[1]:
				c.caja("hormigon", Vector3(x + 0.5, 0.065, s * 3.62), Vector3(0.99, 0.14, 0.16), Vector3(0, c.azar.randf_range(-0.01, 0.01), 0), 0.02)
				x += 1.0
	c.colision(Vector3(40, -0.25, 0), Vector3(110, 0.5, 34))
	c.colision(Vector3(75, -0.25, -30), Vector3(40, 0.5, 40))
	for r: Array in [[-8.0, 30.0], [54.0, 88.0]]:
		for s: float in [-1.0, 1.0]:
			c.colision(Vector3((r[0] + r[1]) * 0.5, 0.06, s * 4.9), Vector3(r[1] - r[0], 0.12, 2.5))
			# rampa invisible en el bordillo: se sube sin tropezar
			c.colision(Vector3((r[0] + r[1]) * 0.5, 0.01, s * 3.4), Vector3(r[1] - r[0], 0.1, 0.7), Vector3(-s * 0.2, 0, 0))


func _edificios() -> void:
	var N := "s"  # la acera norte mira al sur
	c.trozo("n1")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(-8, 0, -6), N), 12, {"plantas": 4, "mat": "fachada_b", "bajo": [{"tipo": "portal", "x": 3.0, "w": 1.5}, {"tipo": "persiana", "x": 8.0, "w": 3.2, "texto": "ZAPATERÍA"}]})
	c.trozo("n2")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(4, 0, -6), N), 11, {"plantas": 3, "mat": "fachada", "bajo": [{"tipo": "escaparate", "x": 3.0, "w": 3.4, "texto": "BAR  ESPERAN A"}, {"tipo": "portal", "x": 8.2, "w": 1.4}]})
	Ciudad.toldo(c, Vector3(7.0, 3.0, -5.8), 4.2)
	c.trozo("n3")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(15, 0, -6), N), 15, {"plantas": 4, "mat": "ladrillo", "bajo": [{"tipo": "persiana", "x": 3.0, "w": 3.0}, {"tipo": "portal", "x": 7.4, "w": 1.6}, {"tipo": "persiana", "x": 11.6, "w": 3.6, "texto": "LOTERÍA"}]})
	c.trozo("s1")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(6, 0, 6), "n"), 14, {"plantas": 3, "mat": "ladrillo", "bajo": [{"tipo": "portal", "x": 4.6, "w": 1.2, "h": 2.2}, {"tipo": "persiana", "x": 10.0, "w": 3.0}]})
	c.trozo("s2")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(17, 0, 6), "n"), 11, {"plantas": 4, "mat": "fachada", "bajo": [{"tipo": "persiana", "x": 3.2, "w": 3.4, "texto": "FERRETERÍA"}, {"tipo": "portal", "x": 8.0, "w": 1.5}]})
	c.trozo("s3")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(30, 0, 6), "n"), 13, {"plantas": 3, "mat": "fachada_b", "bajo": [{"tipo": "portal", "x": 3.0, "w": 1.5}, {"tipo": "escaparate", "x": 8.6, "w": 3.6, "texto": "PELUQUERÍA"}]})
	# plaza
	c.trozo("p_o1")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(30, 0, -6), "e"), 10, {"plantas": 3, "mat": "ladrillo", "bajo": [{"tipo": "persiana", "x": 5.0, "w": 3.2}], "cierra": false})
	Ciudad.bloque(c, Ciudad.hacia(Vector3(30, 0, 16), "e"), 10, {"plantas": 3, "mat": "fachada_b", "bajo": [{"tipo": "portal", "x": 5.0, "w": 1.6}], "cierra": false})
	c.trozo("p_n")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(30, 0, -16), N), 12, {"plantas": 4, "mat": "fachada", "bajo": [{"tipo": "persiana", "x": 3.0, "w": 3.0}, {"tipo": "escaparate", "x": 8.0, "w": 3.6, "texto": "FARMACIA", "color": Color(0.35, 0.8, 0.5)}]})
	Ciudad.bloque(c, Ciudad.hacia(Vector3(42, 0, -16), N), 12, {"plantas": 3, "mat": "fachada_b", "bajo": [{"tipo": "portal", "x": 3.0, "w": 1.6}, {"tipo": "persiana", "x": 8.0, "w": 3.4}]})
	c.trozo("p_s")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(42, 0, 16), "n"), 12, {"plantas": 4, "mat": "fachada_b", "bajo": [{"tipo": "persiana", "x": 3.0, "w": 3.0}, {"tipo": "portal", "x": 8.0, "w": 1.6}]})
	Ciudad.bloque(c, Ciudad.hacia(Vector3(54, 0, 16), "n"), 12, {"plantas": 3, "mat": "ladrillo", "bajo": [{"tipo": "escaparate", "x": 5.0, "w": 4.0, "texto": "MERCERÍA"}]})
	c.trozo("p_e")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(54, 0, -16), "o"), 10, {"plantas": 4, "mat": "fachada", "bajo": [{"tipo": "portal", "x": 5.0, "w": 1.6}], "cierra": false})
	Ciudad.bloque(c, Ciudad.hacia(Vector3(54, 0, 6), "o"), 10, {"plantas": 3, "mat": "fachada_b", "bajo": [{"tipo": "persiana", "x": 5.0, "w": 3.4}], "cierra": false})
	# segunda calle
	c.trozo("n4")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(54, 0, -6), N), 8, {"plantas": 3, "mat": "ladrillo", "bajo": [{"tipo": "portal", "x": 4.0, "w": 1.6}]})
	Ciudad.bloque(c, Ciudad.hacia(Vector3(62, 0, -6), N), 10, {"plantas": 3, "mat": "fachada", "fondo": 0.4, "bajo": [{"tipo": "hueco", "x": 4.6, "w": 1.9, "h": 2.4}, {"tipo": "escaparate", "x": 8.0, "w": 2.6, "texto": ""}]})
	Ciudad.rotulo(c, "ULTRAMARINOS", Vector3(66.6, 3.1, -5.78), 5.4, Color(0.8, 0.72, 0.55))
	Ciudad.toldo(c, Vector3(70, 2.95, -5.8), 3.4)
	Ciudad.bloque(c, Ciudad.hacia(Vector3(72, 0, -6), N), 12, {"plantas": 4, "mat": "fachada_b", "bajo": [{"tipo": "persiana", "x": 3.0, "w": 3.2}, {"tipo": "portal", "x": 8.0, "w": 1.6}]})
	c.trozo("s4")
	Ciudad.bloque(c, Ciudad.hacia(Vector3(66, 0, 6), "n"), 12, {"plantas": 4, "mat": "fachada", "bajo": [{"tipo": "persiana", "x": 3.0, "w": 3.0, "texto": "FOTOGRAFÍA"}, {"tipo": "portal", "x": 8.0, "w": 1.6}]})
	Ciudad.bloque(c, Ciudad.hacia(Vector3(80, 0, 6), "n"), 14, {"plantas": 3, "mat": "ladrillo", "bajo": [{"tipo": "portal", "x": 5.0, "w": 1.6}]})
	# tajos de ciudad al fondo de cada calle
	c.trozo("fondo")
	for f: Array in [[-24.0, 0.0, "e", 18.0, 5], [104.0, 0.0, "o", 18.0, 5]]:
		Ciudad.bloque(c, Ciudad.hacia(Vector3(f[0], 0, 9.0 if f[2] == "e" else -9.0), f[2]), f[3], {"plantas": f[4], "mat": "fachada_b"})
	for i in 7:
		c.cable(Vector3(3 + i * 4.1, 9.0 + (i % 3), -6), Vector3(5 + i * 3.7, 8.0 + (i % 2) * 2.0, 6), 0.9)
	for i in 5:
		c.cable(Vector3(56 + i * 5.0, 9.4 + (i % 2), -6), Vector3(58 + i * 4.4, 8.6 + (i % 3), 6), 0.8)
	c.cable(Vector3(32, 9.5, -16), Vector3(50, 10.5, 16), 2.4)
	c.cable(Vector3(52, 10, -16), Vector3(34, 9.0, 16), 2.2)


func _tienda() -> void:
	c.trozo("tienda")
	c.suelo("baldosa", 62, -16, 72, -6, 0.02, true)
	c.techo("yeso", 62, -16, 72, -6, 3.1)
	c.muro("yeso_oscuro", "azulejo", Vector2(62.1, -16), Vector2(62.1, -6), 0, 3.1, 0.2)
	c.muro("yeso_oscuro", "azulejo", Vector2(71.9, -6), Vector2(71.9, -16), 0, 3.1, 0.2)
	c.muro("ladrillo", "azulejo", Vector2(62, -16), Vector2(72, -16), 0, 3.1, 0.25, [[7.6, 1.0, 0.0, 2.1]])
	for z: float in [-9.0, -12.5]:
		c.caja("metal_pintado", Vector3(67, 3.02, z), Vector3(9.6, 0.16, 0.12), Vector3.ZERO, 0.01)
	# cinco góndolas y el mostrador
	for e: Array in [[63.6, -9.2, 90.0], [63.6, -10.5, 90.0], [65.6, -10.1, 90.0], [65.6, -11.4, 88.0], [67.7, -9.9, 94.0], [62.55, -13.6, 90.0]]:
		c.prop("estante_tienda", Vector3(e[0], 0.02, e[1]), e[2], 0.2)
	c.prop("estante_tienda", Vector3(68.6, 0.02, -12.3), 0, 0.2, "caja", 1.0)
	c.prop("mostrador_tienda", Vector3(70.4, 0.02, -8.3), 90, 0.2)
	c.prop("caja_carton", Vector3(63.0, 0.02, -15.3), 15, 0.2)
	c.prop("caja_carton", Vector3(63.9, 0.02, -15.4), -30, 0.2, "caja", 0.8)
	c.prop("carrito_compra", Vector3(64.5, 0.02, -7.6), 130, 0.2)
	c.prop("lata", Vector3(66.6, 0.05, -12.6), 0, 0.2, "", 1.0, Vector3(PI * 0.5, 0.6, 0))
	c.prop("escombros_1", Vector3(71.0, 0.02, -15.1), 30, 0.3)
	# persiana metálica de la entrada: una hoja que sube
	persiana = Node3D.new()
	add_child(persiana)
	persiana.position = Vector3(66.6, 0.55, -6.0)
	var pc := Constructor.new(persiana, 5)
	for i in 17:
		pc.caja("metal_pintado", Vector3(0, 0.07 + i * 0.14, 0), Vector3(1.86, 0.126, 0.03), Vector3(0.12, 0, 0), 0.0)
	pc.colision(Vector3(0, 1.2, 0), Vector3(1.9, 2.4, 0.12))
	pc.entregar()
	p_trasera = Puerta.crear(self, Vector3(69.1, 0.02, -16.0), 0, "metal_pintado", 1.0, 2.08, "chapa")


func _callejon() -> void:
	var y := 7.5
	c.trozo("callejon")
	c.suelo("asfalto", 56, -19.8, 92, -16, 0.003, false, 2)
	c.suelo("asfalto", 88, -42, 92, -19.8, 0.003, false, 2)
	c.suelo("asfalto", 70, -49, 88, -37, 0.003, false, 2)
	# norte y sur del callejón
	c.muro("ladrillo", "ladrillo", Vector2(54, -16), Vector2(62, -16), 0, y, 0.3)
	c.muro("ladrillo", "ladrillo", Vector2(62, -16.02), Vector2(72, -16.02), 3.1, y - 3.1, 0.3, [], false)
	c.muro("ladrillo", "ladrillo", Vector2(72, -16), Vector2(92.2, -16), 0, y, 0.3)
	c.muro("fachada_b", "fachada_b", Vector2(54, -19.8), Vector2(88, -19.8), 0, y, 0.3)
	c.muro("ladrillo", "ladrillo", Vector2(92, -42), Vector2(92, -16), 0, y, 0.3)
	c.muro("ladrillo", "ladrillo", Vector2(88, -37), Vector2(88, -19.8), 0, y, 0.3)
	c.muro("ladrillo", "ladrillo", Vector2(92, -42), Vector2(80, -42), 0, y, 0.3)
	c.muro("ladrillo", "ladrillo", Vector2(80, -49), Vector2(80, -42), 0, y, 0.3)
	c.muro("hormigon", "hormigon", Vector2(70, -49), Vector2(80, -49), 0, y + 2, 0.4)
	c.muro("fachada", "ladrillo", Vector2(70, -37), Vector2(88, -37), 0, y, 0.3)
	c.muro("hormigon", "hormigon", Vector2(70, -49), Vector2(70, -37), 0, y + 2, 0.4, [[5.5, 1.1, 0.0, 2.15]])
	c.muro("ladrillo", "ladrillo", Vector2(56, -19.8), Vector2(56, -16), 0, 4.0, 0.3)
	# escaleras de incendio, tuberías y ventanas ciegas
	for x: float in [74.0, 82.0]:
		c.caja("hierro", Vector3(x, 3.6, -19.3), Vector3(2.6, 0.06, 0.95), Vector3.ZERO, 0.0)
		for i in 14:
			c.caja("hierro", Vector3(x - 1.25 + i * 0.19, 4.1, -18.84), Vector3(0.018, 1.0, 0.018), Vector3.ZERO, 0.0)
		c.caja("hierro", Vector3(x, 4.6, -18.84), Vector3(2.6, 0.035, 0.035), Vector3.ZERO, 0.0)
	for r: Array in [[Vector3(60, 2.7, -16.25), Vector3(87, 2.9, -16.25)], [Vector3(88.25, 0, -30), Vector3(88.25, 7, -30)], [Vector3(79.7, 0, -46), Vector3(79.7, 7, -46)]]:
		c.cilindro("oxido", r[0], r[1], 0.06, -1.0, 8)
	for i in 6:
		c.cable(Vector3(60 + i * 5.0, 6.5, -16), Vector3(62 + i * 5.2, 6.0, -19.8), 0.5)
	p_refugio = Puerta.crear(self, Vector3(70.0, 0.0, -42.95), -90, "oxido", 1.1, 2.12, "chapa")


func _objetos() -> void:
	var Z := 0.75
	# calle A
	c.prop("coche_furgoneta", Vector3(-3.6, 0, -0.6), 74, Z)
	c.prop("escombros_3", Vector3(-3.2, 0, 3.2), 20, Z)
	c.prop("escombros_2", Vector3(-2.8, 0, -4.4), 70, Z)
	c.prop("coche_sedan", Vector3(9.5, 0, -2.3), 92, Z)
	c.prop("coche_sedan", Vector3(18.0, 0, 1.4), 118, Z)
	c.prop("contenedor_basura", Vector3(13.2, 0.12, 5.0), 178, Z)
	c.prop("bolsas_basura", Vector3(14.9, 0.12, 5.2), 40, Z)
	c.prop("farola", Vector3(6.0, 0.12, -4.0), 0, Z)
	c.prop("farola", Vector3(22.0, 0.12, 4.0), 180, Z)
	c.prop("cabina_telefono", Vector3(20.6, 0.12, -5.1), 0, Z)
	c.prop("escombros_2", Vector3(25.6, 0, -3.2), 10, Z)
	c.prop("semaforo", Vector3(29.0, 0.12, -4.0), 70, Z)
	c.prop("valla_obra", Vector3(24.2, 0, 2.6), 78, Z)
	for z: Array in [[4.2, 0.6, 20.0], [4.6, 0.9, -40.0], [11.6, 1.8, 80.0], [12.1, -0.2, 130.0], [15.4, -1.1, 10.0], [16.0, -1.4, 55.0], [21.6, -0.6, 200.0], [26.0, 1.4, 90.0]]:
		c.prop("zapato_suelto", Vector3(z[0], 0.0, z[1]), z[2], 0.5, "")
	# plaza: árbol, bancos, coches cruzados
	c.prop("arbol_muerto", Vector3(41.6, 0, -7.6), 30, Z, "")
	c.colision(Vector3(41.6, 1.2, -7.6), Vector3(0.5, 2.4, 0.5))
	c.prop("arbol_muerto", Vector3(44.0, 0, 9.0), 200, Z, "", 0.9)
	c.colision(Vector3(44.0, 1.2, 9.0), Vector3(0.5, 2.4, 0.5))
	for b: Array in [[39.2, -8.4, 80.0], [44.2, -6.6, -95.0], [41.4, 9.8, 85.0], [47.0, 8.0, -80.0]]:
		c.prop("banco_calle", Vector3(b[0], 0, b[1]), b[2], Z)
	c.prop("coche_sedan", Vector3(37.0, 0, 1.6), 28, Z)
	c.prop("coche_furgoneta", Vector3(45.6, 0, -2.6), 104, Z)
	c.prop("coche_sedan", Vector3(48.6, 0, 3.9), 170, Z)
	c.prop("escombros_3", Vector3(33.4, 0, -10.0), 40, Z)
	c.prop("escombros_2", Vector3(50.6, 0, -11.0), 0, Z)
	c.prop("carrito_compra", Vector3(35.4, 0, 6.2), 20, Z)
	c.prop("farola", Vector3(34.0, 0, -4.4), 0, Z)
	c.prop("farola", Vector3(50.0, 0, 5.0), 180, Z)
	c.prop("contenedor_basura", Vector3(33.0, 0, 9.6), 90, Z)
	c.prop("sillaruedas", Vector3(39.4, 0, 4.4), 130, Z)
	# barricada a la salida de la plaza, con un paso cerrado por una valla
	c.prop("coche_sedan", Vector3(54.8, 0, -3.2), 6, Z)
	c.prop("contenedor_basura", Vector3(54.4, 0, 2.75), 92, Z)
	c.prop("contenedor_basura", Vector3(54.6, 0.12, 4.6), 84, Z)
	c.prop("escombros_2", Vector3(54.7, 0.1, -5.6), 90, Z)
	c.colision(Vector3(54.5, 1.0, -4.6), Vector3(1.2, 2.0, 3.2))
	c.colision(Vector3(54.5, 1.0, 4.0), Vector3(1.0, 2.0, 4.2))
	valla_paso = c.prop("valla_obra", Vector3(54.5, 0, 0.55), 90, Z, "")
	# calle C
	c.prop("coche_sedan", Vector3(60.5, 0, 1.8), 84, Z)
	c.prop("escombros_1", Vector3(58.0, 0.1, -4.6), 0, Z)
	c.prop("coche_furgoneta", Vector3(78.2, 0, 1.4), 12, Z)
	c.prop("escombros_3", Vector3(78.0, 0, -2.6), 80, Z)
	c.prop("escombros_3", Vector3(79.0, 0.1, 4.9), 200, Z)
	c.colision(Vector3(79.4, 1.5, 0), Vector3(1.0, 3.0, 12.0))
	c.prop("farola", Vector3(63.0, 0.12, 4.1), 180, Z)
	c.prop("bolsas_basura", Vector3(74.0, 0.12, -5.0), 0, Z)
	# callejón
	c.prop("contenedor_basura", Vector3(74.2, 0, -17.0), 2, Z)
	c.prop("bolsas_basura", Vector3(79.2, 0, -19.0), 190, Z)
	c.prop("contenedor_basura", Vector3(83.6, 0, -18.9), 184, Z)
	c.prop("caja_carton", Vector3(86.4, 0, -16.8), 24, Z)
	c.prop("contenedor_basura", Vector3(88.9, 0, -25.4), 92, Z)
	c.prop("bolsas_basura", Vector3(91.0, 0, -31.0), 90, Z)
	c.prop("escombros_1", Vector3(88.8, 0, -35.5), 10, Z)
	c.prop("contenedor_basura", Vector3(77.6, 0, -47.9), 180, Z)
	c.prop("bolsas_basura", Vector3(75.4, 0, -47.8), 0, Z)
	c.prop("escombros_2", Vector3(72.0, 0, -47.4), 45, Z)
	c.prop("escombros_1", Vector3(82.8, 0, -41.0), 20, Z)


func _luz() -> void:
	cielo_costra()
	ambiental(Color(0.50, 0.56, 0.66), 0.85)
	entorno.environment.tonemap_exposure = 2.5
	niebla(0.013, Color(0.66, 0.70, 0.77), 90.0, 0.25)
	luz_cielo(CIELO, 0.95)
	# cruz de farmacia que aún parpadea: el único verde de la ciudad
	var cruz := MeshInstance3D.new()
	cruz.mesh = BoxMesh.new()
	(cruz.mesh as BoxMesh).size = Vector3(0.9, 0.26, 0.12)
	cruz.material_override = Materiales.emisivo(Color(0.2, 1.0, 0.45), 3.0)
	add_child(cruz)
	cruz.position = Vector3(41.4, 3.7, -15.1)
	var cr2 := cruz.duplicate()
	add_child(cr2)
	cr2.position = cruz.position
	cr2.rotation.z = PI * 0.5
	cruz_luz = omni(Vector3(41.4, 3.6, -14.4), Color(0.25, 1.0, 0.5), 2.2, 9.0, false, 1.6)
	cruz_luz.set_meta("mat", cruz.material_override)
	# tienda: polvo de luz por la persiana y un fluorescente agónico
	omni(Vector3(66.8, 2.2, -8.4), Color(0.55, 0.64, 0.78), 0.9, 6.5, false, 0.2)
	omni(Vector3(67.0, 2.0, -13.4), Color(0.5, 0.58, 0.72), 0.7, 6.0, false, 0.2)
	foco(Vector3(66.6, 3.4, -2.6), Vector3(66.8, 0, -8.6), Color(0.72, 0.8, 0.94), 16.0, 11.0, 24.0, true, 2.4)
	# callejón
	omni(Vector3(76.0, 5.0, -18.0), Color(0.55, 0.62, 0.76), 1.1, 11.0, false, 0.5)
	omni(Vector3(90.0, 5.0, -28.0), Color(0.55, 0.62, 0.76), 1.1, 11.0, false, 0.5)
	omni(Vector3(76.0, 5.0, -43.0), Color(0.62, 0.66, 0.76), 1.7, 12.0, true, 0.6)
	sonda(Vector3(67, 1.6, -11), Vector3(10, 3.4, 10))


func _process(delta: float) -> void:
	super(delta)
	_t += delta
	if cruz_luz:
		var si := fmod(_t, 5.3) < 3.1 and not (fmod(_t * 7.3, 1.0) < 0.12)
		cruz_luz.light_energy = 2.2 if si else 0.05
		(cruz_luz.get_meta("mat") as StandardMaterial3D).emission_energy_multiplier = 3.0 if si else 0.08
