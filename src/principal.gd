class_name Principal
extends Node
## Dirige la obra: rótulo del estudio → portada → capítulos → final → créditos. Es el único que cambia de nivel.

const CAPITULOS := {"casa": "res://src/historia/capitulo_1.gd", "calle": "res://src/historia/capitulo_2.gd", "edificio": "res://src/historia/capitulo_3.gd"}

## La demo acaba al salir de casa: avance de la calle, página final y créditos. false = continúa al capítulo 2.
const DEMO := true

var nivel: Nivel
var menu: MenuPrincipal
var pausa: Pausa
var capa: CanvasLayer
var _rapido := false
var _abriendo := false


func _ready() -> void:
	capa = CanvasLayer.new()
	capa.layer = 15
	add_child(capa)
	pausa = Pausa.new()
	add_child(pausa)
	pausa.punto_control.connect(_volver_al_punto)
	pausa.al_menu.connect(_volver_al_menu)
	get_window().focus_exited.connect(func() -> void:
		if pausa.se_puede and not "--captura" in OS.get_cmdline_user_args():
			pausa.abrir())
	var args := OS.get_cmdline_user_args()
	if "robot" in args:
		_rapido = true
		var r := Robot.new()
		r.principal = self
		add_child(r)
	if "punto=avance" in args:
		_avance()
		return
	for a in args:
		if a.begins_with("punto="):  # entrada directa para pruebas
			Juego.nueva()
			_estado_de_prueba(a.trim_prefix("punto="))
			abrir(Juego.punto)
			return
	_rapido = "sin_logo" in args
	_portada(not _rapido)


## Prepara una partida verosímil para empezar en mitad de la historia (solo pruebas).
func _estado_de_prueba(p: String) -> void:
	Juego.punto = p
	if not p.begins_with("casa") or p in ["casa_sellar", "casa_sotano"]:
		Juego.recuerdos = ["bufanda", "petaca", "dibujo"]
		Juego.linterna = true
	if p.begins_with("edificio") or p == "calle_callejon":
		Juego.hierro = true
		Juego.chaqueta_dada = true
	if "robot" in OS.get_cmdline_user_args():
		Juego.guardar("auto")


func _crear(punto: String) -> Nivel:
	var cap := punto.get_slice("_", 0)
	var n: Nivel = (load(CAPITULOS[cap]) as GDScript).new()
	n.name = "Nivel"
	add_child(n)
	n.construir()
	n.completado.connect(_al_completar, CONNECT_ONE_SHOT)
	return n


func _quitar_nivel() -> void:
	Pantalla.cancelar_consejo()
	if nivel:
		nivel.queue_free()
		nivel = null
		await get_tree().process_frame
	Cine.activo = false
	Pantalla.saltando = false
	Pantalla.callar_subtitulo()
	Pantalla.quitar_titulo()
	Pantalla.objetivo("")
	Pantalla.param("mente", 0.0)
	Pantalla.color_fundido(Color.BLACK)
	Engine.time_scale = 1.0


# ---------------------------------------------------------------- portada
func _portada(con_ident := false) -> void:
	pausa.se_puede = false
	Juego.jugando = false
	Pantalla.mostrar_hud(false, 0.0)
	Pantalla.bandas(0.0, 0.0)
	Pantalla.negro(true, 0.0)
	await _quitar_nivel()
	await get_tree().process_frame
	nivel = _crear("casa_intro")
	_escena_portada()
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN if con_ident else Input.MOUSE_MODE_VISIBLE
	if con_ident:
		var id := Ident.new()
		capa.add_child(id)
		await id.terminado
		id.queue_free()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	Sonido.musica("mus_menu", 1.0)
	Sonido.ambiente({"amb_casa": 0.5})
	Pantalla.negro(false, 3.5)
	menu = MenuPrincipal.new()
	capa.add_child(menu)
	menu.nueva.connect(_nueva)
	menu.cargar.connect(_cargar)
	menu.ver_intro.connect(_nueva.bind(true))


## Bodegón de la portada: quinqué, retrato y tren sobre la mesa baja, con la ventana detrás.
func _escena_portada() -> void:
	(nivel as Casa).bodegon()
	Cine.empezar(false, 0.0)
	Cine.plano({"de": Vector3(3.95, 0.86, 3.5), "a": Vector3(3.55, 0.80, 3.62), "mira": Vector3(2.45, 0.78, 1.9), "mira_a": Vector3(2.35, 0.74, 1.9), "fov": 42.0, "dur": 46.0, "mano": 0.5, "f": 0.35, "foco": Vector3(3.1, 0.5, 2.5)})


func _nueva(solo_intro := false) -> void:
	if _abriendo:
		return
	_abriendo = true
	if not solo_intro:
		Juego.nueva()
	Sonido.sfx("ui_nueva")
	Sonido.musica("", 2.4)
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	create_tween().tween_property(menu, "modulate:a", 0.0, 1.2)
	# la cámara se acerca a la ventana: el mismo plano con el que abre la historia
	Cine.plano({"de": Cine.camara.global_position, "a": Vector3(3.9, 1.15, 2.9), "mira": Cine.camara.global_position - Cine.camara.global_transform.basis.z * 2.0, "mira_a": Vector3(2.9, 1.7, 0.1), "fov": 42.0, "fov_a": 36.0, "dur": 3.2})
	await get_tree().create_timer(2.0).timeout
	await Pantalla.negro(true, 1.4)
	menu.queue_free()
	menu = null
	_abriendo = false
	pausa.se_puede = true
	(nivel as Casa).recoger_bodegon()
	if solo_intro:
		(nivel as Capitulo1).solo_intro = true
	nivel.guion("casa_intro")


func _cargar(ranura: String) -> void:
	if _abriendo or not Juego.cargar(ranura):
		return
	_abriendo = true
	Sonido.musica("", 1.5)
	await Pantalla.negro(true, 1.0)
	menu.queue_free()
	menu = null
	_abriendo = false
	abrir(Juego.punto)


# ---------------------------------------------------------------- capítulos
## Carga el capítulo que contiene `punto` y arranca su guion.
func abrir(punto: String) -> void:
	pausa.se_puede = false
	Juego.jugando = false
	Pantalla.negro(true, 0.0)
	Pantalla.mostrar_hud(false, 0.0)
	await _quitar_nivel()
	var frase := Estilo.rotulo(Textos.t("carga_%d" % (1 + randi() % 5)), 30, "cursiva", Estilo.TENUE)
	capa.add_child(frase)
	frase.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	frase.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	frase.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	await get_tree().process_frame
	await get_tree().process_frame
	nivel = _crear(punto)
	await get_tree().create_timer(0.05 if _rapido else 1.4).timeout
	var tw := create_tween()
	tw.tween_property(frase, "modulate:a", 0.0, 0.6)
	tw.tween_callback(frase.queue_free)
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	pausa.se_puede = true
	nivel.guion(punto)


func _al_completar(siguiente: String) -> void:
	Sonido.ambiente({})
	Sonido.parar_capas(1.0)
	match siguiente:
		"recargar": abrir(Juego.punto)
		"menu": _portada()
		"calle" when DEMO: _avance()
		"fin": _final()
		_:
			Juego.salud = 100.0
			Juego.punto_control(siguiente)
			abrir(siguiente)


## Tráiler en tiempo real del capítulo siguiente y balance de la partida.
func _avance() -> void:
	pausa.se_puede = false
	Pantalla.negro(true, 0.0)
	await _quitar_nivel()
	await get_tree().process_frame
	nivel = _crear("calle")
	await (nivel as Capitulo2).avance()
	await _quitar_nivel()
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN
	var pf := PaginaFinal.new()
	capa.add_child(pf)
	await pf.cerrada
	pf.queue_free()
	_final()


func _final() -> void:
	pausa.se_puede = false
	Pantalla.negro(true, 0.0)
	await _quitar_nivel()
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN
	var cr := Creditos.new()
	cr.con_musica = true
	capa.add_child(cr)
	await cr.cerrado
	cr.queue_free()
	_portada()


func _volver_al_punto() -> void:
	Sonido.musica("", 0.6)
	Sonido.ambiente({})
	Sonido.parar_capas(0.6)
	await Pantalla.negro(true, 0.6)
	if not Juego.cargar("auto"):
		Juego.nueva()
	abrir(Juego.punto)


func _volver_al_menu() -> void:
	Sonido.musica("", 0.8)
	Sonido.ambiente({})
	Sonido.parar_capas(0.8)
	await Pantalla.negro(true, 0.8)
	_portada()
