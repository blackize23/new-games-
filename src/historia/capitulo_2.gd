class_name Capitulo2
extends Calle
## Guion del capítulo 2, «Carne y silencio»: la calle de la mano, la tienda, los tres y el callejón sin salida.

var _registrados := 0
var _tres: Array[Infectado] = []
var _cuerpo: Infectado
var _pelea := false
var _memoria: Node3D
var _huye := false


func guion(punto_: String) -> void:
	match punto_:
		"calle_tienda":
			_reparto(Vector3(57.0, 0.0, -1.0), PI * 0.5)
			_mostrar_ya()
			_ante_la_tienda()
		"calle_callejon":
			_reparto(Vector3(69.4, 0.02, -14.8), PI)
			_abrir_persiana_ya()
			_cuerpo_en_su_sitio()
			_los_tres()
		_: _calle()


func _reparto(pos: Vector3, rumbo: float) -> void:
	poner_joe(pos, rumbo)
	joe.superficie = "ceniza"
	poner_ray(pos + Vector3(-0.8, 0, 0.7), rumbo)
	ray.superficie = "ceniza"
	ray.poner_mochila(true)
	ray.seguir(joe)
	ray.miedo = 0.45
	Sonido.acustica("calle")
	Sonido.ambiente({"amb_calle": 0.85})
	mente.capas = true
	Sonido.iniciar_capas()


func _mostrar_ya() -> void:
	joe.camara_juego().make_current()
	Pantalla.negro(true, 0.0)
	Pantalla.negro(false, 1.6)
	Pantalla.mostrar_hud(true)
	Juego.jugando = true


## Los ausentes de la plaza. Ninguno está puesto para cazar: están donde les falta alguien.
func _poblar_plaza() -> void:
	Infectado.crear(self, "inf_b", Vector3(35.6, 0, -8.2), 2.4, [Vector3(35.6, 0, -8.2), Vector3(36.5, 0, -3.4), Vector3(33.0, 0, -5.8)] as Array[Vector3])
	Infectado.crear(self, "inf_a", Vector3(41.0, 0, 4.6), 0.3, [Vector3(41.0, 0, 4.6), Vector3(40.4, 0, 10.6), Vector3(44.6, 0, 6.8)] as Array[Vector3])
	Infectado.crear(self, "inf_c", Vector3(40.4, 0, -13.6), PI, [])
	Infectado.crear(self, "inf_a", Vector3(47.6, 0, -8.8), -1.2, [Vector3(47.6, 0, -8.8), Vector3(49.4, 0, -4.4), Vector3(51.0, 0, -7.4)] as Array[Vector3])
	Infectado.crear(self, "inf_b", Vector3(50.6, 0, 8.4), -0.8, [Vector3(50.6, 0, 8.4), Vector3(47.4, 0, 6.6), Vector3(51.6, 0, 5.2)] as Array[Vector3])
	# tras la barricada del final de la calle
	var d := Infectado.crear(self, "inf_a", Vector3(84.0, 0, 0.6), -PI * 0.5, [])
	d.sordo = true


# ---------------------------------------------------------------- avance para el final de la demo (≈ 34 s)
func avance() -> void:
	_poblar_plaza()
	Sonido.acustica("calle")
	Sonido.ambiente({"amb_calle": 0.9})
	poner_joe(Vector3(7.2, 0, 1.0), PI * 0.5)
	poner_ray(Vector3(7.2, 0, 0.5), PI * 0.5)
	ray.poner_mochila(true)
	joe.superficie = "ceniza"
	ray.superficie = "ceniza"
	joe.habla_consigo = false
	mente.set_process(false)
	joe.guion(true)
	Cine.empezar(true)
	Pantalla.negro(true, 0.0)
	Sonido.musica("mus_calle_base", 1.0, false, 3.0)
	Cine.plano({"de": Vector3(4.2, 0.4, 2.9), "a": Vector3(5.2, 1.25, 2.4), "mira": Vector3(14, 2.2, -0.8), "mira_a": Vector3(17, 1.9, -0.6), "fov": 48.0, "dur": 13.0, "mano": 0.4})
	Pantalla.negro(false, 3.0)
	joe.de_la_mano = true
	ray.dar_mano(joe)
	joe.ir_a(Vector3(15.6, 0, -0.4), 0.8)
	await Cine.espera(2.5)
	await Pantalla.decir("", "c2_1", 4.2)
	await Cine.espera(1.0)
	await Pantalla.decir("ray", "c2_ray_nos_ven", 3.0)
	await Pantalla.decir("joe", "di_ven_mentir", 2.4)
	var i: Infectado = get_tree().get_nodes_in_group("infectados")[2]
	i.estado = Infectado.Estado.GUION
	i._poner("mira", 0.6, 0.2)
	var cab := func() -> Vector3: return i.figura.pos_hueso("head")
	i.cuerpo.mirar = i.global_position + Vector3(0.2, 1.6, 6.0)
	i.cuerpo.mirar_peso = 1.0
	Cine.plano({"de": i.global_position + Vector3(0.5, 1.72, 2.6), "a": i.global_position + Vector3(0.25, 1.74, 1.25), "mira": cab, "fov": 32.0, "dur": 7.0, "curva": "entra", "f": 0.4})
	create_tween().tween_property(i.figura, "rotation:y", 0.05, 4.2).set_trans(Tween.TRANS_SINE)
	Sonido.voz("voz_11", -4.0)
	await Pantalla.decir("", "c2_ausencia", 5.4)
	i.figura.expresar({"sonrisa": 1.0})
	Sonido.sfx("corazon", null, 2.0)
	await Cine.espera(1.3)
	Pantalla.callar_subtitulo()
	Pantalla.negro(true, 0.0)
	Sonido.musica("stg_titulo", 0.0, false)
	Sonido.ambiente({})
	if not Pantalla.saltando:
		var l := Pantalla.logotipo(1.6, 1.2, 4.0)
		await Cine.espera(6.4)
		create_tween().tween_property(l, "modulate:a", 0.0, 1.4)
		await Cine.espera(1.5)
	Cine.terminar(null)
	Pantalla.negro(true, 0.0)


# ---------------------------------------------------------------- A · la calle
func _calle() -> void:
	_reparto(Vector3(1.6, 0.0, 3.0), PI * 0.5)
	_poblar_plaza()
	joe.puede_correr = true
	Pantalla.negro(true, 0.0)
	await escena()
	ray.quieto("")
	ray.colocar(Vector3(1.1, 0, 2.3), PI * 0.5)
	Cine.plano({"de": Vector3(4.0, 0.35, 4.3), "a": Vector3(4.4, 0.9, 4.5), "mira": Vector3(12.0, 2.4, -1.5), "mira_a": Vector3(16.0, 1.8, -0.8), "fov": 48.0, "dur": 9.0, "mano": 0.4})
	Pantalla.negro(false, 3.0)
	Pantalla.capitulo("cap2_n", "cap2")
	await Cine.espera(6.2)
	Cine.plano({"de": Vector3(5.6, 1.1, 1.4), "a": Vector3(4.6, 1.15, 1.7), "mira": Vector3(1.4, 1.35, 2.7), "fov": 38.0, "dur": 10.0, "f": 0.4})
	joe.mirar(Vector3(14, 1.5, 0))
	ray.mirar(joe)
	await Pantalla.decir("", "c2_1", 4.2)
	await Pantalla.decir("", "c2_2", 4.2)
	await fin_escena(1.8)
	ray.mirar(null)
	ray.seguir(joe)
	Juego.jugando = true
	Pantalla.objetivo("ob_calle")
	guia = Vector3(25.5, 0, 0)
	_curiosidades()
	Pantalla.consejo("ac_mano_tecla", {"t": Ajustes.glifo("mano")}, 6.0, func() -> bool: return joe.de_la_mano)
	await llega(Vector3(9.5, 0, 1.5), 3.4)
	Pantalla.decir("", "c2_mochila", 4.6)
	await llega(Vector3(16.5, 0, 0.0), 4.0)
	await Pantalla.decir("", "c2_silencio", 4.8)
	await llega(Vector3(25.5, 0, 0), 3.6)
	_nos_ven()


func _curiosidades() -> void:
	punto(Vector3(9.0, 1.0, -1.2), "it_coche", func() -> void: Pantalla.decir("", "c2_coche", 4.0), 1.6)
	punto(Vector3(20.6, 1.2, -4.5), "it_cabina", func() -> void: Pantalla.decir("", "c2_cabina", 5.6), 1.7)
	punto(Vector3(12.1, 0.2, -0.2), "it_zapato", func() -> void: Pantalla.decir("", "c2_zapatos", 2.8), 1.5)


func _nos_ven() -> void:
	await escena()
	joe.mirar(Vector3(36, 1.5, -5))
	ray.quieto("idle_miedo")
	ray.mirar(joe)
	var i: Infectado = get_tree().get_nodes_in_group("infectados")[0]
	# el primero: quieto, de espaldas; se vuelve despacio
	Cine.plano({"de": Vector3(29.6, 1.45, -1.6), "a": Vector3(30.8, 1.5, -2.4), "mira": func() -> Vector3: return i.global_position + Vector3.UP * 1.5, "fov": 26.0, "fov_a": 20.0, "dur": 8.0, "f": 0.4})
	i.estado = Infectado.Estado.GUION
	i._poner("mira", 0.7, 0.8)
	Sonido.sfx("inf_idle", i.global_position + Vector3.UP, 0.0, 0.05, 30.0)
	create_tween().tween_method(func(k: float) -> void:
		i._encarar(joe.global_position, 0.05, k), 0.0, 1.6, 4.5)
	i.cuerpo.mirar = joe.global_position + Vector3.UP * 1.5
	i.cuerpo.mirar_peso = 1.0
	await Pantalla.decir("", "c2_observan", 4.6)
	await Cine.espera(0.8)
	var rp := func() -> Vector3: return ray.figura.pos_hueso("head")
	Cine.plano({"de": func() -> Vector3: return rp.call() + Vector3(0.9, 0.25, 0.5), "a": func() -> Vector3: return rp.call() + Vector3(0.75, 0.2, 0.4), "mira": rp, "fov": 36.0, "dur": 12.0, "f": 0.55})
	await Pantalla.decir("ray", "c2_ray_nos_ven", 3.0)
	await preguntar("ven")
	Cine.plano({"de": func() -> Vector3: return joe.figura.pos_hueso("head") + Vector3(-1.4, 0.15, 0.55), "a": func() -> Vector3: return joe.figura.pos_hueso("head") + Vector3(-1.1, 0.12, 0.5), "mira": Vector3(38, 1.2, -4), "fov": 40.0, "dur": 8.0})
	await Pantalla.decir("", "c2_ausencia", 6.0)
	i.estado = Infectado.Estado.VAGAR
	i.cuerpo.mirar_peso = 0.0
	i.atencion = 0.0
	await fin_escena(1.2)
	ray.seguir(joe)
	ray.mirar(null)
	Pantalla.objetivo("ob_plaza")
	guia = Vector3(52.8, 0, 0.6)
	_paso_de_la_valla()
	await Pantalla.consejo("tu_culpa", {}, 9.0)
	await Pantalla.consejo("tu_agachar", {"t": Ajustes.glifo("agachar")}, 6.0)
	if not Juego.recuerdos.is_empty():
		await Pantalla.consejo("tu_recuerdo", {"t": Ajustes.glifo("recuerdo")}, 7.0)


## Para mover la valla hace falta soltar la mano: unos segundos a solas con las voces.
func _paso_de_la_valla() -> void:
	var tope := StaticBody3D.new()
	var f := CollisionShape3D.new()
	f.shape = BoxShape3D.new()
	(f.shape as BoxShape3D).size = Vector3(0.5, 2.0, 3.0)
	tope.add_child(f)
	add_child(tope)
	tope.position = Vector3(54.5, 1.0, 0.45)
	await punto(Vector3(54.3, 0.9, 0.55), "it_valla", func() -> void: pass, 1.7, 3.6).usado
	Sonido.sfx("tablon", valla_paso.global_position, 2.0)
	joe.temblor(0.25)
	var tw := create_tween().set_trans(Tween.TRANS_CUBIC)
	tw.tween_property(valla_paso, "position", Vector3(55.6, 0, 1.9), 0.9)
	tw.parallel().tween_property(valla_paso, "rotation:y", 0.5, 0.9)
	tope.queue_free()
	guia = Vector3(58.0, 0, -1.0)
	await llega(Vector3(57.5, 0, -0.5), 1.9)
	guia = null
	Pantalla.objetivo("ob_tienda")
	Pantalla.decir("", "c2_pasado", 3.4)
	Juego.punto_control("calle_tienda")
	await espera(3.8)
	if joe.de_la_mano:
		await Pantalla.decir("ray", "c2_ray_pasado", 3.0)
	_ante_la_tienda()


# ---------------------------------------------------------------- C · la tienda
func _ante_la_tienda() -> void:
	Pantalla.objetivo("ob_tienda")
	await punto(Vector3(66.6, 1.0, -5.7), "it_persiana", func() -> void: pass, 1.6, 2.2).usado
	_en_la_tienda()


func _abrir_persiana_ya() -> void:
	persiana.position.y = 0.0


func _cuerpo_en_su_sitio() -> void:
	if _cuerpo == null:
		_cuerpo = Infectado.crear(self, "tom", Vector3(69.0, 0.02, -8.4), 2.4)
		_cuerpo.yacer()


func _en_la_tienda() -> void:
	await escena()
	mente.capas = false
	Sonido.capas(0.25, 0.2, 0.0)
	_cuerpo_en_su_sitio()
	Sonido.sfx("puerta_abrir", persiana.global_position, 3.0)
	Cine.plano({"de": Vector3(65.0, 1.0, -9.6), "a": Vector3(65.3, 1.1, -9.2), "mira": Vector3(66.7, 0.9, -5.9), "fov": 48.0, "dur": 8.0})
	joe.colocar(Vector3(66.5, 0.0, -5.2), PI)
	ray.colocar(Vector3(67.0, 0.0, -4.8), PI)
	var tw := create_tween()
	tw.tween_property(persiana, "position:y", 2.2, 0.1 if Pantalla.saltando else 1.4).set_trans(Tween.TRANS_CUBIC)
	await Cine.espera(1.5)
	ray.ir_a(Vector3(67.2, 0.02, -7.9), 1.3, PI)
	await joe.ir_a(Vector3(66.4, 0.02, -7.2), 1.2, 0.0)
	Sonido.sfx("puerta_cerrar", persiana.global_position, 3.0)
	create_tween().tween_property(persiana, "position:y", 0.0, 0.1 if Pantalla.saltando else 0.8).set_ease(Tween.EASE_IN)
	await Cine.espera(1.0)
	Sonido.acustica("tienda")
	Sonido.ambiente({"amb_tienda": 0.8, "amb_calle": 0.12})
	joe.superficie = "cristal"
	ray.superficie = "cristal"
	joe.girar_a(PI, 3.0)
	await Pantalla.decir("", "ti_1", 3.4)
	# el cuerpo: Ray va a verlo antes que Joe
	ray.mirar(Vector3(69, 0.3, -8.4))
	ray.ir_a(Vector3(68.0, 0.02, -8.0), 0.7, PI * 0.55)
	Cine.plano({"de": Vector3(66.9, 1.0, -7.2), "a": Vector3(67.2, 0.95, -7.3), "mira": Vector3(69.0, 0.25, -8.4), "fov": 40.0, "fov_a": 34.0, "dur": 6.0, "f": 0.4})
	Pantalla.saltando = false
	Pantalla.negro(false, 0.2)
	Cine.saltable = false
	var a_tiempo := await _no_mires()
	Cine.saltable = true
	if a_tiempo:
		joe.colocar(Vector3(67.65, 0.02, -7.75), PI * 0.58)
		joe.loco.accion("arrodilla", 1.4)
		await Cine.espera(0.6)
		joe.loco.sostener("arrodillado")
		ray.quieto("idle_miedo")
		joe.loco.cuerpo.brazo["r"] = ray.figura.pos_hueso("head") + Vector3(0.12, 0.08, -0.05)
		joe.loco.cuerpo.brazo_peso["r"] = 0.95
		Cine.plano({"de": Vector3(69.2, 0.95, -7.2), "a": Vector3(69.0, 1.0, -7.25), "mira": Vector3(67.85, 0.95, -7.9), "fov": 34.0, "dur": 8.0, "f": 0.5})
		await Pantalla.decir("joe", "ti_no_mires", 1.6)
		await Pantalla.decir("", "ti_tapado", 4.6)
		await Pantalla.decir("ray", "ti_ray_tapado", 3.0)
		Juego.decisiones["no_mires"] = "a_tiempo"
		joe.loco.cuerpo.brazo_peso["r"] = 0.0
		joe.loco.sostener("")
	else:
		Sonido.musica("stg_revelacion", 0.0, false)
		Cine.plano({"de": Vector3(69.4, 0.55, -7.5), "a": Vector3(69.2, 0.7, -7.45), "mira": func() -> Vector3: return ray.figura.pos_hueso("head"), "fov": 34.0, "dur": 8.0, "f": 0.5})
		ray.figura.expresar({"miedo": 0.9, "boca_abierta": 0.25})
		await Pantalla.decir("joe", "ti_no_mires", 1.8)
		await Pantalla.decir("", "ti_tarde", 5.6)
		Juego.culpa += 10.0
		Juego.decisiones["no_mires"] = "tarde"
	await fin_escena(1.2)
	ray.seguir(joe)
	ray.mirar(null)
	ray.distancia = 1.9
	Pantalla.objetivo("ob_registrar")
	punto(Vector3(64.0, 1.0, -9.8), "it_estante", _registra.bind("ti_vacio", 2.0), 1.5, 1.2)
	punto(Vector3(66.0, 1.0, -10.8), "it_estante", _registra.bind("ti_vacio2", 4.6), 1.5, 1.2)
	punto(Vector3(70.1, 1.1, -8.9), "it_mostrador", _registra.bind("ti_pilas", 3.2), 1.6, 1.2)


## Ventana de reacción de 3 s para taparle los ojos.
func _no_mires() -> bool:
	var t := 0.0
	var lim := 3.2 * maxf(1.0, float(Ajustes.v("acceso", "tiempo_eleccion")))
	Pantalla.mostrar_hud(true, 0.2)
	while t < lim:
		await get_tree().process_frame
		if get_tree().paused:
			continue
		t += get_process_delta_time()
		Pantalla.aviso("interactuar", Textos.t("it_cuerpo"), 1.0 - t / lim)
		if t > 0.35 and Input.is_action_just_pressed("interactuar"):
			Pantalla.ocultar_aviso()
			return true
	Pantalla.ocultar_aviso()
	return false


func _registra(clave: String, dur: float) -> void:
	joe.loco.accion("coger", 1.4)
	Sonido.sfx("objeto_coger", joe.global_position + Vector3.UP, -4.0)
	_registrados += 1
	await Pantalla.decir("", clave, dur)
	if _registrados == 3:
		await espera(0.6)
		_golpe_y_frio()


func _golpe_y_frio() -> void:
	Sonido.sfx("puerta_golpe", Vector3(69.5, 1.2, -16), 3.0, 0.02, 30.0)
	Juego.culpa += 6.0
	await Pantalla.decir("ray", "ti_golpe", 2.4)
	await Pantalla.decir("", "ti_golpe2", 4.0)
	ray.quieto("idle_miedo")
	ray.miedo = 0.9
	await Pantalla.decir("ray", "ti_frio", 2.4)
	Pantalla.objetivo("it_chaqueta")
	var i := punto(ray.global_position + Vector3.UP * 0.9, "it_chaqueta", _chaqueta, 1.7)
	i.necesita_mirar = false


func _chaqueta() -> void:
	await escena()
	var o := ray.global_position
	var d := joe.global_position - o
	d.y = 0.0
	d = d.normalized() if d.length() > 0.1 else Vector3(0, 0, 1)
	var r := atan2(d.x, d.z)
	ray.figura.rotation.y = r
	joe.colocar(o + d * 0.72, r + PI)
	joe.mirar(ray)
	ray.mirar(joe)
	var lado := d.cross(Vector3.UP)
	Cine.plano({"de": o + d * 0.4 + lado * 1.75 + Vector3.UP * 1.25, "a": o + d * 0.4 + lado * 1.5 + Vector3.UP * 1.1, "mira": o + d * 0.35 + Vector3.UP * 1.05, "fov": 42.0, "dur": 12.0, "f": 0.4})
	joe.loco.accion("arrodilla", 1.0)
	Sonido.sfx("tela_chaqueta", o + Vector3.UP)
	await Cine.espera(1.0)
	Pantalla.negro(true, 0.35)
	await Cine.espera(0.5)
	joe.quitar_chaqueta()
	ray.figura.mostrar("Chaqueta", true)
	Juego.chaqueta_dada = true
	joe.loco.sostener_ya("arrodillado")
	Pantalla.negro(false, 0.5)
	ray.miedo = 0.35
	Juego.culpa -= 15.0
	ray.quieto("")
	await Pantalla.decir("ray", "ti_chaqueta_r", 2.4)
	await Pantalla.decir("joe", "ti_chaqueta_j", 2.2)
	await Pantalla.decir("", "ti_chaqueta", 4.0)
	joe.loco.sostener("")
	joe.loco.accion("arrodilla_sube", 1.0)
	await fin_escena(1.2)
	ray.seguir(joe)
	ray.mirar(null)
	Pantalla.objetivo("ob_trasera")
	var b := c.prop("barra_hierro", Vector3(69.0, 0.9, -15.62), 0, 0.0, "", 1.0, Vector3(0.12, 0.4, 0.1))
	var l := omni(Vector3(69.0, 1.3, -15.2), Color(1.0, 0.7, 0.4), 0.5, 1.6, false, 0.0)
	await punto(Vector3(69.0, 1.0, -15.5), "it_barra", func() -> void: pass, 1.6).usado
	b.queue_free()
	l.queue_free()
	joe.loco.accion("coger", 1.6)
	joe.dar_hierro()
	Sonido.sfx("hierro_pared", joe.global_position + Vector3.UP, -8.0)
	Pantalla.decir("", "ti_hierro", 2.8)
	await punto(Vector3(69.7, 1.1, -15.8), "it_trasera", func() -> void: pass, 1.5).usado
	Juego.punto_control("calle_callejon")
	_los_tres()


# ---------------------------------------------------------------- D · los tres
func _los_tres() -> void:
	Juego.jugando = true
	for i: Infectado in get_tree().get_nodes_in_group("infectados"):
		if i != _cuerpo:
			i.queue_free()
	joe.dar_hierro()
	joe.puede_mano = false
	await escena()
	Pantalla.negro(false, 0.8)
	mente.capas = false
	Sonido.parar_capas(2.0)
	joe.superficie = "asfalto"
	ray.superficie = "asfalto"
	Sonido.acustica("calle")
	Sonido.ambiente({"amb_calle": 0.8})
	joe.colocar(Vector3(69.6, 0.02, -15.2), PI)
	ray.colocar(Vector3(69.9, 0.02, -14.4), PI)
	Cine.plano({"de": Vector3(71.8, 1.25, -18.9), "a": Vector3(71.2, 1.35, -18.6), "mira": Vector3(69.7, 1.2, -16.0), "fov": 46.0, "dur": 5.0})
	p_trasera.mover(100, 0.8)
	await Cine.espera(0.7)
	ray.ir_a(Vector3(70.4, 0, -17.3), 1.3, -PI * 0.5)
	await joe.ir_a(Vector3(69.7, 0, -17.6), 1.3, -PI * 0.5)
	for k in 3:
		var t: String = ["inf_a", "inf_b", "inf_c"][k]
		var i := Infectado.crear(self, t, Vector3(62.8 - [0.0, 0.7, 1.7][k], 0, [-18.7, -17.0, -17.9][k]), PI * 0.5)
		i.estado = Infectado.Estado.GUION
		i.se_levanta = false
		i.prisa = [1.24, 1.36, 1.3][k]
		_tres.append(i)
	Sonido.sfx("inf_arrastre", _tres[0].global_position, 4.0)
	joe.mirar(_tres[1])
	ray.mirar(joe)
	ray.miedo = 1.0
	Cine.plano({"de": Vector3(70.9, 1.35, -17.2), "a": Vector3(70.6, 1.4, -17.3), "mira": Vector3(62.5, 1.25, -17.8), "fov": 40.0, "fov_a": 34.0, "dur": 4.5})
	Sonido.musica("stg_descubierto", 0.0, false)
	await Pantalla.decir("", "cj_tres", 2.8)
	var s := _tres[2]
	s._poner("lento", 0.6, 0.5)
	s.cuerpo.mirar = joe.global_position + Vector3.UP * 1.5
	s.cuerpo.mirar_peso = 1.0
	s.figura.expresar({"sonrisa": 1.0})
	Cine.plano({"de": func() -> Vector3: return s.figura.pos_hueso("head") + Vector3(1.05, 0.03, 0.12), "a": func() -> Vector3: return s.figura.pos_hueso("head") + Vector3(0.62, 0.02, 0.05), "mira": func() -> Vector3: return s.figura.pos_hueso("head") + Vector3(0, 0.03, 0), "fov": 34.0, "dur": 4.0, "f": 0.5})
	await Pantalla.decir("", "cj_sonrie", 3.6)
	Cine.plano({"de": Vector3(71.6, 1.2, -17.3), "a": Vector3(71.9, 1.2, -17.2), "mira": func() -> Vector3: return joe.figura.pos_hueso("head"), "fov": 38.0, "dur": 2.0, "mano": 1.2})
	joe.figura.expresar({"miedo": 0.8, "boca_abierta": 0.3})
	joe.figura.rotation.y = PI * 0.5
	ray.figura.rotation.y = PI * 0.5
	Pantalla.decir("joe", "cj_corre", 1.4)
	Sonido.musica("mus_persecucion", 0.15, true)
	await Cine.espera(0.9)
	joe.orientar(PI * 0.5)
	await fin_escena(0.6)
	_persecucion()


func _persecucion() -> void:
	ray.mirar(null)
	ray.modo = Ray.Modo.SEGUIR
	ray.distancia = 1.1
	_huye = true
	joe.habla_consigo = false
	Juego.culpa = maxf(Juego.culpa, 62.0)
	Pantalla.objetivo("ob_corre")
	Pantalla.consejo("tu_correr", {"t": Ajustes.glifo("correr")}, 4.0)
	for i in _tres:
		i.atencion = 1.25
		i.fijar(Infectado.Estado.EMBESTIR)
	guia = Vector3(84.0, 0, -39.0)
	await llega(Vector3(84.0, 0, -39.0), 2.6)
	_sin_salida()


func _sin_salida() -> void:
	_huye = false
	guia = null
	for i in _tres:
		i.estado = Infectado.Estado.GUION
	await escena()
	joe.colocar(Vector3(79.5, 0, -40.6), -2.2)
	ray.colocar(Vector3(81.2, 0, -39.6), -2.1)
	joe.ir_a(Vector3(76.6, 0, -43.0), 2.6)
	ray.ir_a(Vector3(78.6, 0, -41.8), 2.8)
	Cine.plano({"de": Vector3(74.2, 3.4, -45.6), "a": Vector3(73.6, 2.2, -45.2), "mira": Vector3(78.6, 0.9, -41.4), "fov": 52.0, "dur": 5.0, "mano": 1.0})
	await Cine.espera(1.4)
	joe.loco.accion("mira_alrededor", 1.5)
	await Pantalla.decir("", "cj_error", 3.0)
	await Pantalla.decir("", "cj_error2", 2.2)
	# Ray tropieza
	ray.quieto("")
	ray.loco.accion("cae", 1.0, 0.08, 0.4)
	ray.miedo = 1.0
	Cine.plano({"de": Vector3(76.8, 0.45, -42.2), "a": Vector3(77.1, 0.4, -42.1), "mira": func() -> Vector3: return ray.figura.pos_hueso("spine_03"), "fov": 42.0, "dur": 3.0, "mano": 1.4, "f": 0.4})
	Sonido.sfx("ropa", ray.global_position, 4.0)
	Cine.temblor(0.4)
	await Cine.espera(0.9)
	ray.quieto("encogido")
	Pantalla.decir("ray", "cj_papa", 1.6)
	joe.mirar(ray)
	joe.girar_a(1.0, 6.0)
	await Cine.espera(1.5)
	await _destellos()
	# los tres doblan la esquina
	for k in 3:
		_tres[k].global_position = Vector3([84.4, 86.2, 87.4][k], 0, [-39.4, -40.6, -39.0][k])
		_tres[k].figura.rotation.y = -PI * 0.5
		_tres[k]._poner("arrastra" if k != 2 else "lento", 1.0)
	joe.colocar(Vector3(78.0, 0, -42.4), 1.05)
	ray.colocar(Vector3(75.6, 0, -45.6), 0.9)
	ray.quieto("encogido")
	Cine.plano({"de": Vector3(76.4, 1.15, -43.4), "a": Vector3(76.6, 1.25, -43.2), "mira": Vector3(85.0, 1.2, -39.6), "fov": 44.0, "dur": 2.6, "mano": 0.9})
	Pantalla.decir("", "cj_hijo", 2.4)
	await Cine.espera(1.7)
	joe.orientar(1.2)
	await fin_escena(0.7)
	_combate()


## Lo que ve Joe cuando su hijo cae: la cama, la botella, la puerta. Decorado real fuera de escena.
func _destellos() -> void:
	if Pantalla.saltando:
		return
	if _memoria == null:
		_memoria = Node3D.new()
		add_child(_memoria)
		_memoria.position = Vector3(200, 0, 0)
		for p: Array in [["cama_hospital", Vector3(0, 0, 0), 0.0], ["gotero", Vector3(-0.85, 0, -0.7), 20.0], ["mesa_comedor", Vector3(8, 0, 0), 0.0], ["botella_whisky", Vector3(8.1, 0.755, 0.1), 0.0], ["vaso", Vector3(7.85, 0.755, 0.2), 0.0]]:
			var n := Atrezo.crear(p[0])
			_memoria.add_child(n)
			n.position = p[1]
			n.rotation.y = deg_to_rad(p[2])
		var e := Figura.new("elisabeth")
		_memoria.add_child(e)
		e.position = Vector3(0, 0.62, -0.1)
		e.anim.play("tumbada")
		var tm := Figura.new("tom")
		_memoria.add_child(tm)
		tm.position = Vector3(16, 0, 0)
		tm.anim.play("mira")
		for x: Array in [[0.0, Color(0.7, 0.85, 1.0)], [8.0, Color(1.0, 0.62, 0.3)], [16.0, Color(1.0, 0.5, 0.25)]]:
			var l := OmniLight3D.new()
			l.light_color = x[1]
			l.light_energy = 2.2
			l.omni_range = 4.0
			_memoria.add_child(l)
			l.position = Vector3(float(x[0]) + 0.8, 2.0, 0.9)
	var o := _memoria.global_position
	Sonido.ahogar(1.0)
	Pantalla.param("mente", 0.8)
	for d: Array in [
		[{"de": o + Vector3(1.5, 1.25, 0.7), "a": o + Vector3(1.3, 1.2, 0.6), "mira": o + Vector3(0, 0.95, -0.6), "fov": 34.0, "dur": 3.0, "f": 0.4}, "cj_eli", 3.4],
		[{"de": o + Vector3(8.75, 1.05, 0.85), "a": o + Vector3(8.6, 1.0, 0.7), "mira": o + Vector3(8.05, 0.86, 0.1), "fov": 34.0, "dur": 3.0, "f": 0.5}, "cj_tom", 1.3],
		[{"de": o + Vector3(16.4, 1.7, 1.2), "a": o + Vector3(16.2, 1.72, 0.85), "mira": o + Vector3(16, 1.72, 0), "fov": 34.0, "dur": 2.0, "f": 0.4}, "cj_tom", 1.4]]:
		if not Ajustes.v("acceso", "reducir_destellos"):
			Pantalla.param("destello", 0.5)
			create_tween().tween_method(func(k: float) -> void: Pantalla.param("destello", k), 0.5, 0.0, 0.35)
		Sonido.sfx("corazon", null, 2.0)
		Cine.plano(d[0])
		await Pantalla.decir("", d[1], d[2])
	Pantalla.param("mente", 0.0)
	Sonido.ahogar(0.0)


func _combate() -> void:
	_pelea = true
	joe.habla_consigo = true
	Pantalla.objetivo("ob_pelea")
	Pantalla.consejo("tu_golpear", {"t": Ajustes.glifo("atacar")}, 6.0)
	for i in _tres:
		i.prisa = 0.85
		i.atencion = 1.25
		i.fijar(Infectado.Estado.SEGUIR)
	# el que sonríe espera su turno
	_tres[2].prisa = 0.45
	while is_inside_tree() and (_tres[0].vivo() or _tres[1].vivo()):
		for i in _tres:
			if i.vivo():
				i.atencion = 1.25
		await get_tree().process_frame
		if not joe.vivo():
			return
	_tres[2].vida = 99
	_tres[2].prisa = 1.0
	while is_inside_tree() and _tres[2].global_position.distance_to(joe.global_position) > 1.35:
		_tres[2].atencion = 1.25
		_tres[2].estado = Infectado.Estado.EMBESTIR if _tres[2].estado != Infectado.Estado.ATURDIDO else _tres[2].estado
		await get_tree().process_frame
		if not joe.vivo():
			return
	_forcejeo()


## El que sonríe se le echa encima: forcejeo cuerpo a cuerpo.
func _forcejeo() -> void:
	_pelea = false
	var s := _tres[2]
	await escena(false, 0.7)
	s.estado = Infectado.Estado.GUION
	var d := s.global_position - joe.global_position
	d.y = 0
	d = d.normalized()
	joe.figura.rotation.y = atan2(d.x, d.z)
	s.global_position = joe.global_position + d * 0.62
	s.figura.rotation.y = atan2(-d.x, -d.z)
	s._poner("golpea_puerta", 1.2, 0.2)
	s.figura.expresar({"sonrisa": 1.0, "boca_abierta": 0.7})
	joe.loco.sostener("proteger")
	joe.figura.expresar({"ira": 0.7, "miedo": 0.6, "boca_abierta": 0.4})
	var lado := d.cross(Vector3.UP)
	var c0 := joe.global_position + d * 0.3
	Cine.plano({"de": c0 + lado * 1.45 + Vector3.UP * 1.5, "a": c0 + lado * 1.05 + Vector3.UP * 1.6, "mira": c0 + Vector3.UP * 1.5, "fov": 44.0, "fov_a": 36.0, "dur": 7.0, "mano": 2.0, "f": 0.3})
	Sonido.sfx("inf_ataque", s._boca(), 3.0)
	var k := 0.45
	var t := 0.0
	var auto_ := bool(Ajustes.v("acceso", "auto_forcejeo"))
	Pantalla.mostrar_hud(true, 0.1)
	while k < 1.0:
		await get_tree().process_frame
		if get_tree().paused:
			continue
		var dt := get_process_delta_time()
		t += dt
		k -= dt * (0.16 + 0.05 * Juego.dureza())
		if auto_:
			k += dt * 0.4
		if Input.is_action_just_pressed("interactuar"):
			k += 0.085
			Cine.temblor(0.25)
			Ajustes.vibrar(0.4, 0.3, 0.08)
		Pantalla.aviso("interactuar", Textos.t("it_forcejeo"), maxf(k, 0.02))
		# los brazos del ausente buscan la cara de Joe; el peso va y viene
		for l: String in ["l", "r"]:
			s.cuerpo.brazo[l] = joe.figura.pos_hueso("neck_01") + lado * (0.12 if l == "l" else -0.12)
			s.cuerpo.brazo_peso[l] = 0.95
			joe.loco.cuerpo.brazo[l] = s.figura.pos_hueso("spine_03") - d * 0.12 + lado * (-0.16 if l == "l" else 0.16)
			joe.loco.cuerpo.brazo_peso[l] = 0.95
		s.cuerpo.inclinar = Vector2(0.28 - k * 0.2 + sin(t * 9.0) * 0.03, 0)
		joe.loco.cuerpo.inclinar = Vector2(-0.16 + k * 0.2, 0)
		if k <= 0.0:
			k = 0.35
			Juego.salud -= 34.0 * Juego.dureza()
			Pantalla.golpe()
			Sonido.sfx("golpe_joe", joe.global_position + Vector3.UP * 1.4)
			Cine.temblor(0.9)
			if Juego.salud <= 0.0:
				Pantalla.ocultar_aviso()
				joe.morir()
				return
	Pantalla.ocultar_aviso()
	Pantalla.mostrar_hud(false, 0.1)
	for l: String in ["l", "r"]:
		s.cuerpo.brazo_peso[l] = 0.0
		joe.loco.cuerpo.brazo_peso[l] = 0.0
	s.cuerpo.inclinar = Vector2.ZERO
	joe.loco.sostener("")
	Juego.salud = maxf(Juego.salud, 55.0)
	# tres golpes: el primero lo aparta, el segundo lo tumba, el tercero ya no hacía falta
	s._poner("golpeado", 1.2, 0.05)
	create_tween().tween_property(s, "global_position", s.global_position + d * 0.75, 0.25)
	Sonido.sfx("golpe_joe", joe.global_position + Vector3.UP * 1.4, -4.0)
	joe.figura.expresar({"ira": 1.0, "boca_abierta": 0.5})
	await Cine.espera(0.5)
	Cine.plano({"de": c0 - d * 1.6 + lado * 0.9 + Vector3.UP * 1.1, "a": c0 - d * 1.5 + lado * 1.0 + Vector3.UP * 1.0, "mira": c0 + d * 0.7 + Vector3.UP * 1.2, "fov": 46.0, "dur": 4.0, "mano": 1.8})
	Sonido.musica("", 0.4)
	for g in 3:
		var dur := joe.loco.accion("ataque_%d" % (g + 1), 1.25, 0.08, 0.2)
		await espera(dur * 0.43)
		Sonido.sfx("hierro_carne", s._boca(), 2.0)
		Salpicadura.crear(self, s._boca() if g < 2 else s.global_position + Vector3.UP * 0.4, d)
		Cine.temblor(0.7)
		if g == 0:
			s._clip = ""
			s._poner("golpeado", 1.3, 0.05)
		elif g == 1:
			s.caer()
		await espera(dur * 0.5)
	_despues()


func _despues() -> void:
	Cine.saltable = true
	Juego.jugando = true
	Sonido.ambiente({"amb_calle": 0.5, "amb_resp_joe_agitada": 0.8})
	mente.set_process(false)
	joe.figura.expresar({"tristeza": 0.8, "miedo": 0.4})
	joe.loco.cuerpo.temblar = 1.0
	var j := joe.global_position
	Cine.plano({"de": j + Vector3(2.4, 2.6, 2.6), "a": j + Vector3(2.8, 3.4, 3.0), "mira": j + Vector3(0, 0.7, 0), "fov": 46.0, "dur": 6.0})
	await Cine.espera(3.2)
	ray.quieto("idle_miedo")
	ray.colocar(ray.global_position.lerp(joe.global_position, 0.45), 0.0)
	var a := joe.global_position - ray.global_position
	ray.figura.rotation.y = atan2(a.x, a.z)
	ray.mirar(joe)
	joe.mirar(ray)
	joe.girar_a(atan2(-a.x, -a.z), 3.0)
	Cine.plano({"de": func() -> Vector3: return ray.figura.pos_hueso("head") + a.normalized() * 1.15 + Vector3(0, 0.1, 0) + a.normalized().cross(Vector3.UP) * 0.35, "mira": func() -> Vector3: return ray.figura.pos_hueso("head"), "fov": 34.0, "dur": 14.0, "f": 0.5})
	await Pantalla.decir("ray", "cj_mataste", 3.4)
	await preguntar("mataste")
	mente.set_process(true)
	await fin_escena(1.2)
	joe.puede_mano = true
	ray.seguir(joe)
	ray.mirar(null)
	ray.miedo = 0.5
	mente.capas = false
	Sonido.ambiente({"amb_calle": 0.8})
	Pantalla.objetivo("ob_refugio")
	await punto(Vector3(70.4, 1.1, -43.4), "it_palanca", func() -> void: pass, 1.7, 2.4).usado
	Sonido.sfx("hierro_pared", p_refugio.pomo(), 2.0)
	await escena()
	joe.colocar(Vector3(71.1, 0, -43.4), -PI * 0.5)
	ray.colocar(Vector3(72.0, 0, -42.9), -PI * 0.5)
	Cine.plano({"de": Vector3(74.0, 1.5, -44.6), "a": Vector3(73.4, 1.4, -44.3), "mira": Vector3(70.0, 1.2, -43.4), "fov": 44.0, "dur": 6.0})
	p_refugio.mover(-95, 1.4)
	await Cine.espera(1.6)
	ray.ir_a(Vector3(69.0, 0, -43.4), 1.0)
	joe.ir_a(Vector3(68.4, 0, -43.5), 1.1)
	await Cine.espera(1.4)
	await Pantalla.negro(true, 1.8)
	Cine.terminar(null)
	Juego.jugando = false
	completado.emit("edificio")


# ---------------------------------------------------------------- táctica del robot de pruebas
func robot(r: Robot, delta: float) -> bool:
	if _huye:
		if fmod(r.t, 1.0) < delta:
			r.nota("huye %s · cerca %.1f" % [joe.global_position, _tres.map(func(i: Infectado) -> float: return i.global_position.distance_to(joe.global_position)).min()])
		r.ir(self, guia, delta, true)
		return true
	if _pelea:
		var m: Infectado = null
		for i in _tres:
			if i.vivo() and (m == null or i.global_position.distance_to(joe.global_position) < m.global_position.distance_to(joe.global_position)):
				m = i
		if m == null:
			return true
		var d := m.global_position - joe.global_position
		joe._yaw = atan2(d.x, d.z) + PI
		if d.length() < 1.6 and joe._atacando <= 0.0:
			joe.atacar()
		return true
	if not joe.de_la_mano and joe.puede_mano and joe.global_position.x < 53.0:
		joe.coger_mano()
	return false
