class_name Ciudad
## Piezas de barrio español: bloques con balcones y persianas, bajos comerciales, rótulos, cables y toldos.

const BAJO := 3.7
const PLANTA := 3.0


## Bloque de viviendas. `t`: origen en la esquina izquierda de la fachada mirando hacia la calle (+Z local).
## o: {plantas, mat, balcones, bajo:[{tipo:"persiana"|"portal"|"escaparate"|"muro"|"hueco", x, w, h, texto}], fondo, zocalo}
static func bloque(c: Constructor, t: Transform3D, ancho: float, o := {}) -> void:
	var ant := c.origen
	c.origen = ant * t
	var mat: String = o.get("mat", "fachada")
	var plantas: int = o.get("plantas", 3)
	var az := c.azar
	var bajos: Array = o.get("bajo", [])
	var huecos := []
	for b: Dictionary in bajos:
		huecos.append([b["x"], b["w"], 0.0 if b["tipo"] != "escaparate" else 0.55, b.get("h", 2.5) - (0.0 if b["tipo"] != "escaparate" else 0.55)])
	c.muro("yeso_oscuro", o.get("zocalo", mat), Vector2(0, 0), Vector2(ancho, 0), 0, BAJO, 0.3, huecos)
	c.caja("hormigon", Vector3(ancho * 0.5, BAJO - 0.06, 0.2), Vector3(ancho, 0.2, 0.16), Vector3.ZERO, 0.02)
	for b: Dictionary in bajos:
		_bajo(c, b)
	var n := maxi(1, roundi(ancho / 2.7))
	var sep := ancho / n
	var balcones: bool = o.get("balcones", true)
	for p in plantas:
		var y := BAJO + p * PLANTA
		var hs := []
		for i in n:
			var bal := balcones and (i + p) % 2 == 0
			hs.append([sep * (i + 0.5), 1.15 if bal else 1.05, 0.02 if bal else 0.85, 2.25 if bal else 1.35])
		c.muro("yeso_oscuro", mat, Vector2(0, 0), Vector2(ancho, 0), y, PLANTA, 0.3, hs, false)
		c.caja("hormigon", Vector3(ancho * 0.5, y + PLANTA - 0.05, 0.17), Vector3(ancho, 0.09, 0.07), Vector3.ZERO, 0.015)
		for h: Array in hs:
			_ventana(c, h[0], y + float(h[2]), h[1], h[3], h[2] < 0.1, az)
	var arriba := BAJO + plantas * PLANTA
	c.caja("hormigon", Vector3(ancho * 0.5, arriba + 0.12, 0.1), Vector3(ancho + 0.1, 0.24, 0.55), Vector3.ZERO, 0.03)
	c.muro(mat, mat, Vector2(0, -0.1), Vector2(ancho, -0.1), arriba + 0.2, 0.8, 0.2, [], false)
	# medianeras ciegas para que el bloque tenga cuerpo
	var fondo: float = o.get("fondo", 5.0)
	c.muro("ladrillo", "ladrillo", Vector2(0, -fondo), Vector2(0, 0.0), 0, arriba + 0.6, 0.2, [], bajos.is_empty() or o.get("cierra", true))
	c.muro("ladrillo", "ladrillo", Vector2(ancho, 0.0), Vector2(ancho, -fondo), 0, arriba + 0.6, 0.2, [], bajos.is_empty() or o.get("cierra", true))
	# bajantes y aparatos de aire
	c.cilindro("oxido", Vector3(0.25, 0.1, 0.22), Vector3(0.25, arriba, 0.22), 0.045, 0.045, 7)
	for k in int(ancho / 5.0):
		var x := az.randf_range(1.0, ancho - 1.0)
		var y := BAJO + az.randi_range(0, maxi(plantas - 1, 0)) * PLANTA + 0.45
		c.caja("metal_pintado", Vector3(x, y, 0.36), Vector3(0.78, 0.55, 0.3), Vector3(0, 0, az.randf_range(-0.05, 0.05)), 0.02)
		c.cilindro("negro", Vector3(x + 0.12, y, 0.51), Vector3(x + 0.12, y, 0.52), 0.2, 0.2, 14)
	c.origen = ant


static func _ventana(c: Constructor, x: float, y: float, w: float, h: float, balcon: bool, az: RandomNumberGenerator) -> void:
	# fondo oscuro, marco, persiana a medio caer y su cajón
	c.quad("negro", Vector3(x - w * 0.5, y + h, -0.12), Vector3(x + w * 0.5, y + h, -0.12), Vector3(x + w * 0.5, y, -0.12), Vector3(x - w * 0.5, y, -0.12))
	for s: float in [-0.5, 0.0, 0.5]:
		c.caja("madera_pintada", Vector3(x + s * (w - 0.05), y + h * 0.5, -0.09), Vector3(0.055, h, 0.05), Vector3.ZERO, 0.0)
	c.caja("madera_pintada", Vector3(x, y + 0.03, -0.09), Vector3(w, 0.06, 0.05), Vector3.ZERO, 0.0)
	var baja := az.randf()
	var tramo := h * (1.0 if baja < 0.35 else az.randf_range(0.15, 0.85))
	var torcida := az.randf_range(-0.07, 0.07) if az.randf() < 0.22 else 0.0
	var lamas := maxi(2, int(tramo / 0.16))
	for i in lamas:
		c.caja("persiana", Vector3(x, y + h - (i + 0.5) * tramo / lamas, -0.03), Vector3(w - 0.05, tramo / lamas - 0.012, 0.02), Vector3(0, 0, torcida), 0.0)
	c.caja("hormigon", Vector3(x, y - 0.04, 0.2), Vector3(w + 0.22, 0.07, 0.14), Vector3.ZERO, 0.01)
	if balcon:
		var aw := w + 0.9
		c.caja("hormigon", Vector3(x, y - 0.1, 0.55), Vector3(aw, 0.14, 0.85), Vector3.ZERO, 0.02)
		c.caja("hierro", Vector3(x, y + 0.98, 0.94), Vector3(aw, 0.035, 0.04), Vector3.ZERO, 0.0)
		c.caja("hierro", Vector3(x, y + 0.08, 0.94), Vector3(aw, 0.02, 0.02), Vector3.ZERO, 0.0)
		var nb := int(aw / 0.15)
		for i in nb + 1:
			c.caja("hierro", Vector3(x - aw * 0.5 + aw * i / nb, y + 0.5, 0.94), Vector3(0.014, 0.95, 0.014), Vector3.ZERO, 0.0)
		for s: float in [-0.5, 0.5]:
			c.caja("hierro", Vector3(x + s * aw, y + 0.98, 0.55), Vector3(0.035, 0.035, 0.8), Vector3.ZERO, 0.0)
			for i in 5:
				c.caja("hierro", Vector3(x + s * aw, y + 0.5, 0.2 + i * 0.15), Vector3(0.014, 0.95, 0.014), Vector3.ZERO, 0.0)
		if az.randf() < 0.3:  # sábana olvidada en la barandilla
			var sx := x + az.randf_range(-0.4, 0.4)
			c.caja("tela_toldo" if az.randf() < 0.3 else "yeso", Vector3(sx, y + 0.6, 0.97), Vector3(0.6, 0.8, 0.012), Vector3(0.05, 0, 0.03), 0.0)


static func _bajo(c: Constructor, b: Dictionary) -> void:
	var x: float = b["x"]
	var w: float = b["w"]
	var h: float = b.get("h", 2.5)
	match String(b["tipo"]):
		"persiana":
			var n := int(h / 0.14)
			for i in n:
				c.caja("metal_pintado", Vector3(x, h - (i + 0.5) * h / n, -0.02), Vector3(w, h / n - 0.014, 0.03), Vector3(0.12, 0, 0), 0.0)
			c.colision(Vector3(x, h * 0.5, 0), Vector3(w, h, 0.2))
			c.caja("metal_pintado", Vector3(x, h + 0.16, 0.18), Vector3(w + 0.2, 0.34, 0.2), Vector3.ZERO, 0.02)
		"portal":
			c.caja("madera_oscura", Vector3(x - w * 0.25, h * 0.5, -0.06), Vector3(w * 0.5 - 0.02, h, 0.06), Vector3.ZERO, 0.01)
			c.caja("madera_oscura", Vector3(x + w * 0.25, h * 0.5, -0.06), Vector3(w * 0.5 - 0.02, h, 0.06), Vector3.ZERO, 0.01)
			for s: float in [-1.0, 1.0]:
				for y: float in [0.6, 1.6]:
					c.caja("madera_oscura", Vector3(x + s * w * 0.25, y, -0.02), Vector3(w * 0.3, 0.75, 0.03), Vector3.ZERO, 0.015)
			c.caja("oxido", Vector3(x + 0.07, 1.05, 0.0), Vector3(0.03, 0.2, 0.05), Vector3.ZERO, 0.006)
			c.caja("hormigon", Vector3(x, h + 0.1, 0.2), Vector3(w + 0.4, 0.2, 0.2), Vector3.ZERO, 0.02)
			c.caja("hormigon", Vector3(x, 0.05, 0.25), Vector3(w + 0.3, 0.1, 0.4), Vector3.ZERO, 0.02)
			c.colision(Vector3(x, h * 0.5, 0), Vector3(w, h, 0.2))
		"escaparate":
			c.quad("negro", Vector3(x - w * 0.5, h, -0.5), Vector3(x + w * 0.5, h, -0.5), Vector3(x + w * 0.5, 0.55, -0.5), Vector3(x - w * 0.5, 0.55, -0.5))
			c.caja("madera_oscura", Vector3(x, 0.58, -0.2), Vector3(w, 0.05, 0.5), Vector3.ZERO, 0.0)
			for s: float in [-0.5, 0.0, 0.5]:
				c.caja("metal_pintado", Vector3(x + s * (w - 0.06), (h + 0.55) * 0.5, 0), Vector3(0.06, h - 0.55, 0.07), Vector3.ZERO, 0.006)
			c.colision(Vector3(x, h * 0.5, 0), Vector3(w, h, 0.2))
			# esquirlas que aún aguantan en el marco
			for i in 5:
				var ex := x - w * 0.5 + c.azar.randf() * w
				var eh := c.azar.randf_range(0.2, 0.7)
				c.quad("metal_pintado", Vector3(ex, 0.6 + eh, 0), Vector3(ex + 0.03, 0.6 + eh, 0), Vector3(ex + 0.3, 0.58, 0), Vector3(ex - 0.2, 0.58, 0))
	if b.has("texto"):
		rotulo(c, String(b["texto"]), Vector3(x, h + 0.62, 0.22), w + 1.0, b.get("color", Color(0.75, 0.7, 0.6)))


## Cartel de comercio pintado sobre tabla, con el nombre medio borrado.
static func rotulo(c: Constructor, texto: String, pos: Vector3, ancho: float, color: Color) -> void:
	c.caja("madera_pintada", pos, Vector3(ancho, 0.6, 0.06), Vector3(0.05, 0, 0.006), 0.012)
	var l := Label3D.new()
	l.text = texto
	l.font = Estilo.fuente("texto")
	l.font_size = 110
	l.pixel_size = 0.0032
	l.outline_size = 0
	l.modulate = Color(color, 0.8)
	l.shaded = true
	l.alpha_cut = Label3D.ALPHA_CUT_DISABLED
	c.raiz.add_child(l)
	l.transform = c.origen * Transform3D(Basis(), pos + Vector3(0, 0, 0.04))


static func toldo(c: Constructor, pos: Vector3, ancho: float, vuelo := 1.3) -> void:
	c.caja("tela_toldo", pos + Vector3(0, -0.2, vuelo * 0.5), Vector3(ancho, 0.02, vuelo * 1.05), Vector3(0.38, 0, 0.02), 0.0)
	c.caja("tela_toldo", pos + Vector3(0, -0.52, vuelo), Vector3(ancho, 0.24, 0.012), Vector3(0, 0, 0.02), 0.0)
	for s: float in [-0.5, 0.5]:
		c.cilindro("oxido", pos + Vector3(s * ancho, -0.6, 0.0), pos + Vector3(s * ancho, -0.42, vuelo), 0.014, -1.0, 6)


## Transform de fachada: `donde` esquina, mirando a "s" (+Z), "n" (−Z), "e" (+X) u "o" (−X).
static func hacia(donde: Vector3, lado: String) -> Transform3D:
	var g: float = {"s": 0.0, "n": PI, "e": PI * 0.5, "o": -PI * 0.5}[lado]
	return Transform3D(Basis(Vector3.UP, g), donde)
