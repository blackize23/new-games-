extends Node
## Rueda las tomas del tráiler con el propio juego, cuadro a cuadro y a 24 por segundo.
## args: toma=<nombre> sal=<carpeta> [previa=<n>]  ·  previa: solo n cuadros repartidos, para revisar encuadres.
## El montaje, los rótulos y el sonido se hacen en tools/trailer/.

const DUR := {
	"escalera": 3.9, "tom": 3.9, "eleccion": 6.7, "decepcion": 3.4, "anillo": 7.9, "sonrisa": 3.6,
	"cocina": 3.8, "salida": 5.1, "calle": 4.7, "manos": 3.5, "abrazo": 3.2,
	"juego_cocina": 3.4, "linterna": 4.1, "ronda": 3.9, "juego_sotano": 4.4, "embiste": 2.0, "huida": 2.3, "portazo": 2.0,
	"clavar1": 1.7, "clavar2": 1.7, "golpes": 2.5, "llave": 4.5, "epilogo": 5.9, "titulo": 7.2,
}

var _a := {}
var n: Nivel
var _t := 0.0


func _ready() -> void:
	for s in OS.get_cmdline_user_args():
		if "=" in s:
			_a[s.get_slice("=", 0)] = s.substr(s.find("=") + 1)
	seed(11)
	Ajustes.calidad_forzada = int(_a.get("calidad", "1"))
	Ajustes.aplicar_video()
	RenderingServer.render_loop_enabled = false
	Pantalla.param("grano", 0.0)
	seed(33)  # cada pase de una toma sale igual
	var toma: String = _a["toma"]
	if toma == "titulo":  # el logotipo del juego, sin nivel detrás
		Pantalla.negro(true, 0.0)
		Pantalla.logotipo(2.6, 2.4, 20.0)
		await _rodar(toma)
		return
	Juego.nueva()
	Juego.recuerdos = ["bufanda", "petaca", "dibujo"]
	n = Capitulo2.new() if toma in ["anillo", "sonrisa", "calle", "manos"] else Capitulo1.new()
	add_child(n)
	n.construir()
	await get_tree().process_frame
	if n is Capitulo2:  # reflejos en pantalla: caros aquí y sin suelos pulidos que los luzcan
		n.entorno.environment.ssr_enabled = false
	Pantalla.negro(false, 0.0)
	await call("_" + toma)
	await _rodar(toma)


func seg(s: float) -> void:
	var t := 0.0
	while t < s:
		await get_tree().process_frame
		t += get_process_delta_time()


func _rodar(toma: String) -> void:
	var total := int(float(DUR[toma]) * 24.0)
	var previa := int(_a.get("previa", "0"))
	var quiero := range(total)
	if previa > 0:
		quiero = range(previa).map(func(i: int) -> int: return int((i + 0.5) * total / previa))
	var ini := Time.get_ticks_msec()
	if previa == 0:  # calienta sombras, niebla y suavizado temporal con la escena detenida en su primer instante
		RenderingServer.render_loop_enabled = true
		for i in 5:
			await RenderingServer.frame_post_draw
	for i in total:
		if previa > 0:
			RenderingServer.render_loop_enabled = quiero.any(func(q: int) -> bool: return i <= q and i > q - 4)
			await get_tree().process_frame
			if not i in quiero:
				continue
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_jpg("%s/%s_%04d.jpg" % [_a["sal"], toma, i], 0.97)
	print("TOMA %s: %d cuadros en %d s" % [toma, quiero.size(), (Time.get_ticks_msec() - ini) / 1000])
	OS.kill(OS.get_process_id())


func plano(p: Dictionary) -> void:
	if not Cine.activo:
		Cine.empezar(false, 0.0)
	Pantalla.bandas(0.0, 0.0)
	Pantalla.onda.visible = false
	Cine.plano(p)


# ---------------------------------------------------------------- capítulo 1 · noche
func _noche() -> Capitulo1:
	var k := n as Capitulo1
	k._reparto_noche()
	k.joe.guion(true)
	return k


func _sotano_noche() -> Capitulo1:
	var k := _noche()
	k.p_sotano.mover(-100, 0.01, "")
	k.joe.colocar(Vector3(4.5, -2.7, 12.05), 0.0)
	k.ray.quieto("idle_miedo")
	k.ray.colocar(Vector3(4.55, 0.0, 6.15), 0.0)
	k.ray.mirar(k.joe)
	k.ray.miedo = 0.5
	k.tom.global_position = Vector3(4.6, -2.7, 13.28)
	k.tom.figura.rotation.y = PI
	k.tom.cuerpo.mirar = k.joe.global_position + Vector3.UP * 1.55
	k.tom.cuerpo.mirar_peso = 1.0
	return k


func _escalera() -> void:
	var k := _sotano_noche()
	k.joe.colocar(Vector3(4.5, -2.7, 16.0), PI)
	k.ray.mirar(Vector3(4.55, -0.9, 9.5))
	k.ray.figura.expresar({"tristeza": 0.6, "miedo": 0.4})
	k.omni(Vector3(4.8, 1.75, 6.95), Color(1.0, 0.74, 0.48), 1.1, 3.2, false, 0.2)
	plano({"de": Vector3(4.55, -0.75, 9.3), "a": Vector3(4.55, 0.15, 7.7), "mira": Vector3(4.55, 0.8, 6.15), "mira_a": Vector3(4.55, 1.02, 6.15), "fov": 36.0, "fov_a": 32.0, "dur": 5.0, "f": 0.2})
	await seg(1.0)


func _tom() -> void:
	var k := _sotano_noche()
	k.joe.visible = false
	k.joe.colocar(Vector3(2.4, -2.7, 11.2), 0.0)
	k.tom.global_position = Vector3(4.6, -2.7, 14.2)
	k.tom.figura.anim.play("arrastra")
	create_tween().tween_property(k.tom, "global_position", Vector3(4.6, -2.7, 13.35), 3.4)
	plano({"de": Vector3(4.05, -1.75, 11.75), "a": Vector3(4.15, -1.7, 11.95), "mira": func() -> Vector3: return k.tom.figura.pos_hueso("head"), "fov": 36.0, "fov_a": 25.0, "dur": 4.0, "f": 0.4})
	await seg(0.2)


func _eleccion() -> void:
	var k := _sotano_noche()
	k.joe.colocar(Vector3(4.5, -2.7, 12.05), PI)
	k.joe.mirar(k.ray)
	k.joe.figura.expresar({"tristeza": 0.8, "miedo": 0.3})
	var cab := func() -> Vector3: return k.joe.figura.pos_hueso("head")
	plano({"de": func() -> Vector3: return cab.call() + Vector3(0.72, -0.02, -0.82), "a": func() -> Vector3: return cab.call() + Vector3(0.5, 0.02, -0.66), "mira": cab, "fov": 40.0, "dur": 8.0, "f": 0.5})
	get_window().content_scale_factor = 2.0
	await seg(1.5)
	_mentir()


func _mentir() -> void:
	await seg(0.6)
	Pantalla.elegir(["el_tom_mentir", "el_tom_verdad"], 6.0)
	for i in 3:  # el formato panorámico deja menos alto: que el texto no tape la cara
		await get_tree().process_frame
	Pantalla._elec.position.y += 185.0
	await seg(1.6)
	Pantalla._marcar_eleccion(1)
	await seg(1.0)
	Pantalla._marcar_eleccion(0)
	await seg(1.0)
	Pantalla.eleccion_hecha.emit(0)
	n.joe.figura.hablar(true)
	await seg(1.6)
	n.joe.figura.hablar(false)


func _decepcion() -> void:
	var k := _sotano_noche()
	k.joe.colocar(Vector3(4.5, -2.7, 16.0), PI)
	k.ray.quieto("")
	k.ray.mirar(Vector3(4.6, 0.7, 8.5))
	k.ray.figura.expresar({"tristeza": 0.9})
	k.foco(Vector3(5.6, 1.7, 8.2), Vector3(4.55, 1.0, 6.2), Color(1.0, 0.72, 0.45), 2.2, 4.0, 30.0, false, 0.0)
	var cab := func() -> Vector3: return k.ray.figura.pos_hueso("head")
	plano({"de": func() -> Vector3: return cab.call() + Vector3(0.3, -0.02, 1.15), "a": func() -> Vector3: return cab.call() + Vector3(0.24, -0.02, 0.95), "mira": func() -> Vector3: return cab.call() + Vector3(0, 0.03, 0), "fov": 34.0, "dur": 4.0, "f": 0.5})
	await seg(1.0)
	get_tree().create_timer(1.2).timeout.connect(func() -> void: k.ray.mirar(Vector3(4.7, 0.1, 6.9)))


func _cocina() -> void:
	var k := _noche()
	k.c.prop("silla", Vector3(8.3, 0, 3.92), 180, 0, "")
	k.joe.colocar(Vector3(8.3, 0, 3.86), PI)
	k.joe.loco.sostener_ya("sentado_cara")
	plano({"de": Vector3(6.6, 1.3, 1.4), "a": Vector3(7.0, 1.15, 2.05), "mira": func() -> Vector3: return k.joe.figura.pos_hueso("head") + Vector3(0.05, -0.12, 0), "fov": 38.0, "dur": 4.5, "f": 0.35})
	await seg(1.0)


func _juego_cocina() -> void:
	var k := _noche()
	Cine.activo = false
	k.joe.colocar(Vector3(7.0, 0, 4.3), 2.2)
	k.joe.guion(false)
	k.joe.camara_juego().make_current()
	k.joe._yaw = 2.2 + PI
	Pantalla.mostrar_hud(true, 0.0)
	Pantalla.objetivo("ob_comida")
	Juego.jugando = true
	Input.action_press("mover_adelante")
	create_tween().tween_property(k.joe, "_yaw", 2.55 + PI + 0.5, 5.0)
	await seg(0.7)


# ---------------------------------------------------------------- capítulo 1 · día y sótano abierto
func _dia() -> Capitulo1:
	var k := n as Capitulo1
	k._preparar_dia()
	k._cuarto_listo()
	k.joe.guion(true)
	Juego.linterna = true
	return k


func _abrazo() -> void:
	var k := _dia()
	k.joe.colocar(Vector3(8.75, 0, 8.2), 2.1)
	k.joe.loco.sostener_ya("arrodillado")
	k.ray.poner_mochila(true)
	k.ray.colocar(k.joe.global_position + k.joe.frente() * 0.42, 2.1 + PI)
	k.ray.quieto("abraza")
	var cu := k.joe.loco.cuerpo
	cu.brazo = {"l": k.ray.global_position + Vector3(0, 0.78, 0) + k.joe.frente() * 0.12, "r": k.ray.global_position + Vector3(0, 0.66, 0) + k.joe.frente() * 0.12}
	cu.brazo_peso = {"l": 0.8, "r": 0.8}
	k.joe.mirar(k.joe.global_position + k.joe.frente() * 1.6 + Vector3(-0.35, 0.35, 0.35))
	k.ray.mirar(k.joe.global_position - k.joe.frente() * 2.2 + Vector3(0, 0.95, -0.9))
	k.ray.figura.expresar({"tristeza": 0.7})
	plano({"de": Vector3(8.2, 1.0, 7.0), "a": Vector3(8.4, 0.98, 7.15), "mira": Vector3(9.02, 1.1, 7.95), "fov": 30.0, "fov_a": 26.0, "dur": 5.0, "f": 0.5})
	await seg(2.5)


func _salida() -> void:
	var k := _dia()
	k.joe.colocar(Vector3(0.95, 0, 5.72), -PI * 0.5)
	k.ray.quieto("")
	k.ray.poner_mochila(true)
	k.ray.colocar(Vector3(1.65, 0, 5.85), -PI * 0.5)
	plano({"de": Vector3(3.4, 1.25, 5.75), "a": Vector3(2.8, 1.1, 5.72), "mira": Vector3(0.6, 1.15, 5.75), "fov": 40.0, "dur": 7.0, "f": 0.2})
	k.foco(Vector3(-3.5, 3.0, 5.7), Vector3(2.5, 0.0, 5.7), Color(0.72, 0.8, 0.92), 60.0, 12.0, 22.0, true, 4.0)
	await seg(0.8)
	k.p_calle.mover(92, 2.6)
	get_tree().create_timer(2.8).timeout.connect(func() -> void:
		k.joe.ir_a(Vector3(-0.9, 0, 5.72), 0.8)
		k.ray.ir_a(Vector3(0.6, 0, 5.75), 0.8))


func _abierto() -> Capitulo1:
	var k := _dia()
	k.ray.poner_mochila(true)
	k.p_sotano.mover(-100, 0.01, "")
	k.reja.queue_free()
	k._soltar_a_tom()
	k.tom.estado = Infectado.Estado.GUION
	k.joe.encender_linterna(true, false)
	k.mente.anillo = 1.0
	k.ray.quieto("idle_miedo")
	k.ray.colocar(Vector3(4.45, 0, 5.95), 0.0)
	k.ray.mirar(k.joe)
	return k


func _linterna() -> void:
	var k := _abierto()
	k.joe.colocar(Vector3(4.55, -0.9, 7.6), 0.0)
	k.ray.visible = false
	plano({"de": Vector3(4.64, 1.05, 6.3), "a": Vector3(4.62, 0.55, 7.0), "mira": Vector3(4.55, -0.6, 8.8), "mira_a": Vector3(4.55, -1.6, 10.4), "fov": 50.0, "dur": 4.5, "f": 0.0})
	k.joe.ir_a(Vector3(4.55, 0, 10.6), 0.75)
	await seg(0.8)


func _ronda() -> void:
	var k := _abierto()
	k.joe.colocar(Vector3(6.9, -2.7, 18.4), -2.4)
	k.joe.loco.sostener_ya("agachado_idle")
	k.joe.mirar(k.tom)
	k.tom.global_position = Vector3(3.2, -2.7, 17.0)
	k.tom.figura.rotation.y = PI * 0.5
	k.tom.figura.anim.play("arrastra")
	create_tween().tween_property(k.tom, "global_position", Vector3(5.4, -2.7, 17.0), 5.0)
	plano({"de": Vector3(4.7, -1.75, 15.75), "a": Vector3(5.0, -1.7, 15.8), "mira": Vector3(5.9, -1.75, 17.6), "fov": 46.0, "dur": 5.0, "f": 0.25})
	await seg(1.0)


func _juego_sotano() -> void:
	var k := _abierto()
	Cine.activo = false
	k.joe.colocar(Vector3(4.7, -2.7, 11.3), 0.55)
	k.joe.guion(false)
	k.joe.camara_juego().make_current()
	k.joe._yaw = 0.55 + PI
	k.joe._pitch = -0.2
	k.joe.agachado = true
	k.joe.habla_consigo = false
	k.joe.interior = true
	k.tom.global_position = Vector3(6.5, -2.7, 14.3)
	k.tom.figura.rotation.y = 0.2
	k.tom.figura.anim.play("arrastra")
	var tm := create_tween()
	tm.tween_property(k.tom, "global_position", Vector3(6.8, -2.7, 15.6), 3.6)
	tm.tween_callback(func() -> void: k.tom._poner("mira", 0.8))
	tm.tween_property(k.tom.figura, "rotation:y", -2.6, 1.6)
	Juego.jugando = true
	Juego.culpa = 20.0
	Pantalla.mostrar_hud(true, 0.0)
	Pantalla.objetivo("ob_coger")
	Pantalla.refrescar_recuerdos()
	create_tween().tween_property(Juego, "culpa", 42.0, 5.0)
	Input.action_press("mover_adelante", 0.55)
	await seg(0.9)


func _embiste() -> void:
	var k := _abierto()
	k.joe.visible = false
	k.joe.colocar(Vector3(4.6, -2.7, 11.6), 0.0)
	k.joe._luz.visible = false
	k.tom.global_position = Vector3(3.7, -2.7, 14.6)
	k.tom.figura.rotation.y = PI
	k.tom.figura.expresar({"boca_abierta": 1.0, "ira": 0.9})
	k.tom.cuerpo.mirar = Vector3(4.6, -1.15, 12.0)
	k.tom.cuerpo.mirar_peso = 1.0
	k.foco(Vector3(4.4, -1.2, 11.6), Vector3(4.8, -1.4, 15.0), Color(1.0, 0.86, 0.66), 3.6, 9.0, 34.0, true, 0.6)
	plano({"de": Vector3(4.65, -1.25, 12.0), "a": Vector3(4.6, -1.3, 11.7), "mira": func() -> Vector3: return k.tom.figura.pos_hueso("head") - Vector3(0, 0.08, 0), "fov": 48.0, "dur": 2.0, "mano": 2.0, "f": 0.1})
	await seg(0.3)
	k.tom.figura.anim.play("embiste", 0.2)
	k.tom.figura.anim.speed_scale = 1.3
	var tw := create_tween()
	tw.tween_interval(0.35)
	tw.tween_property(k.tom, "global_position", Vector3(4.62, -2.7, 12.75), 1.15).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	create_tween().tween_method(func(p: float) -> void:
		k.tom.cuerpo.brazo = {"l": Vector3(4.36, -1.5, 12.15), "r": Vector3(4.88, -1.42, 12.15)}
		k.tom.cuerpo.brazo_peso = {"l": p, "r": p}, 0.0, 1.0, 0.5).set_delay(0.9)


func _huida() -> void:
	var k := _abierto()
	k.joe.puede_correr = true
	k.joe.colocar(Vector3(4.55, -2.7, 10.7), PI)
	k.joe._luz.visible = false
	k.ray.visible = false
	k.foco(Vector3(4.7, -1.1, 13.0), Vector3(4.55, -1.4, 9.0), Color(0.6, 0.72, 0.95), 20.0, 10.0, 32.0, true, 2.0)
	k.tom.global_position = Vector3(4.7, -2.7, 12.4)
	k.tom.figura.rotation.y = PI
	k.tom.figura.anim.play("embiste")
	create_tween().tween_property(k.tom, "global_position", Vector3(4.6, -2.7, 10.8), 2.2)
	plano({"de": Vector3(4.75, 0.85, 6.7), "a": Vector3(4.7, 1.0, 6.35), "mira": func() -> Vector3: return k.joe.figura.pos_hueso("head") - Vector3(0, 0.15, 0), "fov": 48.0, "dur": 2.4, "mano": 2.4})
	k.joe.ir_a(Vector3(4.55, 0, 6.6), 2.3)
	await seg(0.35)


func _portazo_base() -> Capitulo1:
	var k := _dia()
	k.ray.poner_mochila(true)
	k.joe.colocar(Vector3(4.5, 0, 5.66), 0.0)
	k.ray.quieto("idle_miedo")
	k.ray.colocar(Vector3(3.2, 0, 5.4), 0.9)
	k.ray.miedo = 0.8
	return k


func _portazo() -> void:
	var k := _portazo_base()
	k.p_sotano.mover(-100, 0.01, "")
	plano({"de": Vector3(2.4, 1.3, 5.35), "a": Vector3(2.75, 1.35, 5.4), "mira": Vector3(4.6, 1.2, 6.2), "fov": 46.0, "dur": 3.0, "mano": 1.6})
	await seg(0.4)
	k.joe.loco.accion("proteger", 1.6)
	get_tree().create_timer(0.35).timeout.connect(func() -> void:
		await k.p_sotano.mover(0, 0.26, "")
		Cine.temblor(0.9))


func _tablones(cuantos: int) -> void:
	for i in cuantos:
		var y: float = [1.55, 0.95, 1.25][i]
		n.c.prop("tablon", Vector3(4.55, y, 6.27), 0, 0, "", 0.86, Vector3(PI * 0.5, 0, [0.07, -0.05, 0.42][i]))


func _clavar(i: int, p: Dictionary) -> void:
	var k := _portazo_base()
	k.joe.colocar(Vector3(4.62, 0, 5.78), 0.0)
	k.joe.empunar("martillo")
	k.foco(Vector3(3.0, 2.1, 4.9), Vector3(4.7, 1.2, 6.2), Color(1.0, 0.72, 0.42), 3.5, 5.0, 34.0, true, 0.3)
	_tablones(i + 1)
	k.joe.mirar(Vector3(4.7, 1.4, 6.35))
	plano(p)
	await seg(0.4)
	_martillea(k)


func _martillea(k: Capitulo1) -> void:
	for j in 2:
		k.joe.loco.accion("martillar", 1.0, 0.08, 0.12)
		await seg(0.42)
		Cine.temblor(0.3)
		await seg(0.36)


func _clavar1() -> void:
	await _clavar(0, {"de": Vector3(3.2, 1.55, 5.25), "a": Vector3(3.35, 1.5, 5.3), "mira": Vector3(4.65, 1.3, 6.2), "fov": 44.0, "dur": 2.0, "mano": 1.0})


func _clavar2() -> void:
	await _clavar(1, {"de": Vector3(6.2, 1.2, 5.35), "a": Vector3(6.0, 1.25, 5.35), "mira": Vector3(4.4, 1.2, 6.0), "fov": 42.0, "dur": 2.0, "mano": 1.0})


func _golpes() -> void:
	var k := _portazo_base()
	k.joe.visible = false
	k.ray.visible = false
	_tablones(3)
	k.foco(Vector3(3.2, 2.1, 5.0), Vector3(4.6, 1.2, 6.3), Color(1.0, 0.72, 0.42), 3.5, 5.0, 34.0, true, 0.3)
	plano({"de": Vector3(4.4, 1.15, 4.95), "a": Vector3(4.45, 1.2, 5.15), "mira": Vector3(4.55, 1.25, 6.3), "fov": 58.0, "dur": 2.4, "mano": 0.8})
	await seg(0.3)
	for t: float in [0.35, 0.95, 1.4]:
		get_tree().create_timer(t).timeout.connect(func() -> void:
			k.p_sotano.golpe(1.6)
			Cine.temblor(0.7))


func _llave() -> void:
	var k := _portazo_base()
	k.joe.colocar(Vector3(4.62, 0, 5.78), 0.0)
	_tablones(3)
	k.joe.figura.expresar({"tristeza": 0.9, "entorna": 0.4})
	k.joe.mirar(Vector3(4.75, 1.05, 6.3))
	plano({"de": Vector3(5.5, 1.5, 6.0), "a": Vector3(5.32, 1.5, 6.0), "mira": Vector3(4.7, 1.45, 5.95), "fov": 44.0, "dur": 6.0, "f": 0.5})
	await seg(1.0)


## Epílogo: la escalera a oscuras, vista por Ray. Cada parpadeo de la bombilla, Tom está más cerca.
func _epilogo() -> void:
	var k := _abierto()
	k.joe.visible = false
	k.joe._luz.visible = false
	k.ray.visible = false
	k._luces.clear()
	k.ambiental(Color(0.4, 0.45, 0.55), 0.10)
	k.sot_luz.visible = false
	k.tom.figura.rotation.y = PI
	k.tom.cuerpo.mirar = Vector3(4.55, 1.0, 6.3)
	k.tom.cuerpo.mirar_peso = 1.0
	k.tom.cuerpo.pies = false
	k.tom.figura.anim.play("mira")
	var luz := k.omni(Vector3(4.75, 0.35, 8.75), Color(1.0, 0.78, 0.5), 0.0, 7.5, true, 0.5)
	plano({"de": Vector3(4.62, -0.1, 7.9), "a": Vector3(4.6, -0.2, 8.05), "mira": Vector3(4.55, -1.55, 11.2), "fov": 44.0, "dur": 7.5, "mano": 0.7})
	k.tom.global_position = Vector3(4.55, -2.7, 14.6)
	await seg(0.3)
	# [segundo, encendida, z de Tom, altura]
	for p: Array in [[1.2, 1, 14.6, -2.7], [1.45, 0, 11.6, -2.7], [2.7, 1, 11.6, -2.7], [3.3, 0, 11.6, -2.7], [3.45, 1, 11.6, -2.7], [3.6, 0, 9.35, -2.1], [5.2, 1, 9.35, -2.1], [5.75, 0, 9.35, -2.1]]:
		get_tree().create_timer(p[0]).timeout.connect(func() -> void:
			luz.light_energy = 3.0 * float(p[1])
			k.tom.global_position = Vector3(4.55, p[3], p[2]))


# ---------------------------------------------------------------- la calle (capítulo 2, en desarrollo)
func _pareja(pos: Vector3, ray_z := -0.5) -> Capitulo2:
	var k := n as Capitulo2
	k._poblar_plaza()
	k.poner_joe(pos, PI * 0.5)
	k.poner_ray(pos + Vector3(0, 0, ray_z), PI * 0.5)
	k.ray.poner_mochila(true)
	k.joe.habla_consigo = false
	k.mente.set_process(false)
	k.joe.guion(true)
	return k


func _calle() -> void:
	var k := _pareja(Vector3(7.2, 0, 1.0))
	plano({"de": Vector3(4.2, 0.4, 2.9), "a": Vector3(5.2, 1.25, 2.4), "mira": Vector3(14, 2.2, -0.8), "mira_a": Vector3(17, 1.9, -0.6), "fov": 46.0, "dur": 7.0, "mano": 0.4})
	k.joe.de_la_mano = true
	k.ray.dar_mano(k.joe)
	k.joe.ir_a(Vector3(15.6, 0, -0.4), 0.8)
	await seg(1.2)


func _manos() -> void:
	var k := _pareja(Vector3(9.0, 0, 1.0))
	k.joe.de_la_mano = true
	k.ray.dar_mano(k.joe)
	k.joe.ir_a(Vector3(15.6, 0, -0.4), 0.8)
	await seg(1.6)
	var m := func() -> Vector3: return k.ray.punto_mano()
	plano({"de": func() -> Vector3: return m.call() + Vector3(1.5, 0.12, 0.05), "a": func() -> Vector3: return m.call() + Vector3(1.15, 0.1, 0.05), "mira": m, "fov": 40.0, "dur": 4.0, "f": 0.45})


## La imagen del juego: Joe solo en la plaza, la culpa abriéndose en la ceniza y ellos volviendo la cabeza.
func _anillo() -> void:
	var k := n as Capitulo2
	var o := Vector3(42.6, 0, 1.6)
	k.poner_joe(o, -0.4)
	k.joe.habla_consigo = false
	k.mente.set_process(false)
	k.joe.guion(true)
	k.joe.figura.expresar({"tristeza": 0.6})
	var todos := []
	for q: Array in [["inf_a", 3.4, 0.6], ["inf_b", 3.9, 4.0], ["inf_c", 4.6, 5.2], ["inf_a", 5.4, 2.0], ["inf_b", 7.4, 4.75], ["inf_c", 7.6, 0.1], ["inf_a", 8.6, 3.6]]:
		var p := o + Vector3(cos(q[2]), 0, sin(q[2]) * 0.9) * float(q[1])
		var i := Infectado.crear(k, q[0], p, atan2(p.x - o.x, p.z - o.z) + randf_range(-0.6, 0.6), [])
		i.estado = Infectado.Estado.GUION
		i.set_meta("d", p.distance_to(o))
		todos.append(i)
	var radio := [0.6]
	RenderingServer.global_shader_parameter_set("culpa_pos", o)
	RenderingServer.global_shader_parameter_set("culpa_ver", 1.5)
	RenderingServer.global_shader_parameter_set("culpa_radio", 0.6)
	plano({"de": o + Vector3(1.4, 5.0, 4.6), "a": o + Vector3(1.8, 9.5, 7.6), "mira": o + Vector3(0, 0.6, 0), "mira_a": o + Vector3(0, 0.0, 0.2), "fov": 46.0, "dur": 8.0, "mano": 0.3})
	await seg(0.8)
	var tw := create_tween()
	tw.tween_interval(1.2)
	tw.tween_method(func(r: float) -> void:
		RenderingServer.global_shader_parameter_set("culpa_radio", r)
		for i: Infectado in todos:
			if not i.has_meta("ya") and r > float(i.get_meta("d")):
				i.set_meta("ya", true)
				i._poner("mira", 0.8, 0.5)
				var hacia := atan2(o.x - i.global_position.x, o.z - i.global_position.z)
				var de_: float = i.figura.rotation.y
				create_tween().tween_property(i.figura, "rotation:y", de_ + wrapf(hacia - de_, -PI, PI), 1.1).set_trans(Tween.TRANS_SINE)
				i.cuerpo.mirar = o + Vector3.UP * 1.55
				i.cuerpo.mirar_peso = 1.0, radio[0], 11.0, 5.6).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)


func _sonrisa() -> void:
	var k := n as Capitulo2
	k._poblar_plaza()
	k.poner_joe(Vector3(7.2, 0, 1.0), PI * 0.5)
	k.joe.guion(true)
	k.mente.set_process(false)
	var i: Infectado = get_tree().get_nodes_in_group("infectados")[2]
	i.estado = Infectado.Estado.GUION
	i._poner("mira", 0.6, 0.2)
	i.cuerpo.mirar = i.global_position + Vector3(0.2, 1.6, 6.0)
	i.cuerpo.mirar_peso = 0.0
	plano({"de": i.global_position + Vector3(0.45, 1.72, 2.4), "a": i.global_position + Vector3(0.2, 1.74, 1.2), "mira": func() -> Vector3: return i.figura.pos_hueso("head"), "fov": 32.0, "dur": 5.0, "f": 0.4})
	await seg(0.4)
	var tw := create_tween()
	tw.tween_property(i.figura, "rotation:y", 0.05, 3.2).set_trans(Tween.TRANS_SINE)
	get_tree().create_timer(1.2).timeout.connect(func() -> void: i.cuerpo.mirar_peso = 1.0)
	get_tree().create_timer(3.0).timeout.connect(func() -> void: i.figura.expresar({"sonrisa": 1.0}))
