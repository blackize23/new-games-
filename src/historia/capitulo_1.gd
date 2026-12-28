class_name Capitulo1
extends Casa
## Guion del capítulo 1, «La luz del sol»: la noche de la radio, la maleta y la puerta tapiada.
## Los diálogos proceden del libro casi palabra por palabra (véase STORY_BIBLE.md §Procedencia).

const SITIO_RECUERDOS := {
	"anillo": [Vector3(3.0, 0.6, 2.9), Vector3(3.35, 0.43, 2.8), 0.0],
	"bufanda": [Vector3(7.6, 0.9, 9.4), Vector3(8.2, 0.03, 9.1), 30.0],
	"petaca": [Vector3(8.6, 0.9, 3.0), Vector3(8.7, 0.76, 3.1), 20.0],
	"carta": [Vector3(5.0, 1.1, 0.4), Vector3(5.0, 0.0, 0.0), 0.0],
	"dibujo": [Vector3(8.4, 1.3, 6.6), Vector3(9.6, 1.35, 6.53), 0.0],
}

var _botella: Node3D
var _lata: Node3D
var _items := {}
var _mochila_lista := false
var solo_intro := false  ## «Ver de nuevo la introducción»: al acabar, vuelve a la portada


func guion(punto_: String) -> void:
	match punto_:
		"casa_dia": _dia()
		"casa_sotano":
			_preparar_dia()
			_cuarto_listo()
			_abajo()
		"casa_sellar":
			_preparar_dia()
			_cuarto_listo()
			joe.colocar(Vector3(3.6, 0, 5.6), PI * 0.5)
			ray.colocar(Vector3(2.9, 0, 5.6), PI * 0.5)
			_sellar()
		"casa_noche": _noche(false)
		_: _intro()


func _reparto_noche() -> void:
	poner_joe(Vector3(7.15, 0, 3.4), PI * 0.5)
	joe.interior = true
	joe.puede_correr = false
	joe.puede_mano = false
	joe.puede_atacar = false
	joe.habla_consigo = false  # en casa la culpa solo la mueven las decisiones
	mente.anillo = 0.0
	poner_ray(Vector3(1.75, 0, 3.05), 2.5)
	ray.quieto("jugar")
	tom = Infectado.crear(self, "tom", Vector3(4.55, -2.7, 14.6), PI)
	tom.estado = Infectado.Estado.GUION
	figuras["tom"] = tom.figura
	_botella = c.prop("botella_whisky", Vector3(8.62, 0.755, 3.2), 30, 0, "")
	c.prop("vaso", Vector3(8.42, 0.755, 3.32), 0, 0, "")
	Sonido.acustica("interior")
	Sonido.ambiente({"amb_casa": 0.8})
	var n := Node3D.new()
	add_child(n)
	n.position = Vector3(0.6, 0.9, 2.5)
	n.name = "SonidoTV"
	Sonido.voz_en("amb_tv_estatica", n, -14.0)


# ---------------------------------------------------------------- cinemática de apertura (95 s, clavada a mus_intro)
func _intro() -> void:
	_reparto_noche()
	var silla := c.prop("silla", Vector3(8.3, 0, 3.92), 180, 0, "")
	Pantalla.negro(true, 0.0)
	joe.colocar(Vector3(8.3, 0, 3.86), PI)
	joe.guion(true)
	joe.loco.sostener_ya("sentado_cara")
	Cine.empezar(true)
	Sonido.musica("mus_intro", 0.0, false)
	var ojo_tv := Vector3(0.75, 0.98, 2.5)
	tv_mat.set_shader_parameter("figura", 0.0)
	# 1 · la ventana tapiada: la luz que ya no viene del sol
	Cine.plano({"de": Vector3(3.9, 1.15, 2.9), "a": Vector3(3.25, 1.5, 1.35), "mira": Vector3(2.9, 1.7, 0.1), "fov": 36.0, "dur": 12.0, "f": 0.25, "foco": Vector3(3, 1.6, 0.1)})
	await Cine.espera(1.2)
	Pantalla.negro(false, 4.0)
	await Cine.hasta(3.5)
	await Pantalla.decir("", "in_1", 4.0)
	await Cine.hasta(8.2)
	await Pantalla.decir("", "in_2", 3.8)
	# 2 · el televisor y las siluetas
	await Cine.hasta(12.2)
	Sonido.voz("tv_noticias", -9.0)
	Cine.plano({"de": Vector3(2.5, 0.95, 2.35), "a": Vector3(1.35, 0.98, 2.48), "mira": ojo_tv, "fov": 34.0, "dur": 12.5, "curva": "entra", "f": 0.35, "foco": ojo_tv})
	create_tween().tween_method(func(v: float) -> void: tv_mat.set_shader_parameter("figura", v), 0.0, 1.0, 5.0)
	await Cine.hasta(13.4)
	await Pantalla.decir("", "in_3", 5.0)
	await Cine.hasta(19.6)
	await Pantalla.decir("", "in_4", 3.8)
	# 3 · Ray y el tren, vistos desde el suelo
	await Cine.hasta(24.6)
	tv_mat.set_shader_parameter("figura", 0.0)
	Sonido.sfx("tren_juguete", tren.global_position, -6.0)
	Cine.plano({"de": Vector3(2.75, 0.16, 2.35), "a": Vector3(2.45, 0.24, 2.15), "mira": func() -> Vector3: return tren.global_position + Vector3(0, 0.12, 0), "mira_a": func() -> Vector3: return ray.figura.pos_hueso("head"), "fov": 38.0, "dur": 11.0, "f": 0.5})
	await Cine.hasta(25.6)
	await Pantalla.decir("", "in_5", 4.4)
	await Cine.hasta(31.0)
	await Pantalla.decir("", "in_6", 3.0)
	# 4 · el retrato
	await Cine.hasta(36.0)
	Cine.plano({"de": Vector3(1.15, 0.86, 1.35), "a": Vector3(0.92, 0.72, 1.52), "mira": Vector3(0.4, 0.645, 1.72), "fov": 30.0, "dur": 10.0, "f": 0.6})
	await Cine.hasta(37.2)
	await Pantalla.decir("", "in_7", 3.8)
	await Cine.hasta(42.4)
	await Pantalla.decir("", "in_8", 2.6)
	# 5 · Joe en la cocina
	await Cine.hasta(46.0)
	Cine.plano({"de": Vector3(6.75, 1.35, 1.7), "a": Vector3(7.15, 1.12, 2.35), "mira": func() -> Vector3: return joe.figura.pos_hueso("head") + Vector3(0.05, -0.12, 0), "fov": 36.0, "dur": 14.0, "f": 0.35})
	await Cine.hasta(47.6)
	await Pantalla.decir("", "in_9", 5.2)
	await Cine.hasta(54.4)
	Cine.plano({"de": func() -> Vector3: return ray.figura.pos_hueso("head") + Vector3(0.75, 0.02, -0.75), "a": func() -> Vector3: return ray.figura.pos_hueso("head") + Vector3(0.5, 0.06, -0.55), "mira": func() -> Vector3: return ray.figura.pos_hueso("head") + Vector3(0, 0.05, 0), "fov": 34.0, "dur": 8.0, "f": 0.6})
	await Pantalla.decir("", "in_10", 5.0)
	# 6 · la puerta
	await Cine.hasta(61.0)
	Cine.plano({"de": Vector3(1.0, 1.35, 5.72), "a": Vector3(3.55, 1.4, 5.62), "mira": Vector3(4.6, 1.15, 6.3), "fov": 44.0, "fov_a": 36.0, "dur": 11.0, "curva": "entra", "f": 0.2})
	await Cine.hasta(62.2)
	Pantalla.decir("", "in_11", 3.0)
	await Cine.hasta(65.6)
	p_sotano.golpe(0.7)
	Pantalla.decir("", "in_12", 4.0)
	await Cine.hasta(68.8)
	p_sotano.golpe(0.9)
	Cine.temblor(0.2)
	await Cine.hasta(71.2)
	p_sotano.golpe(1.3)
	Cine.temblor(0.7)
	# 7 · título: 72,0 s exactos
	await Cine.hasta(71.9)
	Pantalla.callar_subtitulo()
	Pantalla.negro(true, 0.0)
	var logo := Pantalla.logotipo(2.6, 2.4, 6.0) if not Pantalla.saltando else null
	await Cine.hasta(86.0)
	if logo:
		create_tween().tween_property(logo, "modulate:a", 0.0, 2.4)
	await Cine.hasta(89.5)
	Pantalla.quitar_titulo()
	joe.loco.sostener("")
	silla.position += Vector3(0.1, 0, 0.35)
	if solo_intro:
		Pantalla.saltando = false
		completado.emit("menu")
		return
	_noche(true)


# ---------------------------------------------------------------- la noche
func _noche(tras_intro: bool) -> void:
	if not tras_intro:
		_reparto_noche()
		joe.guion(true)
		Cine.empezar(false)
		Pantalla.negro(true, 0.0)
	Juego.punto_control("casa_noche")
	joe.colocar(Vector3(7.3, 0, 3.55), 2.2)
	joe.guion(true)
	Pantalla.saltando = false
	Sonido.musica("mus_casa", 5.0, true, -3.0)
	Cine.plano({"de": Vector3(6.75, 1.3, 1.6), "a": Vector3(6.6, 1.45, 2.3), "mira": Vector3(7.6, 1.35, 3.5), "fov": 44.0, "dur": 6.0})
	Pantalla.negro(false, 2.2)
	Pantalla.capitulo("cap1_n", "cap1")
	joe.loco.accion("mira_alrededor", 1.0)
	await Cine.espera(4.6)
	await Pantalla.decir("", "ca_inicio", 3.0)
	await fin_escena(1.8)
	Juego.jugando = true
	Pantalla.objetivo("ob_comida")
	_consejo_mover()
	_mobiliario_noche()


func _consejo_mover() -> void:
	var ini := joe.global_position
	var fin := func() -> bool: return joe.global_position.distance_to(ini) > 1.6
	if Ajustes.con_mando:
		Pantalla.consejo("tu_mover_m", {}, 9.0, fin)
	else:
		Pantalla.consejo("tu_mover", {"a": Ajustes.glifo("mover_adelante"), "b": Ajustes.glifo("mover_izquierda"), "c": Ajustes.glifo("mover_atras"), "d": Ajustes.glifo("mover_derecha")}, 9.0, fin)


func _mobiliario_noche() -> void:
	_lata = c.prop("lata", Vector3(8.95, 0.9, 0.36), 0, 0, "") if Atrezo.existe("lata") else Node3D.new()
	punto(Vector3(8.95, 1.0, 0.5), "it_lata", _coger_lata, 1.6)
	punto(Vector3(8.62, 0.95, 3.2), "it_whisky", _whisky, 1.35)
	punto(Vector3(0.6, 0.95, 2.6), "it_tele", func() -> void:
		apagar_tv()
		var n := get_node_or_null("SonidoTV")
		if n: n.queue_free()
		Pantalla.decir("", "ca_tele"), 1.4)
	punto(Vector3(0.45, 0.7, 1.72), "it_marco", _marco, 1.35)
	punto(Vector3(3.0, 1.5, 0.15), "it_ventana", func() -> void: Pantalla.decir("", "ca_ventana"), 1.35)
	punto(Vector3(10.4, 1.0, 1.5), "it_nevera", func() -> void:
		Pantalla.decir("", "ca_nevera"), 1.3)
	punto(Vector3(3.2, 1.5, 6.25), "it_espejo", _espejo, 1.2)
	punto(Vector3(1.8, 0.7, 2.9), "it_ray", _hablar_ray, 1.6)


func _hablar_ray() -> void:
	ray.mirar(joe)
	await Pantalla.decir("ray", "ca_ray_tren")
	await Pantalla.decir("joe", "ca_ray_tren_r")
	ray.mirar(null)
	await Pantalla.decir("", "ca_tren")


func _marco() -> void:
	Pantalla.documento(Foto.textura(1))
	await Pantalla.decir("", "ca_marco", 4.2)
	Pantalla.cerrar_documento()


func _espejo() -> void:
	await Pantalla.decir("", "ca_espejo", 2.6)
	await Pantalla.decir("", "ca_espejo2", 3.6)


func _whisky() -> void:
	joe.guion(true)
	joe.mirar(Vector3(8.62, 0.9, 3.2))
	Cine.empezar(false, 0.6)
	var h := joe.global_position + Vector3.UP * 1.45
	var lado := (Vector3(8.62, 1.0, 3.2) - h).normalized().cross(Vector3.UP)
	Cine.plano({"de": h + lado * 0.85 + Vector3(0, 0.1, 0), "a": h + lado * 0.7 + Vector3(0, 0.05, 0), "mira": Vector3(8.5, 1.0, 3.1).lerp(h, 0.45), "fov": 42.0, "dur": 9.0, "f": 0.4})
	var i := await Pantalla.elegir(["el_whisky_beber", "el_whisky_dejar"], 0.0)
	if i == 0:
		joe.loco.accion("beber", 1.0)
		await espera(1.5)
		Sonido.sfx("botella_beber", joe.global_position + Vector3.UP * 1.5)
		Juego.culpa += Juego.num("culpa_beber")
		Juego.decisiones["whisky"] = "beber"
		Juego.confianza -= 1
		Pantalla.ebriedad(1.0)
		await Pantalla.decir("", "ca_whisky_beber", 3.2)
		await Pantalla.decir("ray", "ca_whisky_ray", 2.4)
	else:
		Sonido.sfx("botella_dejar", Vector3(8.6, 0.8, 3.2))
		Juego.decisiones["whisky"] = "dejar"
		Juego.confianza += 1
		await Pantalla.decir("", "ca_whisky_dejar", 2.2)
	await fin_escena(1.0)


func _coger_lata() -> void:
	joe.guion(true)
	joe.loco.accion("coger", 1.4)
	await espera(1.0)
	Sonido.sfx("objeto_coger", _lata.global_position if _lata.is_inside_tree() else joe.global_position)
	_lata.visible = false
	Pantalla.decir("", "ca_lata", 4.6)
	await espera(0.8)
	joe.guion(false)
	Pantalla.objetivo("ob_sotano")
	punto(Vector3(4.3, 1.1, 6.35), "it_llave", _abrir_sotano, 1.35)


func _abrir_sotano() -> void:
	joe.guion(true)
	await joe.ir_a(Vector3(4.05, 0, 5.72), 1.0, 0.35)
	joe.loco.accion("coger", 1.5)
	await espera(0.55)
	Sonido.sfx("cerrojo", p_sotano.pomo())
	Pantalla.decir("", "so_puerta", 3.4)
	await espera(0.8)
	await p_sotano.mover(-100, 1.8)
	Sonido.nivel_ambiente("amb_sotano", 0.8)
	joe.guion(false)
	ray.seguir(joe)
	ray.distancia = 2.6
	_ray_se_queda()
	guia = Vector3(4.55, -2.7, 11.6)
	await llega(Vector3(4.55, -2.7, 11.2), 1.3)
	Sonido.acustica("sotano")
	Sonido.nivel_ambiente("amb_casa", 0.15)
	Sonido.musica("", 5.0)
	punto(Vector3(4.6, -1.7, 12.5), "it_dejar_lata", _escena_tom, 1.7)


## Ray baja solo dos peldaños: se queda arriba, a contraluz.
func _ray_se_queda() -> void:
	while is_inside_tree() and joe.global_position.y > -0.8:
		await get_tree().process_frame
	ray.quieto("idle_miedo")
	ray.colocar(Vector3(4.55, 0.0, 6.15), 0.0)
	ray.mirar(joe)
	ray.miedo = 0.5


func _escena_tom() -> void:
	await escena()
	await joe.ir_a(Vector3(4.5, -2.7, 12.05), 1.0, 0.0)
	var cab := func() -> Vector3: return joe.figura.pos_hueso("head")
	Cine.plano({"de": Vector3(5.9, -1.3, 11.55), "a": Vector3(5.6, -1.5, 11.7), "mira": Vector3(4.6, -1.6, 12.9), "fov": 42.0, "dur": 9.0, "f": 0.2})
	joe.loco.accion("arrodilla", 1.0)
	await Cine.espera(1.4)
	joe.loco.sostener("arrodillado")
	await Pantalla.decir("joe", "so_1")
	if Atrezo.existe("lata"):
		c.prop("lata", Vector3(4.55, -2.7, 12.5), 0, 0, "")
	Sonido.sfx("objeto_coger", Vector3(4.5, -2.6, 12.5), -6.0)
	await Pantalla.decir("joe", "so_2")
	# Tom sale de la sombra
	tom.figura.anim.play("arrastra", 0.4)
	Sonido.sfx("inf_arrastre", tom.global_position)
	Cine.plano({"de": Vector3(4.05, -1.75, 11.75), "a": Vector3(4.15, -1.7, 11.95), "mira": func() -> Vector3: return tom.figura.pos_hueso("head"), "fov": 40.0, "fov_a": 32.0, "dur": 8.0, "f": 0.4})
	var tw := create_tween()
	tw.tween_property(tom, "global_position", Vector3(4.6, -2.7, 13.28), 0.01 if Pantalla.saltando else 3.0)
	await Cine.espera(3.0)
	tom.figura.anim.play("mira", 0.6)
	tom.cuerpo.mirar = joe.global_position + Vector3.UP * 1.0
	tom.cuerpo.mirar_peso = 1.0
	joe.mirar(tom)
	await Pantalla.decir("", "so_3", 4.6)
	await Pantalla.decir("tom", "so_tom", 2.6)
	# Ray, arriba, a contraluz
	joe.loco.sostener("")
	joe.loco.accion("arrodilla_sube", 1.0)
	Cine.plano({"de": Vector3(4.55, -2.0, 11.6), "a": Vector3(4.55, -1.75, 11.2), "mira": Vector3(4.55, 0.75, 6.3), "fov": 40.0, "fov_a": 30.0, "dur": 9.0, "f": 0.25})
	await Cine.espera(1.2)
	await Pantalla.decir("ray", "so_ray", 3.6)
	joe.mirar(ray)
	create_tween().tween_property(joe.figura, "rotation:y", PI, 0.8)
	Cine.plano({"de": func() -> Vector3: return cab.call() + Vector3(0.75, -0.05, -0.8), "a": func() -> Vector3: return cab.call() + Vector3(0.55, 0.0, -0.65), "mira": cab, "fov": 36.0, "dur": 12.0, "f": 0.5})
	var r := await preguntar("tom")
	await Pantalla.decir("", "so_fin_" + r, 4.0)
	Sonido.sfx("radio_click", radio.global_position)
	await fin_escena(1.4)
	_hacia_la_radio()


# ---------------------------------------------------------------- el boletín
func _hacia_la_radio() -> void:
	var emisor := Sonido.voz_en("amb_radio_estatica", radio, 2.0)
	emisor.max_distance = 40.0
	emisor.unit_size = 9.0
	Pantalla.objetivo("ob_radio")
	Pantalla.decir("", "ra_emisora", 4.6)
	ray.quieto("")
	ray.colocar(Vector3(2.0, 0, 3.4), 1.2)
	ray.mirar(radio)
	ray.miedo = 0.2
	guia = Vector3(3.6, 0, 3.4)
	await llega(Vector3(2.4, 0, 5.3), 1.2)
	Sonido.acustica("interior")
	Sonido.nivel_ambiente("amb_sotano", 0.0)
	Sonido.nivel_ambiente("amb_casa", 0.7)
	p_sotano.mover(0, 1.4, "puerta_cerrar")
	punto(Vector3(3.2, 0.75, 2.4), "it_radio", _boletin.bind(emisor), 1.7)


func _boletin(emisor: AudioStreamPlayer3D) -> void:
	await escena()
	await joe.ir_a(Vector3(2.55, 0, 1.75), 1.2, 0.75)
	joe.loco.sostener("arrodillado")
	joe.mirar(radio)
	Sonido.sfx("radio_click", radio.global_position)
	Sonido.voz_en("radio_boletin", radio, 3.0)
	create_tween().tween_property(emisor, "volume_db", -16.0, 1.0)
	Cine.plano({"de": Vector3(2.05, 0.75, 3.3), "a": Vector3(2.35, 0.7, 2.95), "mira": Vector3(3.15, 0.66, 2.35), "fov": 38.0, "fov_a": 30.0, "dur": 9.0, "f": 0.5})
	await Cine.espera(0.9)
	await Pantalla.decir("radio", "ra_1", 5.2)
	await Pantalla.decir("radio", "ra_2", 6.8)
	Cine.plano({"de": Vector3(3.75, 1.0, 2.55), "a": Vector3(3.55, 1.05, 2.45), "mira": func() -> Vector3: return joe.figura.pos_hueso("head"), "fov": 34.0, "dur": 12.0, "f": 0.5})
	joe.figura.expresar({"miedo": 0.5, "tristeza": 0.3})
	await Pantalla.decir("radio", "ra_3", 3.2)
	await Pantalla.decir("radio", "ra_4", 3.7)
	await Pantalla.decir("radio", "ra_5", 3.9)
	Sonido.sfx("radio_muere", radio.global_position, 3.0)
	emisor.queue_free()
	await Cine.espera(1.6)
	joe.figura.expresar({"tristeza": 0.6, "entorna": 0.4})
	await Pantalla.decir("", "ra_pilas", 3.8)
	Cine.plano({"de": Vector3(3.2, 1.15, 2.0), "a": Vector3(2.95, 1.1, 2.2), "mira": func() -> Vector3: return ray.figura.pos_hueso("head"), "fov": 34.0, "dur": 7.0, "f": 0.5})
	ray.mirar(joe)
	await Pantalla.decir("ray", "ra_ray", 3.4)
	joe.figura.expresar({"tristeza": 0.35, "entorna": 0.15})
	await Pantalla.negro(true, 2.2)
	Sonido.musica("", 2.0)
	await Pantalla.decir("", "dia_1", 5.2)
	await Pantalla.decir("", "dia_2", 4.2)
	joe.loco.sostener("")
	Juego.punto_control("casa_dia")
	completado.emit("recargar")


# ---------------------------------------------------------------- al día siguiente: la maleta
func _preparar_dia() -> void:
	poner_joe(Vector3(8.6, 0, 8.4), 0.6)
	joe.interior = true
	joe.puede_correr = false
	joe.puede_atacar = false
	joe.puede_mano = false
	joe.habla_consigo = false
	mente.anillo = 0.0
	poner_ray(Vector3(9.35, 0, 7.6), 0.5)
	ray.quieto("")
	p_cuarto.mover(-95, 0.01, "")
	apagar_tv()
	quinque_luz.visible = false
	_luces.erase(quinque_luz)
	ambiental(Color(0.50, 0.54, 0.60), 0.72)
	Sonido.acustica("interior")
	Sonido.ambiente({"amb_casa": 0.8})
	Sonido.musica("mus_casa", 4.0, true, -3.0)
	Sonido.sfx("tv_apagar", null, -60.0)


func _dia() -> void:
	_preparar_dia()
	maleta = c.prop("maleta", Vector3(8.95, 0.0, 8.95), 200, 0, "")
	Pantalla.negro(true, 0.0)
	await escena(true)
	ray.mirar(joe)
	Cine.plano({"de": Vector3(8.1, 0.6, 10.0), "a": Vector3(8.15, 0.95, 9.9), "mira": Vector3(9.0, 0.5, 8.7), "mira_a": Vector3(9.1, 1.0, 8.0), "fov": 46.0, "dur": 7.0, "f": 0.2})
	Pantalla.negro(false, 2.0)
	Sonido.sfx("cremallera", maleta.global_position)
	joe.loco.accion("coger", 1.0)
	await Cine.espera(3.2)
	await Pantalla.decir("ray", "ma_1", 5.4)
	await fin_escena(1.4)
	Juego.jugando = true
	Pantalla.objetivo("ob_maleta")
	for r: String in SITIO_RECUERDOS:
		_poner_recuerdo(r)
	punto(Vector3(5.5, 0.35, 6.05), "it_linterna", _coger_linterna, 1.4)


func _poner_recuerdo(r: String) -> void:
	var d: Array = SITIO_RECUERDOS[r]
	var n: Node3D
	if r == "carta":
		n = c.prop("carta", Vector3(4.6, 1.02, 0.36), 0, 0, "", 1.0, Vector3(-0.25, 0.2, 0))
	elif r == "dibujo":
		n = c.prop("dibujo", d[1], 0, 0, "", 1.25)
	else:
		n = c.prop(r, d[1], d[2], 0, "", 1.6 if r == "anillo" else 1.0)
	var l := omni((d[1] if r != "carta" else Vector3(4.6, 1.02, 0.36)) + Vector3(0, 0.28, 0.12), Color(1.0, 0.68, 0.36), 0.45, 1.5, false, 0.0)
	var i := punto(n.global_position + Vector3.UP * 0.08, "it_" + r, _llevar.bind(r), 1.55)
	i.una_vez = false
	_items[r] = [n, i, l]


func _llevar(r: String) -> void:
	if Juego.recuerdos.size() >= 3 or r in Juego.recuerdos:
		return
	joe.loco.accion("coger", 1.6)
	Sonido.sfx("objeto_coger", (_items[r][0] as Node3D).global_position)
	Juego.recuerdos.append(r)
	Juego.recuerdos_cambiados.emit()
	(_items[r][1] as Interactuable).activo = false
	(_items[r][2] as Node3D).visible = false
	(_items[r][0] as Node3D).visible = false
	var impreso := r in ["dibujo", "carta"]
	if impreso:
		Pantalla.documento(load("res://assets/art/ui/%s.png" % r))
	await Pantalla.decir("", "co_" + r, 4.6 if impreso else 4.0)
	if impreso:
		Pantalla.cerrar_documento()
	if Juego.recuerdos.size() == 3:
		for k: String in _items:
			(_items[k][1] as Interactuable).activo = false
			(_items[k][2] as Node3D).visible = false
		await Pantalla.decir("", "ma_llena", 3.6)
		_comprobar_maleta()


func _coger_linterna() -> void:
	joe.loco.accion("coger", 1.6)
	Sonido.sfx("objeto_coger", joe.global_position)
	Juego.linterna = true
	Pantalla.decir("", "ma_linterna", 3.4)
	_comprobar_maleta()


func _comprobar_maleta() -> void:
	if _mochila_lista:
		return
	if Juego.recuerdos.size() < 3:
		return
	if not Juego.linterna:
		Pantalla.objetivo("ob_linterna")
		return
	_mochila_lista = true
	Pantalla.objetivo("ob_cerrar")
	punto(maleta.global_position + Vector3(0, 0.35, 0), "it_maleta", _cerrar_maleta, 1.7)


func _cerrar_maleta() -> void:
	await escena()
	joe.colocar(Vector3(8.75, 0, 8.2), 0.4)
	ray.colocar(Vector3(9.4, 0, 7.75), -0.95)
	joe.loco.accion("coger", 1.0)
	Sonido.sfx("cremallera", maleta.global_position)
	Cine.plano({"de": Vector3(7.55, 0.9, 7.2), "a": Vector3(7.7, 1.05, 7.0), "mira": Vector3(9.05, 0.85, 8.1), "fov": 44.0, "dur": 7.0, "f": 0.25})
	await Cine.espera(1.8)
	maleta.visible = false
	ray.poner_mochila(true)
	Sonido.sfx("ropa", ray.global_position)
	create_tween().tween_property(joe.figura, "rotation:y", 2.1, 0.7)
	joe.mirar(ray)
	ray.mirar(joe)
	await Pantalla.decir("joe", "ma_2", 4.0)
	# abrazo: Joe se arrodilla a su altura
	joe.loco.accion("arrodilla", 1.1)
	await Cine.espera(1.3)
	joe.loco.sostener("arrodillado")
	Cine.plano({"de": Vector3(8.2, 1.0, 7.0), "a": Vector3(8.4, 0.98, 7.15), "mira": Vector3(9.05, 0.95, 7.95), "fov": 36.0, "dur": 12.0, "f": 0.5})
	await ray.ir_a(joe.global_position + joe.frente() * 0.42, 0.9, 2.1 + PI)
	ray.quieto("abraza")
	joe.loco.cuerpo.brazo = {"l": ray.global_position + Vector3(0, 0.78, 0) + joe.frente() * 0.12, "r": ray.global_position + Vector3(0, 0.66, 0) + joe.frente() * 0.12}
	joe.loco.cuerpo.brazo_peso = {"l": 0.8, "r": 0.8}
	Sonido.sfx("tela_chaqueta", joe.global_position + Vector3.UP, -6.0)
	Juego.culpa -= 12.0
	await Pantalla.decir("joe", "ma_3", 5.2)
	await Pantalla.decir("ray", "ma_4", 4.8)
	joe.loco.cuerpo.brazo_peso = {"l": 0.0, "r": 0.0}
	ray.quieto("")
	joe.loco.sostener("")
	joe.loco.accion("arrodilla_sube", 1.0)
	await Cine.espera(0.8)
	await fin_escena(1.4)
	Juego.punto_control("casa_sotano")
	_abajo()


func _cuarto_listo() -> void:
	Pantalla.negro(true, 0.0)
	Pantalla.negro(false, 1.2)
	joe.modo = Jugador.Modo.LIBRE
	joe.camara_juego().make_current()
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	Pantalla.mostrar_hud(true)


# ---------------------------------------------------------------- bajar a por los tablones: Tom está suelto
const ZONA_TOM := AABB(Vector3(1.2, -3.0, 11.3), Vector3(7.0, 2.6, 9.9))

static var _subir := ""  ## respuesta ya dada en esta sesión, para no repetir la escena al reintentar

func _abajo() -> void:
	if Juego.muertes == 0:
		_subir = ""
	Juego.jugando = true
	ray.poner_mochila(true)
	ray.seguir(joe)
	joe.puede_mano = true
	Pantalla.objetivo("ob_mano")
	Pantalla.consejo("tu_mano", {}, 8.0, func() -> bool: return joe.de_la_mano)
	_recordar_mano()
	while is_inside_tree() and not joe.de_la_mano:
		await get_tree().process_frame
	if not is_inside_tree():
		return
	Pantalla.objetivo("ob_tablones")
	reja.queue_free()
	for t: Array in [[3.9, 12.3, 20.0, 0.0], [5.2, 12.9, -35.0, 0.0], [4.9, 12.0, 70.0, 0.07]]:
		c.prop("tablon", Vector3(t[0], -2.68 + t[3], t[1]), t[2], 0.1, "")
	await punto(Vector3(4.3, 1.1, 6.35), "it_llave", func() -> void: pass, 1.35).usado
	if _subir != "":  # ya se vivió esta despedida: tras caer se vuelve directo a la escalera
		Juego.responder("subir", _subir)
	await escena()
	joe.colocar(Vector3(4.0, 0, 5.86), -1.1)
	ray.quieto("idle_miedo")
	ray.colocar(Vector3(3.05, 0, 5.42), 1.2)
	ray.miedo = 0.6
	ray.mirar(joe)
	joe.mirar(ray)
	Cine.plano({"de": Vector3(5.15, 1.35, 5.12), "a": Vector3(4.95, 1.25, 5.1), "mira": Vector3(3.35, 1.2, 5.62), "fov": 52.0, "dur": 14.0, "f": 0.3})
	if _subir == "":
		await Pantalla.decir("joe", "ab_1", 3.8)
		await Pantalla.decir("ray", "ab_ray", 2.4)
		await preguntar("subir")
		_subir = String(Juego.decisiones.get("subir", "callar"))
	joe.mirar(null)
	joe.girar_a(0.35, 4.0)
	Sonido.sfx("cerrojo", p_sotano.pomo())
	Cine.plano({"de": Vector3(4.55, 1.5, 7.6), "a": Vector3(4.55, 1.45, 8.1), "mira": Vector3(4.4, 1.35, 5.6), "fov": 50.0, "dur": 4.0})
	await p_sotano.mover(-100, 1.6)
	Sonido.nivel_ambiente("amb_sotano", 0.9)
	Sonido.musica("", 5.0)
	await fin_escena(1.4)
	_soltar_a_tom()
	joe.habla_consigo = true
	joe.puede_correr = true
	joe.consuelo = [Vector3(4.55, -2.0, 9.4), 2.7]
	mente.anillo = 1.0
	Juego.culpa = maxf(Juego.culpa, 24.0)
	Juego.linterna = true
	joe._luz.visible = true
	Pantalla.objetivo("ob_coger")
	Pantalla.consejo("tu_linterna", {"t": Ajustes.glifo("linterna")}, 6.0)
	guia = Vector3(4.55, -2.7, 11.4)
	_cuenta_de_ray()
	await llega(Vector3(4.55, -2.7, 10.6), 1.0)
	Sonido.acustica("sotano")
	Pantalla.decir("", "ab_reja", 2.8)
	await espera(3.0)
	Pantalla.consejo("tu_culpa", {}, 8.0)
	guia = null
	punto(Vector3(2.2, -1.9, 20.0), "it_silla", func() -> void: Pantalla.decir("", "ab_silla", 4.6), 1.5)
	var faltan := [2]
	_coger_abajo("tablon", Vector3(6.9, -2.66, 19.3), "it_tablones", faltan)
	_coger_abajo("caja_herramientas", Vector3(2.0, -2.7, 18.2), "it_clavos", faltan)
	await espera(7.0)
	if not Juego.recuerdos.is_empty() and faltan[0] > 0:
		await Pantalla.consejo("tu_recuerdo", {"t": Ajustes.glifo("recuerdo")}, 7.0)
	while is_inside_tree() and faltan[0] > 0:
		await get_tree().process_frame
	if not is_inside_tree():
		return
	# la bombilla muere y Tom lo oye pensar
	Sonido.sfx("tv_apagar", sot_luz.global_position, 4.0)
	_luces.erase(sot_luz)
	sot_luz.visible = false
	sot_bombilla.visible = false
	Juego.culpa += 22.0
	Pantalla.decir("", "ab_luz", 2.0)
	Pantalla.objetivo("ob_subir")
	guia = Vector3(4.1, 0, 5.75)
	await espera(1.2)
	if is_instance_valid(tom) and tom.estado != Infectado.Estado.RECUERDO:
		Sonido.musica("stg_descubierto", 0.0, false)
	await llega(Vector3(4.2, 0, 5.8), 0.75)
	_portazo()


func _recordar_mano() -> void:
	await espera(9.0)
	while is_inside_tree() and not joe.de_la_mano:
		await Pantalla.consejo("ac_mano_tecla", {"t": Ajustes.glifo("mano")}, 6.0, func() -> bool: return joe.de_la_mano)
		await espera(3.0)


func _soltar_a_tom() -> void:
	if region == null:
		navegacion(AABB(Vector3(1.2, -3, 10.2), Vector3(7.0, 2.5, 11.0)))
	tom = Infectado.crear(self, "tom", Vector3(6.2, -2.7, 17.4), 2.0, [Vector3(6.6, -2.7, 13.4), Vector3(2.7, -2.7, 13.6), Vector3(2.5, -2.7, 17.9), Vector3(6.6, -2.7, 17.6)] as Array[Vector3])
	tom.zona = ZONA_TOM
	tom.vida = 999
	tom.prisa = 0.82
	figuras["tom"] = tom.figura
	tom.ante_recuerdo.connect(func(r: String) -> void:
		if r == "petaca":
			await Pantalla.decir("tom", "ab_tom_petaca", 2.6)
			Pantalla.decir("", "ab_petaca", 3.4))
	tom.alertado.connect(func(_t: Infectado) -> void: Pantalla.decir("tom", ["ab_tom_1", "ab_tom_2", "ab_tom_3"].pick_random(), 2.0))


## Ray cuenta desde arriba. Mientras Joe lo oye cerca de la escalera, la culpa afloja.
func _cuenta_de_ray() -> void:
	ray.quieto("idle_miedo")
	ray.colocar(Vector3(4.45, 0, 5.95), 0.0)
	ray.mirar(joe)
	var i := 1
	while is_inside_tree() and joe.consuelo != null and i <= 9:
		await espera(7.0)
		if not is_inside_tree() or joe.consuelo == null:
			return
		if joe.modo == Jugador.Modo.LIBRE and Pantalla._sub.modulate.a < 0.05:
			Pantalla.decir("ray", "ab_cuenta_%d" % i, 1.8)
			i += 1


func _coger_abajo(objeto: String, pos: Vector3, clave: String, faltan: Array) -> void:
	var n: Node3D
	if objeto == "tablon":
		n = Node3D.new()
		add_child(n)
		for k in 3:
			var t := Atrezo.crear("tablon")
			n.add_child(t)
			t.position = Vector3(0, k * 0.07, 0)
			t.rotation.y = 1.5 + k * 0.05
		n.position = pos
	else:
		n = c.prop(objeto, pos, 70, 0.1, "")
	var l := omni(pos + Vector3(0, 0.5, 0), Color(1.0, 0.68, 0.36), 0.4, 1.6, false, 0.0)
	await punto(pos + Vector3.UP * 0.3, clave, func() -> void: pass, 1.6, 1.8).usado
	joe.loco.accion("coger", 1.5)
	Sonido.sfx("tablon" if objeto == "tablon" else "objeto_coger", pos, 0.0)
	n.visible = false
	l.visible = false
	faltan[0] -= 1


func _portazo() -> void:
	guia = null
	joe.consuelo = null
	joe.habla_consigo = false
	mente.anillo = 0.0
	await escena()
	joe.colocar(Vector3(4.5, 0, 5.66), 0.0)
	ray.colocar(Vector3(3.2, 0, 5.4), 0.9)
	ray.miedo = 0.8
	tom.queue_free()
	Sonido.sfx("inf_ataque", Vector3(4.5, -1.0, 7.6), 2.0)
	Cine.plano({"de": Vector3(2.4, 1.3, 5.35), "a": Vector3(2.75, 1.35, 5.4), "mira": Vector3(4.6, 1.2, 6.2), "fov": 46.0, "dur": 4.0, "mano": 1.4})
	joe.loco.accion("proteger", 1.6)
	p_sotano.mover(0, 0.32, "puerta_cerrar")
	await Cine.espera(0.4)
	Cine.temblor(0.6)
	Sonido.sfx("cerrojo", p_sotano.pomo())
	await Cine.espera(0.7)
	p_sotano.golpe(1.5)
	Cine.temblor(0.9)
	await Cine.espera(0.9)
	await Pantalla.decir("ray", "ab_ray_fin", 2.4)
	await fin_escena(0.9)
	Juego.salud = 100.0
	Juego.punto_control("casa_sellar")
	_sellar()


# ---------------------------------------------------------------- tapiar la puerta
func _sellar() -> void:
	Juego.jugando = true
	ray.poner_mochila(true)
	ray.seguir(joe)
	joe.puede_mano = true
	joe.puede_correr = false
	Sonido.acustica("interior")
	Sonido.nivel_ambiente("amb_sotano", 0.25)
	Pantalla.objetivo("ob_sellar")
	c.prop("tablon", Vector3(3.3, 0.02, 6.05), 4, 0, "")
	c.prop("tablon", Vector3(3.25, 0.09, 6.1), -3, 0, "")
	for i in 3:
		await punto(Vector3(4.6, 1.2, 6.3), "it_tablon", _clavar.bind(i), 1.5).usado
		while joe.modo == Jugador.Modo.GUION:
			await get_tree().process_frame
	_irse()


func _clavar(i: int) -> void:
	joe.soltar_mano()
	joe.guion(true)
	Cine.empezar(false, 0.7)
	ray.quieto("idle_miedo")
	ray.colocar(Vector3(3.15, 0, 5.55), 1.0)
	ray.mirar(p_sotano.pomo())
	ray.miedo = 0.35 + i * 0.2
	joe.colocar(Vector3(4.62, 0, 5.78), 0.0)
	var y: float = [1.55, 0.95, 1.25][i]
	joe.mirar(Vector3(4.7, y, 6.35))
	var planos := [
		{"de": Vector3(3.2, 1.55, 5.25), "a": Vector3(3.35, 1.5, 5.3), "mira": Vector3(4.65, 1.3, 6.2), "fov": 46.0},
		{"de": Vector3(6.2, 1.2, 5.35), "a": Vector3(6.0, 1.25, 5.35), "mira": Vector3(4.5, 1.2, 6.1), "fov": 42.0},
		{"de": Vector3(4.0, 0.75, 5.2), "a": Vector3(4.1, 0.8, 5.25), "mira": Vector3(4.65, 1.45, 6.2), "fov": 44.0},
	]
	var p: Dictionary = planos[i]
	p["dur"] = 5.0
	p["mano"] = 0.8
	Cine.plano(p)
	var mart := joe.empunar("martillo")
	Sonido.sfx("tablon", Vector3(4.55, y, 6.3))
	var t := c.prop("tablon", Vector3(4.55, y, 6.27), 0, 0, "", 0.86, Vector3(PI * 0.5, 0, [0.07, -0.05, 0.42][i]))
	t.visible = true
	await espera(0.5)
	for k in 3:
		joe.loco.accion("martillar", 1.0, 0.08, 0.12)
		await espera(0.42)
		Sonido.sfx("martillo", Vector3(4.55 + (k - 1) * 0.3, y, 6.3), 1.0)
		Cine.temblor(0.22)
		Ajustes.vibrar(0.3, 0.4, 0.1)
		await espera(0.36)
	mart.queue_free()
	match i:
		0: await Pantalla.decir("", "se_1", 3.6)
		1:
			p_sotano.golpe(1.0)
			Cine.temblor(0.5)
			await Pantalla.decir("tom", "se_tom1", 2.6)
			p_sotano.golpe(1.0)
			await Pantalla.decir("ray", "se_ray", 2.0)
		2:
			p_sotano.golpe(1.4)
			Cine.temblor(0.6)
			await Pantalla.decir("tom", "se_tom2", 2.8)
			Juego.culpa += 14.0
			joe.figura.expresar({"tristeza": 0.8, "entorna": 0.4})
			joe.mirar(Vector3(4.75, 1.05, 6.3))
			Cine.plano({"de": Vector3(5.5, 1.5, 6.0), "a": Vector3(5.32, 1.5, 6.0), "mira": Vector3(4.6, 1.5, 5.82), "fov": 38.0, "dur": 9.0, "f": 0.5})
			await Mente.acusa("v_llave", -2.0)
			await Pantalla.decir("joe", "se_2", 3.2)
			await Pantalla.decir("", "se_3", 2.4)
	await fin_escena(0.8)
	ray.seguir(joe)
	ray.mirar(null)


func _irse() -> void:
	Pantalla.objetivo("ob_salir")
	ray.miedo = 0.3
	punto(Vector3(0.15, 1.1, 5.7), "it_salir", _salida, 1.6)
	for i in 6:
		await espera(randf_range(5.0, 8.0))
		if not is_inside_tree() or joe.modo == Jugador.Modo.GUION:
			return
		p_sotano.golpe(randf_range(0.4, 0.9))


func _salida() -> void:
	await escena()
	Sonido.musica("", 6.0)
	joe.colocar(Vector3(0.95, 0, 5.72), -PI * 0.5)
	ray.quieto("")
	ray.colocar(Vector3(1.65, 0, 5.85), -PI * 0.5)
	Cine.plano({"de": Vector3(3.4, 1.25, 5.75), "a": Vector3(2.9, 1.1, 5.72), "mira": Vector3(0.6, 1.15, 5.75), "fov": 40.0, "dur": 8.0, "f": 0.2})
	foco(Vector3(-3.5, 3.0, 5.7), Vector3(2.5, 0.0, 5.7), Color(0.72, 0.8, 0.92), 60.0, 12.0, 22.0, true, 4.0)
	Sonido.sfx("cerrojo", Vector3(0, 1, 5.7))
	p_calle.mover(92, 2.6)
	Sonido.nivel_ambiente("amb_calle", 0.6)
	await Cine.espera(2.6)
	joe.ir_a(Vector3(-0.6, 0, 5.72), 0.8)
	await ray.ir_a(Vector3(0.75, 0, 5.75), 0.8)
	# la última mirada
	ray.mirar(Vector3(3.5, 0.9, 4.2))
	await ray.ir_a(Vector3(0.74, 0, 5.75), 0.5, PI * 0.42)
	Cine.plano({"de": Vector3(1.75, 1.05, 5.4), "a": Vector3(1.6, 1.07, 5.45), "mira": func() -> Vector3: return ray.figura.pos_hueso("head"), "fov": 32.0, "dur": 8.0, "f": 0.6})
	await Cine.espera(0.8)
	await Pantalla.decir("ray", "sa_ray", 2.6)
	await Pantalla.decir("", "sa_joe", 4.4)
	await Pantalla.negro(true, 2.2)
	Cine.terminar(null)
	Juego.jugando = false
	completado.emit("calle")


# ---------------------------------------------------------------- táctica del robot de pruebas en el sótano
func robot(r: Robot, delta: float) -> bool:
	if joe.consuelo == null or tom == null or not is_instance_valid(tom):
		return false
	if fmod(r.t, 2.0) < delta:
		r.nota("sótano joe %s tom %s a %.1f m · culpa %d radio %.1f atención %.2f estado %d salud %d" % [joe.global_position.snappedf(0.1), tom.global_position.snappedf(0.1), tom.global_position.distance_to(joe.global_position), Juego.culpa, Juego.radio_culpa(), tom.atencion, tom.estado, Juego.salud])
	if joe.global_position.y > -2.4 or r.opcion("torpe"):
		return false
	var caza := tom.estado in [Infectado.Estado.SEGUIR, Infectado.Estado.EMBESTIR]
	joe.agachado = not caza and guia == null and tom.estado != Infectado.Estado.RECUERDO
	if caza and joe.modo == Jugador.Modo.LIBRE:
		if not Juego.recuerdos.is_empty() and joe._aturdido <= 0.0:
			r.nota("DEJA " + String(Juego.recuerdos[0]))
			joe.soltar_recuerdo()
		elif guia == null:
			r.ir(self, Vector3(4.55, -2.7, 9.6), delta, true)
			return true
	if caza or tom.estado == Infectado.Estado.RECUERDO or guia != null:
		return false
	var peligro := Juego.radio_culpa() + 0.7
	if tom.global_position.distance_to(joe.global_position) < peligro and joe._inter == null:
		var mejor := Vector3(4.55, -2.7, 10.4)
		for p: Vector3 in [Vector3(6.6, -2.7, 13.4), Vector3(2.7, -2.7, 13.6), Vector3(2.5, -2.7, 17.9), Vector3(6.6, -2.7, 17.6), Vector3(6.6, -2.7, 19.4)]:
			var a := (p - joe.global_position).normalized()
			if p.distance_to(tom.global_position) > mejor.distance_to(tom.global_position) and a.dot((tom.global_position - joe.global_position).normalized()) < 0.4:
				mejor = p
		if joe.global_position.distance_to(mejor) > 0.6:
			r.ir(self, mejor, delta)
		return true
	return false
