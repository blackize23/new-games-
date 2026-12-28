extends Node
## Recorre portada, ajustes, créditos, partida nueva, pausa, guardado, carga y salida con pulsaciones reales de
## teclado, como lo haría una persona. Uso: tools/menus.sh. Código de salida 1 si algo no responde.

const P := preload("res://src/principal.tscn")
var pr: Principal
var mal := 0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	pr = P.instantiate()
	add_child(pr)
	_todo.call_deferred()


func tecla(k: Key, dur := 0.0) -> void:
	for abajo: bool in [true, false]:
		var e := InputEventKey.new()
		e.keycode = k
		e.physical_keycode = k
		e.pressed = abajo
		Input.parse_input_event(e)
		await seg(maxf(dur, 0.08) if abajo else 0.12)


func seg(s: float) -> void:
	var t := 0.0
	while t < s:
		await get_tree().process_frame
		t += get_process_delta_time()


func hasta(cond: Callable, limite := 20.0) -> bool:
	var t := 0.0
	while t < limite:
		if cond.call():
			return true
		await get_tree().process_frame
		t += get_process_delta_time()
	return false


func comprueba(nombre: String, ok: bool) -> void:
	print(("  ✓ " if ok else "  ✗ ") + nombre)
	if not ok:  # lo siguiente depende de esto: se corta aquí
		mal += 1
		print("MENÚS: falla")
		get_tree().quit(1)
		await get_tree().create_timer(1e6).timeout


func _foco_texto() -> String:
	var f := get_viewport().gui_get_focus_owner()
	return (f as Button).text if f is Button else ""


## Baja con la flecha hasta la opción y la acepta con Intro.
func elegir(clave: String) -> bool:
	for i in 14:
		if _foco_texto() == Textos.t(clave):
			await tecla(KEY_ENTER)
			return true
		await tecla(KEY_DOWN)
	print("    foco en «%s», se buscaba «%s»" % [_foco_texto(), Textos.t(clave)])
	return false


func _todo() -> void:
	await comprueba("aparece la portada", await hasta(func() -> bool: return pr.menu != null and _foco_texto() != ""))
	await seg(2.0)
	await comprueba("ajustes se abre", await elegir("menu_ajustes") and await hasta(func() -> bool: return pr.menu._sub is MenuAjustes, 2.0))
	var q: int = Ajustes.v("video", "calidad")
	await tecla(KEY_DOWN)
	await tecla(KEY_UP)
	await tecla(KEY_LEFT)
	await comprueba("la flecha cambia la calidad (%d → %d)" % [q, Ajustes.v("video", "calidad")], int(Ajustes.v("video", "calidad")) != q)
	await tecla(KEY_ESCAPE)
	await comprueba("Escape vuelve a la portada", await hasta(func() -> bool: return pr.menu._sub == null, 2.0))
	await comprueba("créditos se abre", await elegir("menu_creditos") and await hasta(func() -> bool: return pr.menu._sub is Creditos, 2.0))
	await tecla(KEY_ESCAPE, 0.1)
	await comprueba("créditos se cierra", await hasta(func() -> bool: return pr.menu._sub == null, 4.0))
	await seg(0.3)
	await comprueba("nueva partida", await elegir("menu_nueva"))
	await comprueba("empieza la cinemática", await hasta(func() -> bool: return pr.menu == null and Cine.activo, 8.0))
	await seg(4.0)
	await tecla(KEY_SPACE, 2.5)
	await comprueba("mantener Espacio la salta y se puede jugar", await hasta(func() -> bool: return pr.nivel != null and Juego.jugando and pr.nivel.joe.modo == Jugador.Modo.LIBRE, 40.0))
	await comprueba("punto de control de la noche (%s)" % Juego.punto, Juego.punto == "casa_noche")
	var antes := pr.nivel.joe.global_position
	for k: Key in [KEY_W, KEY_S, KEY_A, KEY_D]:
		await tecla(k, 0.9)
		await comprueba("%s mueve a Joe" % OS.get_keycode_string(k), pr.nivel.joe.global_position.distance_to(antes) > 0.12)
		antes = pr.nivel.joe.global_position
	await tecla(KEY_ESCAPE)
	await comprueba("Escape pausa", get_tree().paused and pr.pausa.visible)
	await tecla(KEY_ESCAPE)
	await comprueba("Escape reanuda", not get_tree().paused)
	await tecla(KEY_ESCAPE)
	await comprueba("guardar abre las ranuras", await elegir("pausa_guardar") and await hasta(func() -> bool: return pr.pausa._sub is MenuPartidas, 2.0))
	await seg(0.3)
	await tecla(KEY_ENTER)
	await seg(0.4)
	var hay := FileAccess.file_exists(Juego.DIR + "1.json")
	await comprueba("se escribe la partida 1", hay)
	await comprueba("salir al menú", await elegir("pausa_menu") and await hasta(func() -> bool: return pr.menu != null, 15.0))
	await seg(2.0)
	await comprueba("la portada ofrece continuar", _foco_texto() == Textos.t("menu_continuar"))
	await comprueba("continuar", await elegir("menu_continuar") and await hasta(func() -> bool: return pr.menu == null and pr.nivel != null and Juego.jugando and Juego.punto == "casa_noche", 25.0))
	await hasta(func() -> bool: return pr.nivel.joe != null and pr.nivel.joe.modo == Jugador.Modo.LIBRE, 20.0)
	await tecla(KEY_ESCAPE)
	await comprueba("volver al último punto", await elegir("pausa_punto") and await hasta(func() -> bool: return not get_tree().paused and pr.nivel != null and Juego.jugando, 25.0))
	await seg(1.0)
	await tecla(KEY_ESCAPE)
	await elegir("pausa_menu")
	await hasta(func() -> bool: return pr.menu != null, 15.0)
	await seg(2.0)
	await comprueba("cargar abre la lista", await elegir("menu_cargar") and await hasta(func() -> bool: return pr.menu._sub is MenuPartidas, 2.0))
	await seg(0.3)
	await tecla(KEY_DOWN)
	await tecla(KEY_ENTER)
	await comprueba("cargar la partida 1", await hasta(func() -> bool: return pr.menu == null and pr.nivel != null and Juego.jugando, 25.0))
	await tecla(KEY_ESCAPE)
	await elegir("pausa_menu")
	await hasta(func() -> bool: return pr.menu != null, 15.0)
	await seg(2.0)
	print("MENÚS: %s" % ("todo responde" if mal == 0 else "%d fallos" % mal))
	print("  … salir")
	await elegir("menu_salir")
	await seg(3.0)
	print("  ✗ Salir no cierra el programa")
	get_tree().quit(1)
