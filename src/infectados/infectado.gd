class_name Infectado
extends CharacterBody3D
## Los ausentes. No cazan por vista ni por ruido: sienten la culpa que Joe calla.
## Vagar → Observar (se detienen y lo miran) → Seguir (hacia su voz) → Embestir. Un recuerdo los distrae.
## "No están nunca muertos del todo": pasado un tiempo, se levantan.

signal cayo(yo: Infectado)
signal alertado(yo: Infectado)

enum Estado { VAGAR, OBSERVAR, SEGUIR, EMBESTIR, RECUERDO, ATURDIDO, CAIDO, LEVANTA, GUION }

var tipo := "inf_a"
var estado := Estado.VAGAR
var figura: Figura
var cuerpo: AjusteCorporal
var atencion := 0.0
var ronda: Array[Vector3] = []  ## puntos entre los que deriva
var se_levanta := true
var sordo := false  ## inmóvil de decorado
var marcha := "arrastra"
var vida := 3
var zona := AABB()  ## si tiene volumen, no persigue a Joe fuera de ella
var prisa := 1.0  ## multiplica la velocidad de embestida (persecuciones)

var _nav: NavigationAgent3D
var _obj: Jugador
var _t := 0.0
var _ix := 0
var _clip := ""
var _cad := 0.0
var _v := Vector3.ZERO
var _rec: RecuerdoSuelo
var _suena := randf_range(1.0, 5.0)
var _golpeando := false
var _casa := Vector3.ZERO
var _col: CollisionShape3D
var _sangre := 0.0


static func crear(padre: Node, tipo_: String, pos: Vector3, rumbo := 0.0, puntos: Array[Vector3] = []) -> Infectado:
	var i := Infectado.new()
	i.tipo = tipo_
	i.ronda = puntos
	padre.add_child(i)
	i.global_position = pos
	i._casa = pos
	i.figura.rotation.y = rumbo
	return i


func _ready() -> void:
	add_to_group("infectados")
	collision_layer = 4
	collision_mask = 1 | 2 | 4
	vida = int(Juego.num("inf_vida"))
	_col = CollisionShape3D.new()
	var f := CapsuleShape3D.new()
	f.radius = 0.25
	f.height = 1.7
	_col.shape = f
	_col.position.y = 0.86
	add_child(_col)
	figura = Figura.new(tipo)
	add_child(figura)
	cuerpo = AjusteCorporal.new()
	figura.esqueleto.add_child(cuerpo)
	cuerpo.pies = true
	marcha = {"inf_a": "arrastra", "inf_b": "lento", "inf_c": "herido", "tom": "arrastra"}.get(tipo, "arrastra")
	figura.expresar({"boca_abierta": randf_range(0.15, 0.5), "miedo": 0.3} if tipo != "inf_c" else {"sonrisa": 1.0, "miedo": 0.35})
	_nav = NavigationAgent3D.new()
	_nav.path_desired_distance = 0.45
	_nav.target_desired_distance = 0.6
	_nav.avoidance_enabled = false
	add_child(_nav)
	_poner("idle", randf_range(0.7, 1.1))
	figura.anim.seek(randf() * 5.0)
	_t = randf_range(1.0, 6.0)


func vivo() -> bool:
	return not estado in [Estado.CAIDO, Estado.LEVANTA]


func _poner(clip: String, vel := 1.0, mezcla := 0.35) -> void:
	if _clip != clip:
		_clip = clip
		figura.anim.play(clip, mezcla)
	figura.anim.speed_scale = vel


func fijar(e: Estado) -> void:
	if estado == e:
		return
	estado = e
	_t = 0.0
	match e:
		Estado.OBSERVAR:
			if randf() < 0.6:
				Sonido.sfx("inf_alerta", _boca(), -8.0)
		Estado.SEGUIR:
			Sonido.sfx("inf_alerta", _boca(), -2.0)
			alertado.emit(self)
		Estado.EMBESTIR:
			Sonido.sfx("inf_ataque", _boca(), 0.0)
			_cad = 0.35


func _boca() -> Vector3:
	return global_position + Vector3.UP * 1.5


## Cuánto siente a Joe: 0 nada … 1 pleno. Función pura, probada en tests/unit.
static func percepcion(distancia: float, radio: float) -> float:
	if radio <= 0.0 or distancia >= radio:
		return 0.0
	return clampf(1.0 - distancia / radio, 0.0, 1.0) * 0.75 + 0.25


func _physics_process(delta: float) -> void:
	if estado == Estado.GUION:
		return
	if _obj == null:
		_obj = get_tree().get_first_node_in_group("jugador") as Jugador
	_t += delta
	_cad = maxf(0.0, _cad - delta)
	_sonar(delta)
	if sordo:
		return
	if estado == Estado.CAIDO:
		if se_levanta and _t > Juego.num("inf_levanta_s"):
			estado = Estado.LEVANTA
			_t = 0.0
			_poner("levanta", 0.7)
		return
	if estado == Estado.LEVANTA:
		if _t > figura.duracion_de("levanta") / 0.7:
			vida = maxi(1, int(Juego.num("inf_vida")) - 1)
			_col.disabled = false
			fijar(Estado.OBSERVAR)
		return
	if estado == Estado.ATURDIDO:
		_mover(Vector3.ZERO, 0.0, delta)
		if _t > 0.8:
			fijar(Estado.EMBESTIR if _obj and _obj.vivo() else Estado.VAGAR)
		return
	# camino de un recuerdo, Joe no existe para él: se rozan en un vano sin bloquearse
	collision_layer = 0 if estado == Estado.RECUERDO else 4
	collision_mask = 1 if estado == Estado.RECUERDO else 7
	_sentir(delta)
	match estado:
		Estado.VAGAR: _vagar(delta)
		Estado.OBSERVAR:
			_mover(Vector3.ZERO, 0.0, delta)
			_encarar(_obj.global_position, delta, 1.3)
			_poner("mira", 0.8, 0.8)
			cuerpo.mirar = _obj.global_position + Vector3.UP * 1.55
			cuerpo.mirar_peso = 1.0
			if atencion >= 1.0: fijar(Estado.SEGUIR)
			elif atencion <= 0.02: fijar(Estado.VAGAR)
		Estado.SEGUIR:
			var d := global_position.distance_to(_obj.global_position)
			_ir(_obj.global_position, Juego.num("inf_vel_seguir"), delta)
			cuerpo.mirar = _obj.global_position + Vector3.UP * 1.55
			cuerpo.mirar_peso = 1.0
			if atencion <= 0.3: fijar(Estado.OBSERVAR)
			elif d < Juego.num("inf_dist_embestir") and _libre(_obj.global_position): fijar(Estado.EMBESTIR)
		Estado.EMBESTIR: _embestir(delta)
		Estado.RECUERDO: _con_recuerdo(delta)


func _sentir(delta: float) -> void:
	if _obj == null or not _obj.vivo() or _obj.modo == Jugador.Modo.GUION:
		atencion = move_toward(atencion, 0.0, delta * 0.2)
		if estado in [Estado.SEGUIR, Estado.EMBESTIR] and _obj and not _obj.vivo():
			fijar(Estado.VAGAR)
		return
	if zona.has_volume() and not zona.has_point(_obj.global_position + Vector3.UP * 0.5):
		atencion = move_toward(atencion, 0.0, delta * 0.8)
		if estado in [Estado.SEGUIR, Estado.EMBESTIR, Estado.OBSERVAR] and not _golpeando:
			fijar(Estado.VAGAR)
		return
	var d := global_position.distance_to(_obj.global_position)
	var radio := Juego.radio_culpa() * (0.8 if _obj.agachado else 1.0)
	var p := percepcion(d, radio)
	if absf(_obj.global_position.y - global_position.y) > 2.5:
		p = 0.0
	var cerca := Juego.num("inf_vision_cerca") * (0.6 if _obj.de_la_mano else 1.0)
	if d < cerca and _libre(_obj.global_position):
		p = maxf(p, 0.9)
	if p > 0.0:
		atencion = minf(1.25, atencion + p * Juego.num("inf_atencion_sube") * Juego.dureza() * delta)
	else:
		atencion = maxf(0.0, atencion - Juego.num("inf_atencion_baja") * delta)
	if estado in [Estado.VAGAR, Estado.OBSERVAR, Estado.SEGUIR, Estado.EMBESTIR] and not _golpeando:
		for r: RecuerdoSuelo in get_tree().get_nodes_in_group("recuerdos"):
			if r.queda > 1.0 and global_position.distance_to(r.global_position) < Juego.num("recuerdo_radio"):
				_rec = r
				fijar(Estado.RECUERDO)
				return
	if estado == Estado.VAGAR and atencion > 0.22:
		fijar(Estado.OBSERVAR)


func _vagar(delta: float) -> void:
	cuerpo.mirar_peso = 0.0
	if ronda.is_empty():
		if global_position.distance_to(_casa) > 1.5:
			_ir(_casa, Juego.num("inf_vel_deriva"), delta)
		else:
			_mover(Vector3.ZERO, 0.0, delta)
			_poner("idle", 0.85, 0.7)
		return
	if _t < 0.0:
		_mover(Vector3.ZERO, 0.0, delta)
		_poner("idle", 0.85, 0.7)
		return
	var p := ronda[_ix % ronda.size()]
	if global_position.distance_to(p) < 0.7:
		_ix += 1
		_t = -randf_range(3.0, 8.0)
	else:
		_ir(p, Juego.num("inf_vel_deriva"), delta)


func _embestir(delta: float) -> void:
	var d := global_position.distance_to(_obj.global_position)
	cuerpo.mirar = _obj.global_position + Vector3.UP * 1.5
	cuerpo.mirar_peso = 1.0
	if _golpeando:
		_mover(Vector3.ZERO, 0.0, delta)
		_encarar(_obj.global_position, delta, 4.0)
		return
	if d < Juego.num("inf_dist_golpe") + 0.1:
		_mover(Vector3.ZERO, 0.0, delta)
		_encarar(_obj.global_position, delta, 6.0)
		if _cad <= 0.0:
			_golpear()
	else:
		_ir(_obj.global_position, Juego.num("inf_vel_embestir") * prisa * (0.9 + 0.1 * Juego.dureza()), delta)
	if d > Juego.num("inf_dist_embestir") * 2.0 and atencion < 0.6:
		fijar(Estado.SEGUIR)


func _golpear() -> void:
	_golpeando = true
	_cad = Juego.num("inf_cadencia")
	# los brazos salen a buscarlo: IK hacia el pecho de Joe
	Sonido.sfx("inf_ataque", _boca(), -3.0)
	figura.expresar({"boca_abierta": 1.0, "ira": 0.8})
	var t := 0.0
	while t < 0.62 and estado == Estado.EMBESTIR and is_inside_tree():
		t += get_process_delta_time()
		var pecho := _obj.global_position + Vector3.UP * 1.32
		cuerpo.brazo["l"] = pecho + figura.global_transform.basis.x * 0.12
		cuerpo.brazo["r"] = pecho - figura.global_transform.basis.x * 0.12
		var k := smoothstep(0.1, 0.5, t)
		cuerpo.brazo_peso = {"l": k, "r": k}
		cuerpo.inclinar = Vector2(0.32 * k, 0)
		await get_tree().process_frame
	if not is_inside_tree():
		return
	if estado == Estado.EMBESTIR and global_position.distance_to(_obj.global_position) < Juego.num("inf_dist_golpe") + 0.45:
		_obj.herir(Juego.num("dano_infectado"), global_position)
	cuerpo.brazo_peso = {"l": 0.0, "r": 0.0}
	cuerpo.inclinar = Vector2.ZERO
	figura.expresar({"boca_abierta": 0.4, "miedo": 0.3} if tipo != "inf_c" else {"sonrisa": 1.0})
	_golpeando = false


signal ante_recuerdo(nombre: String)


func _con_recuerdo(delta: float) -> void:
	if _rec == null or not is_instance_valid(_rec) or _rec.queda <= 0.0:
		atencion = 0.0
		fijar(Estado.VAGAR)
		return
	var d := _rec.global_position - global_position
	d.y = 0
	cuerpo.mirar = _rec.global_position
	cuerpo.mirar_peso = 1.0
	if d.length() > 0.95:
		_ir(_rec.global_position, Juego.num("inf_vel_seguir") * 1.15, delta)
	else:
		_mover(Vector3.ZERO, 0.0, delta)
		_encarar(_rec.global_position, delta, 3.0)
		if _clip != "agachado_come":
			ante_recuerdo.emit(_rec.nombre)
		_poner("agachado_come", 0.5, 0.9)


func recibir(cuanto: int, dir: Vector3) -> void:
	if not vivo():
		return
	vida -= cuanto
	_v = dir * 2.4
	atencion = 1.25
	Sonido.sfx("hierro_carne", _boca())
	Salpicadura.crear(get_parent(), _boca() - dir * 0.05, dir)
	if vida <= 0:
		caer()
	else:
		estado = Estado.ATURDIDO
		_t = 0.0
		_golpeando = false
		cuerpo.brazo_peso = {"l": 0.0, "r": 0.0}
		_clip = ""
		_poner("golpeado", 1.35, 0.08)


func caer(suma := true) -> void:
	estado = Estado.CAIDO
	_t = 0.0
	_golpeando = false
	atencion = 0.0
	cuerpo.brazo_peso = {"l": 0.0, "r": 0.0}
	cuerpo.mirar_peso = 0.0
	cuerpo.inclinar = Vector2.ZERO
	_col.set_deferred("disabled", true)
	_clip = ""
	_poner("muere", 1.2, 0.1)
	Sonido.sfx("inf_muerte", _boca())
	if suma:
		Juego.bajas += 1
		Juego.culpa += Juego.num("culpa_matar")
	cayo.emit(self)


## Deja al ausente ya en el suelo (al cargar partida o preparar una escena).
func yacer() -> void:
	estado = Estado.CAIDO
	se_levanta = false
	_col.set_deferred("disabled", true)
	figura.anim.play("muere")
	figura.anim.seek(figura.duracion_de("muere") - 0.02, true)
	figura.anim.pause()


func _libre(p: Vector3) -> bool:
	var q := PhysicsRayQueryParameters3D.create(_boca(), p + Vector3.UP * 1.2, 1)
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


func _encarar(p: Vector3, delta: float, k: float) -> void:
	var d := p - global_position
	if Vector2(d.x, d.z).length() > 0.05:
		figura.rotation.y = lerp_angle(figura.rotation.y, atan2(d.x, d.z), 1.0 - exp(-delta * k))


func _ir(p: Vector3, v: float, delta: float) -> void:
	_nav.target_position = p
	var s := _nav.get_next_path_position() if not _nav.is_navigation_finished() else p
	var d := s - global_position
	d.y = 0
	if d.length() < 0.05:
		d = p - global_position
		d.y = 0
	var dir := d.normalized()
	# separación entre ausentes
	for o: Node3D in get_tree().get_nodes_in_group("infectados"):
		if o != self and o.vivo():
			var ap := global_position - o.global_position
			ap.y = 0
			if ap.length() < 0.9 and ap.length() > 0.01:
				dir += ap.normalized() * (0.9 - ap.length())
	_mover(dir.normalized(), v, delta)
	_encarar(global_position + dir, delta, 3.2)
	var clip := "embiste" if v > 1.8 else marcha
	_poner(clip, clampf(Vector2(velocity.x, velocity.z).length() / maxf(figura.velocidad_de(clip), 0.1), 0.4, 2.6), 0.4)


func _mover(dir: Vector3, v: float, delta: float) -> void:
	_v = _v.lerp(dir * v, 1.0 - exp(-delta * 5.0))
	velocity.x = _v.x
	velocity.z = _v.z
	velocity.y = velocity.y - 14.0 * delta if not is_on_floor() else -0.4
	move_and_slide()


func _sonar(delta: float) -> void:
	if not vivo():
		return
	_suena -= delta
	if _suena <= 0.0:
		_suena = randf_range(3.5, 9.0)
		Sonido.sfx("inf_idle", _boca(), -7.0, 0.1, 14.0)
	var v := Vector2(velocity.x, velocity.z).length()
	if v > 0.15:
		_sangre += v * delta
		if _sangre > 0.9:
			_sangre = 0.0
			Sonido.sfx("inf_arrastre", global_position, -11.0, 0.1, 10.0)
