class_name AjusteCorporal
extends SkeletonModifier3D
## Capa procedural sobre la captura de movimiento: mirada, inclinación por inercia, IK de brazos y pies, puños.
## Todos los huesos tienen reposo de ejes identidad, así que el giro global de un hueso es directamente su orientación.

var mirar := Vector3.ZERO
var mirar_peso := 0.0
var inclinar := Vector2.ZERO  ## x: adelante/atrás, y: lateral (rad)
var encorvar := 0.0
var brazo := {"l": Vector3.ZERO, "r": Vector3.ZERO}  ## objetivo global de cada mano
var brazo_peso := {"l": 0.0, "r": 0.0}
var puno := {"l": 0.0, "r": 0.0}
var pies := false
var respirar := 1.0
var temblar := 0.0

var _mp := 0.0
var _mq := Quaternion.IDENTITY
var _bp := {"l": 0.0, "r": 0.0}
var _pn := {"l": 0.0, "r": 0.0}
var _bt := {"l": Vector3.ZERO, "r": Vector3.ZERO}
var _pie := {"l": 0.0, "r": 0.0}
var _baja := 0.0
var _inc := Vector2.ZERO
var _t := randf() * 9.0
var _ids := {}
var _ejes := {}


func _id(n: String) -> int:
	if not _ids.has(n):
		_ids[n] = get_skeleton().find_bone(n)
	return _ids[n]


func _girar(sk: Skeleton3D, b: int, q: Quaternion) -> void:
	var g := q * sk.get_bone_global_pose(b).basis.get_rotation_quaternion()
	var p := sk.get_bone_parent(b)
	sk.set_bone_pose_rotation(b, (sk.get_bone_global_pose(p).basis.get_rotation_quaternion().inverse() * g).normalized() if p >= 0 else g)


static func _entre(a: Vector3, b: Vector3) -> Quaternion:
	a = a.normalized()
	b = b.normalized()
	if a.dot(b) > 0.99999:
		return Quaternion.IDENTITY
	return Quaternion(a, b)


func _process_modification_with_delta(delta: float) -> void:
	var sk := get_skeleton()
	if sk == null:
		return
	_t += delta
	var inv := sk.global_transform.affine_inverse()
	_inc = _inc.lerp(inclinar, 1.0 - exp(-delta * 6.0))
	# respiración + inercia repartidas por la columna
	var resp := sin(_t * 1.7) * 0.012 * respirar
	var tem := (sin(_t * 41.0) + sin(_t * 57.0 + 1.0)) * 0.006 * temblar
	for par: Array in [["spine_01", 0.35], ["spine_02", 0.35], ["spine_03", 0.3]]:
		var k: float = par[1]
		_girar(sk, _id(par[0]), Quaternion.from_euler(Vector3((_inc.x + encorvar + resp) * k + tem, tem * 0.7, _inc.y * k)))
	_girar(sk, _id("neck_01"), Quaternion.from_euler(Vector3(-resp * 0.8 - (_inc.x) * 0.5, 0, -_inc.y * 0.5)))
	# mirada: cuello y cabeza persiguen el objetivo dentro de límites humanos; los ojos llegan antes
	_mp = lerpf(_mp, mirar_peso, 1.0 - exp(-delta * 3.5))
	var h := _id("head")
	if _mp > 0.01:
		var pc := sk.get_bone_global_pose(h)
		var dir := (inv * mirar - (pc.origin + Vector3(0, 0.09, 0))).normalized()
		var torso := sk.get_bone_global_pose(_id("spine_03")).basis.z.normalized()
		var yaw := clampf(wrapf(atan2(dir.x, dir.z) - atan2(torso.x, torso.z), -PI, PI), -1.15, 1.15) + atan2(torso.x, torso.z)
		var pit := clampf(-asin(clampf(dir.y, -1.0, 1.0)), -0.55, 0.65)
		var meta := Quaternion.from_euler(Vector3(pit, yaw, 0))
		_mq = _mq.slerp(meta, 1.0 - exp(-delta * 5.0))
		var act := pc.basis.get_rotation_quaternion()
		var d := _mq * act.inverse()
		_girar(sk, _id("neck_01"), Quaternion.IDENTITY.slerp(d, 0.4 * _mp))
		act = sk.get_bone_global_pose(h).basis.get_rotation_quaternion()
		_girar(sk, h, Quaternion.IDENTITY.slerp(_mq * act.inverse(), 0.85 * _mp))
		for o: String in ["ojo_l", "ojo_r"]:
			var po := sk.get_bone_global_pose(_id(o))
			var frente := sk.get_bone_global_pose(h).basis.z
			var dq := _entre(frente, inv * mirar - po.origin)
			var ang := minf(dq.get_angle(), 0.42)
			if ang > 0.001:
				_girar(sk, _id(o), Quaternion(dq.get_axis().normalized(), ang * _mp))
	else:
		_mq = sk.get_bone_global_pose(h).basis.get_rotation_quaternion()
	if pies:
		_ajustar_pies(sk, delta)
	for l: String in ["l", "r"]:
		_bp[l] = lerpf(_bp[l], brazo_peso[l], 1.0 - exp(-delta * 7.0))
		if _bp[l] > 0.01:
			var obj: Vector3 = inv * (brazo[l] as Vector3)
			_bt[l] = obj if _bp[l] < 0.05 else (_bt[l] as Vector3).lerp(obj, 1.0 - exp(-delta * 22.0))
			_ik(sk, "upperarm_" + l, "lowerarm_" + l, "hand_" + l, _bt[l], _bp[l])
		_pn[l] = lerpf(_pn[l], puno[l], 1.0 - exp(-delta * 9.0))
		if _pn[l] > 0.01:
			_cerrar(sk, l, _pn[l])


## IK analítica de dos huesos conservando el plano del codo/rodilla de la captura.
func _ik(sk: Skeleton3D, n1: String, n2: String, n3: String, obj: Vector3, peso: float) -> void:
	var a := sk.get_bone_global_pose(_id(n1)).origin
	var b := sk.get_bone_global_pose(_id(n2)).origin
	var c := sk.get_bone_global_pose(_id(n3)).origin
	var l1 := a.distance_to(b)
	var l2 := b.distance_to(c)
	obj = c.lerp(obj, peso)
	var d := obj - a
	var dist := clampf(d.length(), 0.08, l1 + l2 - 0.004)
	d = d.normalized()
	var polo := (b - a) - d * (b - a).dot(d)
	if polo.length() < 0.01:
		polo = Vector3(0, -0.3, -1) - d * Vector3(0, -0.3, -1).dot(d)
	polo = polo.normalized()
	var x := (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist)
	var y := sqrt(maxf(l1 * l1 - x * x, 0.0))
	var b2 := a + d * x + polo * y
	_girar(sk, _id(n1), _entre(b - a, b2 - a))
	var b3 := sk.get_bone_global_pose(_id(n2)).origin
	var c3 := sk.get_bone_global_pose(_id(n3)).origin
	_girar(sk, _id(n2), _entre(c3 - b3, a + d * dist - b3))


func _ajustar_pies(sk: Skeleton3D, delta: float) -> void:
	var esp := sk.get_world_3d().direct_space_state
	var base := sk.global_position.y
	var minimo := 0.0
	for l: String in ["l", "r"]:
		var p := sk.global_transform * sk.get_bone_global_pose(_id("foot_" + l)).origin
		var q := PhysicsRayQueryParameters3D.create(Vector3(p.x, base + 0.45, p.z), Vector3(p.x, base - 0.45, p.z), 1)
		var r := esp.intersect_ray(q)
		var alt := 0.0
		if not r.is_empty():
			alt = clampf(r.position.y - base, -0.32, 0.32)
		_pie[l] = lerpf(_pie[l], alt, 1.0 - exp(-delta * 14.0))
		minimo = minf(minimo, _pie[l])
	_baja = lerpf(_baja, minimo, 1.0 - exp(-delta * 10.0))
	if absf(_baja) < 0.002 and absf(_pie["l"]) < 0.002 and absf(_pie["r"]) < 0.002:
		return
	var obj := {}
	for l: String in ["l", "r"]:
		obj[l] = sk.get_bone_global_pose(_id("foot_" + l)).origin + Vector3.UP * float(_pie[l])
	var pv := _id("pelvis")
	sk.set_bone_pose_position(pv, sk.get_bone_pose_position(pv) + Vector3(0, _baja, 0))
	for l: String in ["l", "r"]:
		var g := sk.get_bone_global_pose(_id("foot_" + l)).basis.get_rotation_quaternion()
		_ik(sk, "thigh_" + l, "calf_" + l, "foot_" + l, obj[l], 1.0)
		_girar(sk, _id("foot_" + l), g * sk.get_bone_global_pose(_id("foot_" + l)).basis.get_rotation_quaternion().inverse())


func _cerrar(sk: Skeleton3D, l: String, k: float) -> void:
	for f: String in ["index", "middle", "ring", "pinky", "thumb"]:
		var clave := f + l
		if not _ejes.has(clave):
			var j1 := sk.get_bone_global_rest(_id("%s_01_%s" % [f, l])).origin
			var j2 := sk.get_bone_global_rest(_id("%s_02_%s" % [f, l])).origin
			var lat := sk.get_bone_global_rest(_id("pinky_01_" + l)).origin - sk.get_bone_global_rest(_id("index_01_" + l)).origin
			var dirf := j2 - j1
			var eje := dirf.cross(lat).cross(dirf).normalized() * -1.0
			if f == "thumb":
				eje = dirf.cross(sk.get_bone_global_rest(_id("middle_01_" + l)).origin - sk.get_bone_global_rest(_id("hand_" + l)).origin).normalized()
			_ejes[clave] = eje
		var amp: Array = [0.35, 0.5, 0.6] if f == "thumb" else [1.15, 1.35, 0.9]
		for i in 3:
			var b := _id("%s_0%d_%s" % [f, i + 1, l])
			sk.set_bone_pose_rotation(b, sk.get_bone_pose_rotation(b).slerp(Quaternion(_ejes[clave], amp[i]), k))
