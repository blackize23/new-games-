class_name Constructor
extends RefCounted
## Taller de arquitectura: acumula piezas biseladas con UV métricas, agrupadas por material,
## y las entrega como pocas mallas grandes + colisiones estáticas.

var raiz: Node3D
var cuerpo: StaticBody3D
var origen := Transform3D.IDENTITY  ## transformación aplicada a todo lo que se añade
var azar := RandomNumberGenerator.new()
var _st := {}  # nombre material -> SurfaceTool
var _trozo := ""


func _init(nodo: Node3D, semilla := 7) -> void:
	raiz = nodo
	azar.seed = semilla
	cuerpo = StaticBody3D.new()
	cuerpo.name = "Colision"
	raiz.add_child(cuerpo)


## Los trozos permiten cortar la geometría por zonas (culling).
func trozo(nombre: String) -> void:
	_trozo = nombre


func _herr(mat: String) -> SurfaceTool:
	var k := _trozo + "|" + mat
	if not _st.has(k):
		var s := SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		_st[k] = s
	return _st[k]


static func _uv(p: Vector3, n: Vector3, veta: int) -> Vector2:
	var a := n.abs()
	var u: Vector2
	if a.x >= a.y and a.x >= a.z:
		u = Vector2(p.z, -p.y)
	elif a.y >= a.z:
		u = Vector2(p.x, p.z)
	else:
		u = Vector2(p.x, -p.y)
	# veta: 0 normal, 1 gira 90° (la veta de la madera va en V)
	return Vector2(u.y, u.x) if veta == 1 else u


func quad(mat: String, a: Vector3, b: Vector3, c: Vector3, d: Vector3, ao := [1.0, 1.0, 1.0, 1.0], uvs := PackedVector2Array()) -> void:
	## a,b,c,d en sentido horario visto de frente (convención Godot).
	var s := _herr(mat)
	var n := (d - a).cross(b - a).normalized()
	var p := [a, b, c, d]
	for i: int in [0, 1, 2, 0, 2, 3]:
		s.set_normal((origen.basis * n).normalized())
		s.set_uv(uvs[i] if uvs.size() == 4 else _uv(p[i], n, 0))
		s.set_color(Color(ao[i], ao[i], ao[i]))
		s.add_vertex(origen * p[i])


## Caja biselada. `t` coloca la caja; `veta`=1 hace correr la madera en horizontal.
func caja(mat: String, pos: Vector3, tam: Vector3, rot := Vector3.ZERO, bisel := 0.012, col := false, veta := 0) -> void:
	var t := origen * Transform3D(Basis.from_euler(rot), pos)
	var s := _herr(mat)
	var h := tam * 0.5
	var b := minf(bisel, minf(h.x, minf(h.y, h.z)) * 0.6)
	var des := pos if rot == Vector3.ZERO else Vector3(azar.randf(), azar.randf(), azar.randf()) * 3.0
	var ejes := [Vector3.RIGHT, Vector3.UP, Vector3.BACK]
	for e in 3:
		for sg: float in [-1.0, 1.0]:
			var n: Vector3 = ejes[e] * sg
			var u: Vector3 = ejes[(e + 1) % 3]
			var v: Vector3 = ejes[(e + 2) % 3]
			var hu: float = h[(e + 1) % 3] - b
			var hv: float = h[(e + 2) % 3] - b
			var c := n * h[e]
			_cara(s, t, [c - u * hu - v * hv, c + u * hu - v * hv, c + u * hu + v * hv, c - u * hu + v * hv], n, des, veta, sg > 0.0)
	if b > 0.0005:
		for e in 3:
			var u: Vector3 = ejes[(e + 1) % 3]
			var v: Vector3 = ejes[(e + 2) % 3]
			var w: Vector3 = ejes[e] * (h[e] - b)
			var hu: float = h[(e + 1) % 3]
			var hv: float = h[(e + 2) % 3]
			for su: float in [-1.0, 1.0]:
				for sv: float in [-1.0, 1.0]:
					var p1 := u * su * hu + v * sv * (hv - b)
					var p2 := u * su * (hu - b) + v * sv * hv
					_cara(s, t, [p1 - w, p2 - w, p2 + w, p1 + w], (u * su + v * sv).normalized(), des, veta, su * sv < 0.0)
	if col:
		colision(pos, tam, rot)


func _cara(s: SurfaceTool, t: Transform3D, p: Array, n: Vector3, des: Vector3, veta: int, girar: bool) -> void:
	var nn := (t.basis * n).normalized()
	for i: int in ([0, 2, 1, 0, 3, 2] if girar else [0, 1, 2, 0, 2, 3]):
		s.set_normal(nn)
		s.set_uv(_uv(p[i] + des, n, veta))
		s.set_color(Color.WHITE)
		s.add_vertex(t * p[i])


func colision(pos: Vector3, tam: Vector3, rot := Vector3.ZERO) -> void:
	var c := CollisionShape3D.new()
	var f := BoxShape3D.new()
	f.size = tam
	c.shape = f
	c.transform = origen * Transform3D(Basis.from_euler(rot), pos)
	cuerpo.add_child(c)


func cilindro(mat: String, a: Vector3, b: Vector3, r1: float, r2 := -1.0, lados := 10) -> void:
	if r2 < 0.0:
		r2 = r1
	var s := _herr(mat)
	var eje := (b - a).normalized()
	var u := eje.cross(Vector3.UP if absf(eje.y) < 0.9 else Vector3.RIGHT).normalized()
	var v := eje.cross(u)
	var largo := a.distance_to(b)
	for i in lados:
		var a0 := TAU * i / lados
		var a1 := TAU * (i + 1) / lados
		var n0 := u * cos(a0) + v * sin(a0)
		var n1 := u * cos(a1) + v * sin(a1)
		var p := [a + n0 * r1, a + n1 * r1, b + n1 * r2, b + n0 * r2]
		var ns := [n0, n1, n1, n0]
		var uv := [Vector2(a0 * r1, 0), Vector2(a1 * r1, 0), Vector2(a1 * r1, largo), Vector2(a0 * r1, largo)]
		for k: int in [0, 1, 2, 0, 2, 3]:
			s.set_normal((origen.basis * (ns[k] as Vector3)).normalized())
			s.set_uv(uv[k])
			s.set_color(Color.WHITE)
			s.add_vertex(origen * (p[k] as Vector3))


## Cable con catenaria entre dos puntos.
func cable(a: Vector3, b: Vector3, caida := 0.6, r := 0.012, mat := "negro") -> void:
	var prev := a
	for i in range(1, 11):
		var k := i / 10.0
		var p := a.lerp(b, k) - Vector3.UP * caida * 4.0 * k * (1.0 - k)
		cilindro(mat, prev, p, r, r, 5)
		prev = p


## Muro recto con huecos. a→b en planta; `huecos`: [[centro_m, ancho, base_y, alto], ...].
## mat_a es la cara izquierda de a→b (exterior), mat_b la derecha.
func muro(mat_a: String, mat_b: String, a: Vector2, b: Vector2, y0: float, alto: float, grosor: float, huecos := [], col := true) -> void:
	var largo := a.distance_to(b)
	var ang := -(b - a).angle()
	var ant := origen
	origen = origen * Transform3D(Basis(Vector3.UP, ang), Vector3(a.x, y0, a.y))
	var cortes: Array = huecos.duplicate()
	cortes.sort_custom(func(p: Array, q: Array) -> bool: return p[0] < q[0])
	var x := 0.0
	for h: Array in cortes:
		var x0: float = h[0] - h[1] * 0.5
		var x1: float = h[0] + h[1] * 0.5
		_tramo(mat_a, mat_b, x, x0, 0.0, alto, grosor, col)
		_tramo(mat_a, mat_b, x0, x1, 0.0, h[2], grosor, col)
		_tramo(mat_a, mat_b, x0, x1, h[2] + h[3], alto, grosor, col)
		x = x1
	_tramo(mat_a, mat_b, x, largo, 0.0, alto, grosor, col)
	origen = ant


func _tramo(ma: String, mb: String, x0: float, x1: float, ya: float, yb: float, g: float, col: bool) -> void:
	if x1 - x0 < 0.005 or yb - ya < 0.005:
		return
	var h := g * 0.5
	# caras vistas + cantos
	quad(ma, Vector3(x1, yb, -h), Vector3(x0, yb, -h), Vector3(x0, ya, -h), Vector3(x1, ya, -h))
	quad(mb, Vector3(x0, yb, h), Vector3(x1, yb, h), Vector3(x1, ya, h), Vector3(x0, ya, h))
	quad(ma, Vector3(x0, yb, -h), Vector3(x0, yb, h), Vector3(x0, ya, h), Vector3(x0, ya, -h))
	quad(ma, Vector3(x1, yb, h), Vector3(x1, yb, -h), Vector3(x1, ya, -h), Vector3(x1, ya, h))
	quad(ma, Vector3(x0, yb, -h), Vector3(x1, yb, -h), Vector3(x1, yb, h), Vector3(x0, yb, h))
	quad(ma, Vector3(x0, ya, h), Vector3(x1, ya, h), Vector3(x1, ya, -h), Vector3(x0, ya, -h))
	if col:
		colision(Vector3((x0 + x1) * 0.5, (ya + yb) * 0.5, 0), Vector3(x1 - x0, yb - ya, g))


func suelo(mat: String, x0: float, z0: float, x1: float, z1: float, y: float, col := true, divisiones := 1) -> void:
	for i in divisiones:
		for j in divisiones:
			var ax := lerpf(x0, x1, float(i) / divisiones)
			var bx := lerpf(x0, x1, float(i + 1) / divisiones)
			var az := lerpf(z0, z1, float(j) / divisiones)
			var bz := lerpf(z0, z1, float(j + 1) / divisiones)
			quad(mat, Vector3(ax, y, az), Vector3(bx, y, az), Vector3(bx, y, bz), Vector3(ax, y, bz))
	if col:
		colision(Vector3((x0 + x1) * 0.5, y - 0.1, (z0 + z1) * 0.5), Vector3(absf(x1 - x0), 0.2, absf(z1 - z0)))


func techo(mat: String, x0: float, z0: float, x1: float, z1: float, y: float) -> void:
	quad(mat, Vector3(x0, y, z1), Vector3(x1, y, z1), Vector3(x1, y, z0), Vector3(x0, y, z0))


## Vuelca todo a mallas.
func entregar() -> void:
	var por_trozo := {}
	for k: String in _st:
		var p := k.split("|")
		if not por_trozo.has(p[0]):
			por_trozo[p[0]] = []
		por_trozo[p[0]].append(p[1])
	for t: String in por_trozo:
		var malla := ArrayMesh.new()
		for m: String in por_trozo[t]:
			var s: SurfaceTool = _st[t + "|" + m]
			s.index()
			s.generate_tangents()
			s.commit(malla)
			malla.surface_set_material(malla.get_surface_count() - 1, Materiales.mundo(m))
		var mi := MeshInstance3D.new()
		mi.name = "Arq_" + (t if t != "" else "base")
		mi.mesh = malla
		raiz.add_child(mi)
	_st.clear()


## Instancia un prop del taller con materiales compartidos. Devuelve el nodo.
## col: "" ninguna, "caja" caja ajustada al volumen.
func prop(nombre: String, pos: Vector3, giro := 0.0, ceniza := 0.0, col := "caja", escala := 1.0, rot := Vector3.ZERO) -> Node3D:
	var n := Atrezo.crear(nombre, ceniza)
	var t := Transform3D(Basis.from_euler(rot + Vector3(0, deg_to_rad(giro), 0)).scaled(Vector3.ONE * escala), pos)
	n.transform = origen * t
	raiz.add_child(n)
	if col == "caja":
		var c := Atrezo.caja_de(n)
		if c.size.length() > 0.05:
			var forma := CollisionShape3D.new()
			var f := BoxShape3D.new()
			f.size = c.size * escala * Vector3(0.94, 1.0, 0.94)
			forma.shape = f
			forma.transform = origen * Transform3D(Basis.from_euler(rot + Vector3(0, deg_to_rad(giro), 0)), pos) * Transform3D(Basis(), c.get_center() * escala)
			cuerpo.add_child(forma)
	return n
