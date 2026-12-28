class_name Figura
extends Node3D
## Cuerpo visible de un personaje: carga el GLB, le pone sus materiales y expone
## animación, expresión facial y puntos de anclaje. No sabe nada de reglas de juego.

const RUTA := "res://assets/art/characters/"

## Descripción artística de cada personaje. `ocultar` son mallas que empiezan apagadas.
const REPARTO := {
	"joe": {"piel": "joe_piel", "ropa": "joe_ropa", "camisa": "joe_camisa", "pelo": "joe_pelo", "zapatos": "zapatos_a", "ojos": "ojo_grey", "ocultar": ["Camisa"]},
	"ray": {"piel": "ray_piel", "ropa": "ray_ropa", "chaqueta": "joe_ropa", "pelo": "ray_pelo", "zapatos": "zapatos_b", "ojos": "ojo_brown", "ocultar": ["Chaqueta"]},
	"inf_a": {"piel": "inf_a_piel", "ropa": "inf_a_ropa", "pelo": "inf_pelo", "zapatos": "zapatos_a", "ojos": "ojo_infectado", "ocultar": []},
	"inf_b": {"piel": "inf_b_piel", "ropa": "inf_b_ropa", "pelo": "inf_b_pelo", "ojos": "ojo_infectado", "ocultar": []},
	"inf_c": {"piel": "inf_c_piel", "ropa": "inf_c_ropa", "pelo": "inf_c_pelo", "zapatos": "zapatos_a", "ojos": "ojo_infectado", "ocultar": []},
	"tom": {"piel": "tom_piel", "ropa": "tom_ropa", "pelo": "tom_pelo", "zapatos": "zapatos_a", "ojos": "ojo_infectado", "ocultar": []},
	"elisabeth": {"piel": "eli_piel", "ropa": "eli_ropa", "pelo": "eli_pelo", "ojos": "ojo_brown", "ocultar": []},
}

static var _materiales := {}
static var _bibliotecas := {}

@export var quien := "joe"

var esqueleto: Skeleton3D
var anim: AnimationPlayer
var cabeza: MeshInstance3D
var mallas := {}
var datos := {}

var _expresion := {}
var _expresion_meta := {}
var _habla := 0.0
var _habla_meta := 0.0
var _parpadeo := 0.0
var _hasta_parpadeo := 2.0


func _init(nombre := "joe") -> void:
	quien = nombre


func _ready() -> void:
	var escena: Node3D = (load(RUTA + quien + ".glb") as PackedScene).instantiate()
	add_child(escena)
	datos = JSON.parse_string(FileAccess.get_file_as_string(RUTA + quien + ".json"))
	esqueleto = escena.find_children("*", "Skeleton3D", true, false)[0]
	anim = escena.find_children("*", "AnimationPlayer", true, false)[0]
	for malla: MeshInstance3D in escena.find_children("*", "MeshInstance3D", true, false):
		mallas[String(malla.name)] = malla
		malla.extra_cull_margin = 0.6
		for i in malla.mesh.get_surface_count():
			var parte := malla.mesh.surface_get_material(i).resource_name
			malla.set_surface_override_material(i, material_de(quien, parte))
	cabeza = mallas["Cabeza"]
	for m: String in REPARTO[quien]["ocultar"]:
		mostrar(m, false)
	for a in anim.get_animation_list():
		if datos["anims"].has(a) and datos["anims"][a]["bucle"]:
			anim.get_animation(a).loop_mode = Animation.LOOP_LINEAR
	_hasta_parpadeo = randf_range(1.0, 4.0)


func mostrar(malla: String, si := true) -> void:
	if mallas.has(malla):
		mallas[malla].visible = si


## Velocidad natural (m/s) con la que fue capturado un ciclo; evita que los pies patinen.
func velocidad_de(clip: String) -> float:
	return float(datos["anims"].get(clip, {}).get("vel", 0.0))


func duracion_de(clip: String) -> float:
	return float(datos["anims"].get(clip, {}).get("dur", 0.0))


func hueso(nombre: String) -> int:
	return esqueleto.find_bone(nombre)


func pos_hueso(nombre: String) -> Vector3:
	return esqueleto.global_transform * esqueleto.get_bone_global_pose(hueso(nombre)).origin


func anclar(nombre_hueso: String, objeto: Node3D, local := Transform3D.IDENTITY) -> BoneAttachment3D:
	var a := BoneAttachment3D.new()
	esqueleto.add_child(a)
	a.bone_name = nombre_hueso
	a.add_child(objeto)
	objeto.transform = local
	return a


## Emoción sostenida del rostro. Ej.: expresar({"tristeza": 0.6})
func expresar(meta: Dictionary) -> void:
	_expresion_meta = meta


## Mueve la boca mientras el personaje dice una línea.
func hablar(si: bool) -> void:
	_habla_meta = 1.0 if si else 0.0


func _process(delta: float) -> void:
	if cabeza == null:
		return
	_habla = lerpf(_habla, _habla_meta, 1.0 - exp(-delta * 12.0))
	var tm := Time.get_ticks_msec() * 0.001
	var silaba := absf(sin(tm * 9.3) * 0.6 + sin(tm * 14.9 + 1.0) * 0.4) * (0.55 + 0.45 * sin(tm * 2.3)) * 0.5 * _habla
	var infectado := quien.begins_with("inf") or quien == "tom"
	# Los infectados no parpadean: "ojos abiertos de más, secos, sin parpadear".
	if not infectado:
		_hasta_parpadeo -= delta
		if _hasta_parpadeo <= 0.0:
			_parpadeo += delta * 9.0
			if _parpadeo >= 2.0:
				_parpadeo = 0.0
				_hasta_parpadeo = randf_range(1.6, 5.5) if randf() > 0.15 else 0.18
	for clave: String in ["parpadeo", "boca_abierta", "tristeza", "ira", "miedo", "sonrisa", "entorna"]:
		var meta := float(_expresion_meta.get(clave, 0.0))
		var actual := lerpf(float(_expresion.get(clave, 0.0)), meta, 1.0 - exp(-delta * 7.0))
		_expresion[clave] = actual
		var valor := actual
		if clave == "parpadeo":
			valor = maxf(actual, 1.0 - absf(_parpadeo - 1.0) if _parpadeo > 0.0 else 0.0)
		if clave == "boca_abierta":
			valor = maxf(actual, silaba)
		var ix := cabeza.find_blend_shape_by_name(clave)
		if ix >= 0:
			cabeza.set_blend_shape_value(ix, valor)


static func _tex(nombre: String) -> Texture2D:
	for ext in [".jpg", ".png"]:
		if ResourceLoader.exists(RUTA + "tex/" + nombre + ext):
			return load(RUTA + "tex/" + nombre + ext)
	return null


static func material_de(personaje: String, parte: String) -> Material:
	var clave := personaje + ":" + parte
	if _materiales.has(clave):
		return _materiales[clave]
	var r: Dictionary = REPARTO[personaje]
	var m := StandardMaterial3D.new()
	var infectado := personaje.begins_with("inf") or personaje == "tom"
	match parte:
		"piel":
			m.albedo_texture = _tex(r["piel"])
			m.roughness = 0.62 if infectado else 0.55
			m.metallic_specular = 0.42
			m.subsurf_scatter_enabled = true
			m.subsurf_scatter_strength = 0.12 if infectado else 0.32
			m.subsurf_scatter_skin_mode = true
			m.detail_enabled = false
		"ojos":
			m.albedo_texture = _tex(r["ojos"])
			m.roughness = 0.35 if infectado else 0.04
			m.metallic_specular = 0.6
			m.clearcoat_enabled = not infectado
			m.clearcoat = 1.0
			m.clearcoat_roughness = 0.02
		"dientes":
			m.albedo_texture = _tex("dientes")
			m.roughness = 0.35
			if infectado:
				m.albedo_color = Color(0.55, 0.42, 0.33)
		"cejas", "pestanas", "pelo":
			m.albedo_texture = _tex(r["pelo"] if parte == "pelo" else ("cejas_oscuras" if parte == "cejas" else "pestanas"))
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_DEPTH_PRE_PASS if parte == "pelo" else BaseMaterial3D.TRANSPARENCY_ALPHA
			m.alpha_scissor_threshold = 0.4
			m.roughness = 0.62
			m.metallic_specular = 0.25
			if parte == "pelo":
				m.anisotropy_enabled = true
				m.anisotropy = 0.6
		_:
			m.albedo_texture = _tex(r[parte])
			var n := _tex(String(r[parte]) + "_n")
			if n:
				m.normal_enabled = true
				m.normal_texture = n
				m.normal_scale = 1.1
			m.roughness = 0.94 if parte != "zapatos" else 0.72
			m.metallic_specular = 0.22
			m.cull_mode = BaseMaterial3D.CULL_DISABLED if parte != "zapatos" else BaseMaterial3D.CULL_BACK
	_materiales[clave] = m
	return m
