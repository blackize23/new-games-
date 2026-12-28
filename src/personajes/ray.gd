class_name Ray
extends Node3D
## Ray. Sigue las migas de su padre, da la mano, se encoge, habla. Los ausentes nunca lo miran.
## (Pista deliberada: véase STORY_BIBLE.md, «La pregunta de Ray».)

enum Modo { SEGUIR, MANO, QUIETO, IR }

var modo := Modo.QUIETO
var figura: Figura
var loco: Locomocion
var padre: Jugador
var mochila: Node3D
var miedo := 0.2  ## 0 calma .. 1 pánico
var distancia := 1.5

var _v := 0.0
var _junto := 0.0
var _destino := Vector3.ZERO
var _vmax := 1.5
var _rumbo_fin: Variant = null
var _llamado := false
var _paso := 0.0
var _mirar: Variant = null
var superficie := "madera"


func _ready() -> void:
	figura = Figura.new("ray")
	add_child(figura)
	loco = Locomocion.new(figura, ["caminar", "trote"], ["agachado"])
	add_child(loco)
	loco.cuerpo.pies = true
	mochila = Atrezo.crear("mochila")
	var sk := figura.esqueleto
	var pecho := sk.get_bone_global_rest(sk.find_bone("spine_03")).origin
	var cl := sk.get_bone_global_rest(sk.find_bone("neck_01")).origin
	figura.anclar("spine_03", mochila, Transform3D(Basis.from_euler(Vector3(0.08, 0, 0)).scaled(Vector3.ONE * 0.92), Vector3(0, (cl.y - pecho.y) * 0.55, -0.075)))
	mochila.visible = false
	if Juego.chaqueta_dada:
		figura.mostrar("Chaqueta", true)


func poner_mochila(si := true) -> void:
	mochila.visible = si


func seguir(j: Jugador) -> void:
	padre = j
	j.ray_ = self
	modo = Modo.SEGUIR
	loco.sostener("")


func quieto(clip := "") -> void:
	modo = Modo.QUIETO
	_v = 0.0
	loco.sostener(clip)


func colocar(pos: Vector3, rumbo: float) -> void:
	global_position = pos
	figura.rotation.y = rumbo
	_v = 0.0


func ir_a(pos: Vector3, v := 1.2, rumbo_final: Variant = null) -> void:
	if Pantalla.saltando:
		colocar(pos, rumbo_final if rumbo_final != null else figura.rotation.y)
		return
	loco.sostener("")
	modo = Modo.IR
	_destino = pos
	_vmax = v
	_rumbo_fin = rumbo_final
	var t := 0.0
	while modo == Modo.IR and t < 15.0:
		await get_tree().process_frame
		t += get_process_delta_time()
		if Pantalla.saltando:
			colocar(pos, rumbo_final if rumbo_final != null else figura.rotation.y)
			modo = Modo.QUIETO


func mirar(a: Variant, peso := 1.0) -> void:
	_mirar = a
	loco.cuerpo.mirar_peso = peso if a != null else 0.0


func llamar() -> void:
	_llamado = true
	Pantalla.decir("joe", "llamar_ray", 1.2)


func dar_mano(j: Jugador) -> void:
	padre = j
	modo = Modo.MANO
	loco.sostener("")


func soltar() -> void:
	if modo == Modo.MANO:
		modo = Modo.SEGUIR


func junto() -> bool:
	return _junto > 0.35


## Punto donde se encuentran las dos manos.
func punto_mano() -> Vector3:
	var a := padre.figura.pos_hueso("upperarm_l")
	var b := figura.pos_hueso("upperarm_r")
	var p := a.lerp(b, 0.62)
	p.y = padre.global_position.y + (0.74 if not padre.agachado else 0.55)
	return p + padre.frente() * (0.05 + sin(Time.get_ticks_msec() * 0.004) * 0.03 * minf(_v, 1.0))


func _process(delta: float) -> void:
	var antes := global_position
	var agachado := false
	match modo:
		Modo.SEGUIR: _seguir(delta)
		Modo.MANO:
			var f := padre.frente()
			var lado := Vector3(f.z, 0, -f.x)  # izquierda de Joe
			var meta := padre.global_position + lado * 0.5 + f * 0.06
			var q := PhysicsRayQueryParameters3D.create(padre.global_position + Vector3.UP * 0.6, meta + lado * 0.22 + Vector3.UP * 0.6, 1)
			if not get_world_3d().direct_space_state.intersect_ray(q).is_empty():
				meta = padre.global_position - f * 0.55 + lado * 0.12
			var d := meta - global_position
			var maxv := 3.4 if d.length() > 0.6 else 2.2
			global_position += d.limit_length(maxv * delta) if d.length() > 0.03 else Vector3.ZERO
			_junto = move_toward(_junto, 1.0 if d.length() < 0.45 else 0.0, delta * 4.0)
			if d.length() > 0.5:
				_girar(atan2(d.x, d.z), delta, 9.0)
			else:
				_girar(padre.rumbo(), delta, 7.0)
			agachado = padre.agachado
		Modo.IR:
			var d := _destino - global_position
			d.y = 0.0
			if d.length() < 0.08:
				if _rumbo_fin != null and absf(wrapf(float(_rumbo_fin) - figura.rotation.y, -PI, PI)) > 0.05:
					_girar(_rumbo_fin, delta, 7.0)
				else:
					modo = Modo.QUIETO
			else:
				_girar(atan2(d.x, d.z), delta, 8.0)
				global_position += d.normalized() * minf(_vmax * delta, d.length())
	if modo != Modo.MANO:
		_junto = 0.0
	if modo in [Modo.SEGUIR, Modo.MANO, Modo.IR]:
		_suelo(delta)
	var rec := Vector2(global_position.x - antes.x, global_position.z - antes.z).length() / maxf(delta, 0.0001)
	_v = lerpf(_v, minf(rec, 5.0), 1.0 - exp(-delta * 10.0))
	if modo == Modo.SEGUIR and padre:
		agachado = padre.agachado
	loco.mover(_v, agachado, delta)
	var c := loco.cuerpo
	c.brazo_peso["r"] = 0.95 if junto() else 0.0
	c.puno["r"] = 0.5 if junto() else 0.0
	if junto():
		c.brazo["r"] = punto_mano()
	c.temblar = clampf(miedo * 1.6 - 0.5, 0.0, 1.0) * (0.35 if junto() else 1.0)
	c.encorvar = miedo * 0.12
	if _mirar != null:
		c.mirar = _mirar.global_position + Vector3.UP * 1.55 if _mirar is Node3D else _mirar
	elif modo != Modo.QUIETO and padre:
		var t := fmod(Time.get_ticks_msec() * 0.001 + 3.0, 8.0)
		c.mirar_peso = 0.8 if t < 2.6 else 0.0
		c.mirar = padre.global_position + Vector3.UP * 1.6
	if _mirar == null:
		figura.expresar({"miedo": clampf(miedo * 0.8, 0.0, 0.8), "tristeza": 0.35})
	_pasos(delta)


func _girar(r: float, delta: float, k: float) -> void:
	figura.rotation.y = lerp_angle(figura.rotation.y, r, 1.0 - exp(-delta * k))


func _seguir(delta: float) -> void:
	if padre == null:
		return
	var d := padre.global_position.distance_to(global_position)
	var lejos := 1.0 if _llamado else distancia
	if d < lejos:
		_llamado = false
		if d < 0.55:
			var ap := global_position - padre.global_position
			ap.y = 0
			global_position += ap.normalized() * delta * 0.8
		return
	# miga más antigua que aún acerca
	var objetivo := padre.global_position
	for i in padre.camino.size():
		var m := padre.camino[i]
		if m.distance_to(global_position) < 0.3:
			objetivo = padre.camino[mini(i + 1, padre.camino.size() - 1)]
	if not padre.camino.is_empty() and d > 1.2:
		var mejor := -1
		for i in range(padre.camino.size() - 1, -1, -1):
			var m := padre.camino[i]
			var q := PhysicsRayQueryParameters3D.create(global_position + Vector3.UP * 0.55, m + Vector3.UP * 0.55, 1)
			if get_world_3d().direct_space_state.intersect_ray(q).is_empty():
				mejor = i
				break
		if mejor >= 0:
			objetivo = padre.camino[mejor]
	var dir := objetivo - global_position
	dir.y = 0.0
	if dir.length() < 0.05:
		return
	var vj := Vector2(padre.velocity.x, padre.velocity.z).length()
	var v := clampf(vj + (d - lejos) * 1.4, 0.7, 4.4)
	_girar(atan2(dir.x, dir.z), delta, 9.0)
	global_position += dir.normalized() * minf(v * delta, dir.length())
	if d > 14.0:
		global_position = padre.global_position - padre.frente() * 1.2


func _suelo(delta: float) -> void:
	var p := global_position
	var q := PhysicsRayQueryParameters3D.create(p + Vector3.UP * 0.8, p + Vector3.DOWN * 1.2, 1)
	var r := get_world_3d().direct_space_state.intersect_ray(q)
	if not r.is_empty():
		global_position.y = lerpf(p.y, r.position.y, 1.0 - exp(-delta * 14.0))


func _pasos(delta: float) -> void:
	if _v < 0.3:
		return
	_paso += _v * delta / 0.42
	if _paso >= 1.0:
		_paso -= 1.0
		Sonido.sfx("paso_" + superficie, global_position, -15.0, 0.12, 9.0)
