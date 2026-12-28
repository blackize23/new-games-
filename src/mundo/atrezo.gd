class_name Atrezo
## Fábrica de objetos de atrezo: carga el GLB, aplica materiales compartidos y mide su volumen.

const RUTA := "res://assets/art/props/"


## Papeles y etiquetas propios de cada objeto: ranura y textura.
const IMPRESOS := {"dibujo": ["m_foto", "dibujo"], "carta": ["m_foto", "carta"], "lata": ["m_etiqueta", "etiqueta_lata"], "marco_foto": ["m_foto", "foto_1"], "foto_doblada": ["m_foto", "foto_1"]}

static var _impresos := {}


static func impreso(nombre: String) -> Material:
	if not _impresos.has(nombre):
		var m := StandardMaterial3D.new()
		m.albedo_texture = load("res://assets/art/ui/%s.png" % IMPRESOS[nombre][1])
		m.albedo_color = Color(0.85, 0.83, 0.8)
		m.roughness = 0.7
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		_impresos[nombre] = m
	return _impresos[nombre]


static func _ambar() -> Material:
	if not _impresos.has("_ambar"):
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.55, 0.24, 0.05, 0.82)
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.roughness = 0.05
		m.metallic_specular = 0.6
		_impresos["_ambar"] = m
	return _impresos["_ambar"]


static func existe(nombre: String) -> bool:
	return ResourceLoader.exists(RUTA + nombre + ".glb")


static func crear(nombre: String, ceniza := 0.0) -> Node3D:
	if not existe(nombre):
		push_warning("Falta el prop: " + nombre)
		var vacio := Node3D.new()
		vacio.name = nombre
		return vacio
	var n: Node3D = (load(RUTA + nombre + ".glb") as PackedScene).instantiate()
	n.name = nombre
	for m: MeshInstance3D in n.find_children("*", "MeshInstance3D", true, false):
		vestir(m, ceniza)
	var liq := n.find_child("liquido", true, false) as MeshInstance3D
	if liq:
		liq.material_override = _ambar()
	if IMPRESOS.has(nombre):
		sustituir(n, IMPRESOS[nombre][0], impreso(nombre))
	return n


static func vestir(m: MeshInstance3D, ceniza: float) -> void:
	for i in m.mesh.get_surface_count():
		var mat := m.mesh.surface_get_material(i)
		var ranura := mat.resource_name if mat else "m_metal_pintado"
		m.set_surface_override_material(i, Materiales.atrezo(ranura.get_slice(".", 0), ceniza))


## Cambia el material de una ranura concreta (pantallas, fotos, etiquetas).
static func sustituir(n: Node3D, ranura: String, material: Material) -> void:
	for m: MeshInstance3D in n.find_children("*", "MeshInstance3D", true, false):
		for i in m.mesh.get_surface_count():
			var mat := m.mesh.surface_get_material(i)
			if mat and mat.resource_name.get_slice(".", 0) == ranura:
				m.set_surface_override_material(i, material)


static func caja_de(n: Node3D) -> AABB:
	var r := AABB()
	var primero := true
	for m: MeshInstance3D in n.find_children("*", "MeshInstance3D", true, false):
		var t := Transform3D.IDENTITY
		var p: Node = m
		while p != n and p is Node3D:
			t = (p as Node3D).transform * t
			p = p.get_parent()
		var b := t * m.get_aabb()
		r = b if primero else r.merge(b)
		primero = false
	return r
