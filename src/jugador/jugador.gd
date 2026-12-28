class_name Jugador
extends CharacterBody3D
## Joe. Movimiento con inercia, cámara al hombro, culpa, combate torpe y la mano de Ray.

signal murio
signal golpeo(objetivo: Node3D)

enum Modo { LIBRE, GUION }

const ATAQUES := [["ataque_1", 0.42], ["ataque_2", 0.45], ["ataque_3", 0.45]]

var modo := Modo.LIBRE
var figura: Figura
var loco: Locomocion
var ray_: Ray = null
var de_la_mano := false
var agachado := false
var interior := false
var puede_correr := true
var puede_mano := true
var puede_atacar := true
var habla_consigo := true  ## la culpa crece sola
var superficie := "madera"
var consuelo: Variant = null  ## [Vector3, radio]: lugar donde la voz de Ray llega y la culpa afloja
var camino: Array[Vector3] = []  ## migas para Ray

var _brazo: SpringArm3D
var _pivote: Node3D
var _cam: Camera3D
var _montura: Node3D
var _lejos := 1.5  ## distancia real suavizada de la cámara: se acerca de golpe, se aleja despacio
var _yaw := 0.0
var _pitch := -0.08
var _vel := Vector3.ZERO
var _corriendo := false
var _atacando := 0.0
var _combo := 0
var _aturdido := 0.0
var _invul := 0.0
var _muerto := false
var _paso := 0.0
var _hierro: Node3D
var _luz: SpotLight3D
var _luz_nodo: Node3D
var _temblor := 0.0
var _hombro := 0.42
var _dist := 2.2
var _alto := 1.55
var _fov := 58.0
var _mira_bajo := 0.0
var _inter: Interactuable = null
var _ir_a: Variant = null
var _mirar_a: Variant = null
var _sin_golpe := 0.0
var _yaw_ant := 0.0


func _ready() -> void:
	add_to_group("jugador")
	collision_layer = 2
	collision_mask = 1 | 4
	var c := CollisionShape3D.new()
	var f := CapsuleShape3D.new()
	f.radius = 0.27
	f.height = 1.75
	c.shape = f
	c.position.y = 0.88
	add_child(c)
	floor_snap_length = 0.35
	wall_min_slide_angle = 0.0  # resbalar por las esquinas en vez de clavarse
	floor_max_angle = deg_to_rad(50)
	figura = Figura.new("joe")
	add_child(figura)
	loco = Locomocion.new(figura, ["caminar", "caminar_normal", "trote"], ["agachado"])
	add_child(loco)
	loco.cuerpo.pies = true
	figura.expresar({"tristeza": 0.35, "entorna": 0.15})
	if Juego.chaqueta_dada:
		quitar_chaqueta()
	_pivote = Node3D.new()
	add_child(_pivote)
	_pivote.top_level = true
	_brazo = SpringArm3D.new()
	_brazo.collision_mask = 1
	var esf := SphereShape3D.new()
	esf.radius = 0.16
	_brazo.shape = esf
	_brazo.margin = 0.05
	_brazo.add_excluded_object(get_rid())
	_pivote.add_child(_brazo)
	_cam = Camera3D.new()
	_cam.near = 0.05
	_cam.far = 260.0
	_cam.attributes = CameraAttributesPractical.new()
	# el SpringArm3D reescribe cada cuadro la posición de su hijo directo: la cámara cuelga de una montura
	_montura = Node3D.new()
	_brazo.add_child(_montura)
	_montura.add_child(_cam)
	_hierro = Atrezo.crear("barra_hierro")
	figura.anclar("hand_r", _hierro, _agarre("r"))
	_hierro.visible = Juego.hierro
	_luz_nodo = Node3D.new()
	add_child(_luz_nodo)
	_luz = SpotLight3D.new()
	_luz.light_color = Color(1.0, 0.86, 0.66)
	_luz.light_energy = 5.5
	_luz.spot_range = 17.0
	_luz.spot_angle = 27.0
	_luz.spot_attenuation = 1.1
	_luz.spot_angle_attenuation = 1.4
	_luz.shadow_enabled = true
	_luz.light_volumetric_fog_energy = 0.7
	_luz.light_size = 0.04
	_luz.visible = false
	# va prendida al pecho: su propio cuerpo no debe hacerle sombra (capa 2, fuera de la máscara de la linterna)
	for m: MeshInstance3D in figura.find_children("*", "MeshInstance3D", true, false):
		m.layers = 2
	_luz.shadow_caster_mask = 0xFFFFF & ~2
	_luz_nodo.add_child(_luz)
	orientar(rotation.y)


## Transform local del puño: +Y del objeto sale por el lado del pulgar.
func _agarre(l: String) -> Transform3D:
	var sk := figura.esqueleto
	var g := func(n: String) -> Vector3: return sk.get_bone_global_rest(sk.find_bone(n + "_" + l)).origin
	var m: Vector3 = g.call("hand")
	var y: Vector3 = ((g.call("index_01") as Vector3) - (g.call("pinky_01") as Vector3)).normalized()
	var x: Vector3 = ((g.call("middle_01") as Vector3) - m).normalized()
	var z := x.cross(y).normalized()
	x = y.cross(z)
	var palma := -z if l == "r" else z
	return Transform3D(Basis(x, y, z), ((g.call("middle_01") as Vector3) - m) * 0.95 + palma * 0.022)


func orientar(rumbo: float) -> void:
	rotation.y = 0.0
	figura.rotation.y = rumbo
	_yaw = rumbo + PI
	_pitch = -0.08
	_pivote.global_position = global_position + Vector3.UP * _alto


func camara_juego() -> Camera3D:
	_actualizar_camara(1.0)
	return _cam


func rumbo() -> float:
	return figura.rotation.y


func frente() -> Vector3:
	return Vector3(sin(figura.rotation.y), 0, cos(figura.rotation.y))


func quitar_chaqueta() -> void:
	figura.mostrar("Ropa", false)
	figura.mostrar("Camisa", true)


func dar_hierro(si := true) -> void:
	Juego.hierro = si
	_hierro.visible = si


func ver_hierro(si: bool) -> void:
	_hierro.visible = si and Juego.hierro


func encender_linterna(si: bool, suena := true) -> void:
	if _luz.visible != si:
		_luz.visible = si
		if suena:
			Sonido.sfx("linterna_click", global_position + Vector3.UP, -4.0)


func temblor(k: float) -> void:
	_temblor = maxf(_temblor, k * (0.25 if Ajustes.v("acceso", "reducir_temblor") else 1.0))


# ---------------------------------------------------------------- guion
func guion(si: bool) -> void:
	modo = Modo.GUION if si else Modo.LIBRE
	_ir_a = null
	_mirar_a = null
	velocity = Vector3.ZERO
	_vel = Vector3.ZERO
	_corriendo = false
	Pantalla.ocultar_aviso()
	if si:
		agachado = false


## Pone un objeto del atrezo en su puño derecho y lo devuelve; quien llama lo libera.
func empunar(objeto: String) -> Node3D:
	var n := Atrezo.crear(objeto)
	figura.anclar("hand_r", n, _agarre("r"))
	return n


func colocar(pos: Vector3, rumbo_: float) -> void:
	global_position = pos
	_vel = Vector3.ZERO
	orientar(rumbo_)
	camino.clear()


## Camina en línea recta hasta `pos` (en guion). `v` m/s.
func ir_a(pos: Vector3, v := 1.2, rumbo_final: Variant = null) -> void:
	if Pantalla.saltando:
		global_position = Vector3(pos.x, global_position.y, pos.z)
		if rumbo_final != null:
			figura.rotation.y = rumbo_final
		return
	_ir_a = [pos, v]
	var limite := 0.0
	while _ir_a != null and limite < 12.0:
		await get_tree().physics_frame
		limite += get_physics_process_delta_time()
		if Pantalla.saltando:
			global_position = Vector3(pos.x, global_position.y, pos.z)
			break
	_ir_a = null
	if rumbo_final != null:
		await girar_a(rumbo_final)


func girar_a(r: float, vel := 5.0) -> void:
	var t := 0.0
	while absf(wrapf(r - figura.rotation.y, -PI, PI)) > 0.03 and t < 2.5 and not Pantalla.saltando:
		figura.rotation.y = lerp_angle(figura.rotation.y, r, 1.0 - exp(-get_process_delta_time() * vel))
		t += get_process_delta_time()
		await get_tree().process_frame
	figura.rotation.y = r


func mirar(a: Variant, peso := 1.0) -> void:
	_mirar_a = a
	loco.cuerpo.mirar_peso = peso if a != null else 0.0


# ---------------------------------------------------------------- bucle
func _unhandled_input(ev: InputEvent) -> void:
	if modo != Modo.LIBRE or _muerto:
		return
	if ev is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		var s := 0.0021 * float(Ajustes.v("controles", "sensibilidad"))
		_yaw -= ev.relative.x * s
		_pitch -= ev.relative.y * s * (-1.0 if Ajustes.v("controles", "invertir_y") else 1.0)
	if ev.is_action_pressed("agachar"):
		agachado = not agachado if Ajustes.v("controles", "agachar_alternar") else true
		Sonido.sfx("ropa", global_position + Vector3.UP * 0.6, -8.0)
	elif ev.is_action_released("agachar") and not Ajustes.v("controles", "agachar_alternar"):
		agachado = false
	elif ev.is_action_pressed("mano"):
		if de_la_mano:
			soltar_mano()
		else:
			coger_mano()
	elif ev.is_action_released("mano") and not Ajustes.v("controles", "mano_alternar"):
		soltar_mano()
	elif ev.is_action_pressed("atacar"):
		atacar()
	elif ev.is_action_pressed("linterna") and Juego.linterna:
		encender_linterna(not _luz.visible)
	elif ev.is_action_pressed("recuerdo_sig") and Juego.recuerdos.size() > 1:
		Juego.recuerdo_activo = (Juego.recuerdo_activo + 1) % Juego.recuerdos.size()
		Pantalla.refrescar_recuerdos()
		Sonido.sfx("ui_mover", null, -6.0)
	elif ev.is_action_pressed("recuerdo"):
		soltar_recuerdo()


func coger_mano() -> void:
	if ray_ == null or not puede_mano or de_la_mano or _atacando > 0.0:
		return
	if ray_.global_position.distance_to(global_position) > 3.2:
		ray_.llamar()
		return
	de_la_mano = true
	_corriendo = false
	ray_.dar_mano(self)
	Sonido.sfx("mano_coger", global_position + Vector3.UP * 0.8, -2.0)
	Ajustes.vibrar(0.15, 0.0, 0.18)


func soltar_mano() -> void:
	if not de_la_mano:
		return
	de_la_mano = false
	if ray_:
		ray_.soltar()
	Sonido.sfx("mano_soltar", global_position + Vector3.UP * 0.8, -4.0)


func soltar_recuerdo() -> void:
	if Juego.recuerdos.is_empty() or _atacando > 0.0 or _aturdido > 0.0 or get_tree().get_nodes_in_group("infectados").is_empty():
		return
	var r := Juego.dejar_recuerdo()
	Juego.culpa += Juego.num("culpa_recuerdo")
	loco.accion("coger", 1.5)
	_aturdido = 1.1
	RecuerdoSuelo.crear(get_parent(), r, global_position + frente() * 0.55)
	Pantalla.decir("", "dejar_" + r)


func atacar() -> void:
	if not Juego.hierro or not puede_atacar or _atacando > 0.0 or _aturdido > 0.0:
		return
	if de_la_mano:
		soltar_mano()
	agachado = false
	var a: Array = ATAQUES[_combo % ATAQUES.size()]
	_combo += 1
	# corrige el rumbo hacia el enemigo más próximo
	var mejor: Node3D = null
	var md := 2.6
	for i: Node3D in get_tree().get_nodes_in_group("infectados"):
		if i.vivo() and i.global_position.distance_to(global_position) < md:
			md = i.global_position.distance_to(global_position)
			mejor = i
	if mejor:
		var d := mejor.global_position - global_position
		figura.rotation.y = lerp_angle(figura.rotation.y, atan2(d.x, d.z), 0.85)
		_vel = d.normalized() * minf(2.2, maxf(0.0, md - 0.9) * 3.5)
	else:
		figura.rotation.y = lerp_angle(figura.rotation.y, _yaw + PI, 0.6)
		_vel = frente() * 0.8
	var dur := loco.accion(a[0], 1.25, 0.08, 0.25)
	_atacando = dur * 0.86
	figura.expresar({"ira": 1.0, "boca_abierta": 0.35})
	Sonido.sfx("hierro_aire", global_position + Vector3.UP * 1.3, 0.0)
	await get_tree().create_timer(dur * a[1], false).timeout
	if _muerto or not is_inside_tree():
		return
	var dado := false
	for i: Node3D in get_tree().get_nodes_in_group("infectados"):
		var d := i.global_position - global_position
		d.y = 0.0
		if i.vivo() and d.length() < 1.75 and (d.length() < 0.6 or frente().dot(d.normalized()) > 0.35):
			i.recibir(1, d.normalized())
			dado = true
			golpeo.emit(i)
	if dado:
		temblor(0.5)
		Ajustes.vibrar(0.5, 0.7, 0.16)
		Engine.time_scale = 0.08
		await get_tree().create_timer(0.055, true, false, true).timeout
		Engine.time_scale = 1.0
	figura.expresar({"tristeza": 0.35, "ira": 0.3})


func herir(cuanto: float, desde: Vector3) -> void:
	if _invul > 0.0 or _muerto or modo == Modo.GUION:
		return
	Juego.salud -= cuanto * Juego.dureza()
	Juego.culpa += Juego.num("culpa_golpe")
	_invul = 0.9
	_sin_golpe = 0.0
	_aturdido = 0.45
	soltar_mano()
	var d := global_position - desde
	d.y = 0
	_vel = d.normalized() * 2.6
	loco.accion("tambalea", 1.6)
	Sonido.sfx("golpe_joe", global_position + Vector3.UP * 1.4)
	Pantalla.golpe()
	temblor(0.8)
	Ajustes.vibrar(0.8, 0.9, 0.3)
	if Juego.salud <= 0.0:
		morir()


func morir() -> void:
	if _muerto:
		return
	_muerto = true
	Juego.muertes += 1
	loco.accion("cae", 1.0, 0.1, 9.0)
	murio.emit()


func vivo() -> bool:
	return not _muerto


func _physics_process(delta: float) -> void:
	_atacando = maxf(0.0, _atacando - delta)
	_aturdido = maxf(0.0, _aturdido - delta)
	_invul = maxf(0.0, _invul - delta)
	_sin_golpe += delta
	var deseo := Vector3.ZERO
	var vmax := 0.0
	if modo == Modo.LIBRE and not _muerto and _aturdido <= 0.0 and not Pantalla.eligiendo():
		var e := Input.get_vector("mover_izquierda", "mover_derecha", "mover_adelante", "mover_atras")
		if e.length() > 0.12:
			deseo = (Basis(Vector3.UP, _yaw) * Vector3(e.x, 0, e.y))
		if Ajustes.v("controles", "correr_alternar"):
			if Input.is_action_just_pressed("correr"):
				_corriendo = not _corriendo
			if deseo.length() < 0.2:
				_corriendo = false
		else:
			_corriendo = Input.is_action_pressed("correr")
		var corre := _corriendo and puede_correr and not de_la_mano and _atacando <= 0.0 and deseo.length() > 0.3
		if corre:
			agachado = false
		vmax = Juego.num("vel_casa") if interior else Juego.num("vel_caminar")
		if corre: vmax = Juego.num("vel_correr") * (0.62 if interior else 1.0)
		elif de_la_mano: vmax = Juego.num("vel_mano_agachado") if agachado else Juego.num("vel_mano")
		elif agachado: vmax = Juego.num("vel_agachado")
		vmax *= clampf(deseo.length(), 0.0, 1.0) * (0.25 if _atacando > 0.0 else 1.0)
	elif _ir_a != null:
		var d: Vector3 = (_ir_a[0] as Vector3) - global_position
		d.y = 0.0
		if d.length() < 0.12:
			_ir_a = null
		else:
			deseo = d.normalized()
			vmax = minf(_ir_a[1], maxf(0.35, d.length() * 2.6))
	var meta := deseo.normalized() * vmax
	var k := Juego.num("aceleracion") if meta.length() > _vel.length() else Juego.num("frenado")
	_vel = _vel.move_toward(meta, k * delta) if _atacando <= 0.0 and _aturdido <= 0.0 else _vel.lerp(Vector3.ZERO, 1.0 - exp(-delta * 5.0))
	velocity.x = _vel.x
	velocity.z = _vel.z
	velocity.y = velocity.y - 14.0 * delta if not is_on_floor() else -0.5
	move_and_slide()
	var real := Vector2(velocity.x, velocity.z).length()
	if deseo.length() > 0.1 and _atacando <= 0.0:
		var r := atan2(deseo.x, deseo.z)
		figura.rotation.y = lerp_angle(figura.rotation.y, r, 1.0 - exp(-delta * Juego.num("giro") * (0.75 if real > 2.5 else 1.0)))
	# inercia corporal: se inclina al acelerar y en las curvas
	var gir := wrapf(figura.rotation.y - _yaw_ant, -PI, PI) / maxf(delta, 0.001)
	_yaw_ant = figura.rotation.y
	loco.cuerpo.inclinar = Vector2(clampf((meta.length() - real) * 0.05 + real * 0.022, -0.12, 0.2), clampf(-gir * real * 0.018, -0.16, 0.16))
	loco.cuerpo.respirar = 1.0 + Juego.culpa * 0.02
	loco.cuerpo.temblar = smoothstep(55.0, 100.0, Juego.culpa) * (0.0 if de_la_mano else 1.0)
	loco.mover(real, agachado, delta)
	_pasos(real, delta)
	_migas()
	_emociones(delta, real)
	_mano(delta)
	if modo == Modo.LIBRE and not _muerto:
		_interaccion(delta)
	var p := global_position
	RenderingServer.global_shader_parameter_set("culpa_pos", p)


func _pasos(v: float, delta: float) -> void:
	if v < 0.25 or not is_on_floor():
		_paso = 0.3
		return
	var zancada := 0.62 if v < 1.8 else 1.05
	_paso += v * delta / zancada
	if _paso >= 1.0:
		_paso -= 1.0
		var vol := -13.0 if agachado else (-6.0 if v < 2.0 else -1.0)
		Sonido.sfx("paso_" + superficie, global_position, vol, 0.09, 12.0)
		if randf() < 0.3:
			Sonido.sfx("ropa", global_position + Vector3.UP, vol - 8.0)


func _migas() -> void:
	if camino.is_empty() or camino[-1].distance_to(global_position) > 0.35:
		camino.append(global_position)
		if camino.size() > 60:
			camino.pop_front()


func _emociones(delta: float, v: float) -> void:
	if not habla_consigo or _muerto:
		return
	var d := 0.0
	if consuelo != null and global_position.distance_to(consuelo[0]) < float(consuelo[1]):
		d = Juego.num("culpa_consuelo")
	elif de_la_mano:
		d = Juego.num("culpa_mano")
		if ausente_a_menos_de(4.0):
			d += Juego.num("culpa_cerca")
	else:
		d = Juego.num("culpa_por_segundo") * Juego.dureza()
		if v > 2.4: d += Juego.num("culpa_correr")
		if ausente_a_menos_de(3.8):
			d += Juego.num("culpa_cerca")
		if agachado: d *= Juego.num("culpa_agachado")
	if d > 0.0:
		Juego.culpa += d * delta
	elif Juego.culpa > Juego.suelo_culpa():
		Juego.culpa = maxf(Juego.suelo_culpa(), Juego.culpa + d * delta)
	if _sin_golpe > 5.0 and Juego.salud < 100.0:
		Juego.salud += Juego.num("regeneracion_mano" if de_la_mano else "regeneracion") * delta


## ¿Hay algún ausente en pie a menos de `m` metros?
func ausente_a_menos_de(m: float) -> bool:
	for i: Infectado in get_tree().get_nodes_in_group("infectados"):
		if i.vivo() and i.global_position.distance_to(global_position) < m:
			return true
	return false


func _mano(delta: float) -> void:
	var c := loco.cuerpo
	c.puno["r"] = 0.95 if _hierro.visible else 0.0
	c.puno["l"] = 0.55 if de_la_mano else 0.0
	c.brazo_peso["l"] = 0.9 if de_la_mano and ray_ != null and ray_.junto() else 0.0
	if de_la_mano and ray_:
		c.brazo["l"] = ray_.punto_mano()
	if _mirar_a != null:
		c.mirar = _mirar_a.global_position + Vector3.UP * 1.1 if _mirar_a is Node3D else _mirar_a
	elif modo == Modo.LIBRE:
		# mira lo que mira la cámara; de vez en cuando, a su hijo
		var hacia := _cam.global_position - _cam.global_transform.basis.z * 12.0
		if de_la_mano and ray_ and fmod(Juego.reloj, 9.0) < 2.2:
			hacia = ray_.global_position + Vector3.UP * 1.0
		elif _inter:
			hacia = _inter.global_position
		c.mirar = hacia
		c.mirar_peso = 0.75
	_luz_nodo.global_position = figura.pos_hueso("spine_03") + Vector3.UP * 0.12 + frente() * 0.26
	var dir := -_cam.global_transform.basis.z if modo == Modo.LIBRE else frente() + Vector3.DOWN * 0.12
	var b := Basis.looking_at(frente().lerp(dir, 0.75).normalized())
	_luz_nodo.global_basis = _luz_nodo.global_basis.slerp(b, 1.0 - exp(-delta * 9.0)).orthonormalized()


func _interaccion(delta: float) -> void:
	var mejor: Interactuable = null
	var mp := -1.0
	var ojo := _cam.global_position
	var dir := -_cam.global_transform.basis.z
	for i: Interactuable in get_tree().get_nodes_in_group("interactuable"):
		if not i.activo or not i.is_visible_in_tree():
			continue
		var d := i.global_position - (global_position + Vector3.UP * 0.9)
		if absf(d.y) > 1.6 or Vector2(d.x, d.z).length() > i.radio:
			continue
		var alin := dir.dot((i.global_position - ojo).normalized())
		if i.necesita_mirar and alin < 0.35 and frente().dot(d.normalized()) < 0.2:
			continue
		var p := alin + 1.5 - d.length() * 0.35
		if p > mp:
			mp = p
			mejor = i
	if mejor != _inter and _inter and is_instance_valid(_inter):
		_inter.progreso = 0.0
	_inter = mejor
	if mejor == null or Pantalla.eligiendo():
		Pantalla.quitar_aviso()
		return
	if mejor.sostener > 0.0:
		mejor.progreso = clampf(mejor.progreso + (delta if Input.is_action_pressed(mejor.accion) else -delta * 2.0) / mejor.sostener, 0.0, 1.0)
		if mejor.sostener > 2.0 and mejor.progreso > 0.03 and de_la_mano:
			soltar_mano()  # hacen falta las dos manos
		Pantalla.aviso(mejor.accion, Textos.t(mejor.clave), maxf(mejor.progreso, 0.02))
		if mejor.progreso >= 1.0:
			Pantalla.quitar_aviso()
			mejor.usar()
	else:
		Pantalla.aviso(mejor.accion, Textos.t(mejor.clave))
		if Input.is_action_just_pressed(mejor.accion):
			Pantalla.quitar_aviso()
			mejor.usar()


func _process(delta: float) -> void:
	_actualizar_camara(delta)


func _actualizar_camara(delta: float) -> void:
	if modo == Modo.LIBRE and not Pantalla.eligiendo():
		var s := Input.get_vector("cam_izquierda", "cam_derecha", "cam_arriba", "cam_abajo") * float(Ajustes.v("controles", "sens_mando"))
		s = s * s.length()
		_yaw -= s.x * delta * 2.9
		_pitch -= s.y * delta * 2.0 * (-1.0 if Ajustes.v("controles", "invertir_y") else 1.0)
		# deriva suave tras el personaje cuando no se toca la cámara
		if Ajustes.con_mando and s.length() < 0.05 and _vel.length() > 0.6:
			_yaw = lerp_angle(_yaw, figura.rotation.y + PI, delta * 0.55)
	_pitch = clampf(_pitch, -1.05, 0.75)
	var v := Vector2(velocity.x, velocity.z).length()
	var corre := smoothstep(2.0, 3.4, v)
	var hombro := -0.34 if de_la_mano else 0.42
	var dist := 1.5 if interior else 2.15
	var alto := 1.53
	var fov := 60.0
	if de_la_mano:
		dist += 0.45
		alto = 1.36
		fov = 55.0
	if agachado:
		alto -= 0.42
	dist += corre * 0.45
	fov += corre * 9.0
	var k := 1.0 - exp(-delta * 4.0)
	_hombro = lerpf(_hombro, hombro, k)
	_dist = lerpf(_dist, dist, k)
	_alto = lerpf(_alto, alto, k)
	_fov = lerpf(_fov, fov, k)
	var foco := global_position + Vector3.UP * _alto
	_pivote.global_position = foco if delta >= 0.99 or _pivote.global_position.distance_to(foco) > 3.0 else _pivote.global_position.lerp(foco, 1.0 - exp(-delta * 13.0))
	_pivote.rotation = Vector3(_pitch, _yaw, 0)
	# el hombro no debe atravesar paredes
	var lado := _pivote.global_transform.basis.x * _hombro
	var q := PhysicsRayQueryParameters3D.create(_pivote.global_position, _pivote.global_position + lado * 1.6, 1)
	var h := get_world_3d().direct_space_state.intersect_ray(q) if is_inside_tree() else {}
	var kh := 1.0
	if not h.is_empty():
		kh = clampf((_pivote.global_position.distance_to(h.position) - 0.17) / absf(_hombro), 0.0, 1.0)
	_brazo.position = Vector3(_hombro * kh, 0, 0)
	_brazo.spring_length = _dist
	var tm := Juego.reloj
	_temblor = move_toward(_temblor, 0.0, delta * 2.4)
	var nervio := 0.0025 + Juego.culpa * 0.00006 + corre * 0.004
	if Ajustes.v("acceso", "reducir_temblor"):
		nervio *= 0.2
	var paso := sin(_paso * PI) * v * 0.0032
	var libre := _montura.position.z
	_lejos = libre if delta >= 0.99 or libre < _lejos else lerpf(_lejos, libre, 1.0 - exp(-delta * 3.5))
	_cam.position = Vector3(0, 0, _lejos - libre) + Vector3(sin(tm * 1.1) * nervio, cos(tm * 0.9) * nervio + paso, 0) + Vector3(randf() - 0.5, randf() - 0.5, 0) * _temblor * 0.12
	_cam.rotation = Vector3(sin(tm * 0.8) * nervio, cos(tm * 1.3) * nervio, -clampf(loco.cuerpo.inclinar.y, -0.1, 0.1) * 0.25)
	_cam.fov = _fov
	# si la cámara queda pegada a Joe, se desvanece él
	var cerca := _cam.global_position.distance_to(global_position + Vector3.UP * 1.5) < 0.5
	figura.visible = not (cerca and _cam.current)
