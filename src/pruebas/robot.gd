class_name Robot
extends Node
## Jugador automático para la prueba de extremo a extremo: pulsa acciones reales (Input), camina por la malla de
## navegación hasta los puntos de interacción y la guía del nivel, y anota lo que ocurre con la hora de juego.
## args: robot [saltar] [elige=verdad|mentir|callar] [hasta=<punto>] [limite=<s>] [foto=<prefijo>] [cada=<s>]

const ORDEN := ["it_lata", "it_llave", "it_dejar_lata", "it_radio", "it_linterna", "it_petaca", "it_bufanda", "it_dibujo", "it_maleta", "it_tablon", "it_salir",
	"it_valla", "it_persiana", "it_estante", "it_mostrador", "it_chaqueta", "it_barra", "it_trasera", "it_palanca",
	"it_atrancar", "it_sentarse", "it_respira", "it_mochila", "it_foto", "it_llave3", "it_mano3", "it_ataud"]

var principal: Principal
var t := 0.0
var _op := {}
var _nav_hecha: Nivel = null
var _camino := PackedVector3Array()
var _t_camino := 0.0
var _quieto := 0.0
var _ant := Vector3.ZERO
var _pulsa := 0.0
var _elige := 0.0
var _max_culpa := 0.0
var _min_salud := 100.0
var _cuadros := 0
var _obj := ""
var _sub := ""
var _golpe := 0.0
var _n_foto := 0
var _t_foto := 0.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for a in OS.get_cmdline_user_args():
		if "=" in a:
			_op[a.get_slice("=", 0)] = a.substr(a.find("=") + 1)
		else:
			_op[a] = true
	seed(7)
	nota("INICIO")
	Juego.guardado.connect(func(r: String) -> void: nota("GUARDADO %s punto=%s culpa=%d salud=%d recuerdos=%s" % [r, Juego.punto, Juego.culpa, Juego.salud, Juego.recuerdos]))


func nota(s: String) -> void:
	print("[%6.1f] %s" % [t, s])


func fin(motivo: String, codigo := 0) -> void:
	nota("FIN %s · punto=%s bajas=%d muertes=%d decisiones=%s culpa_max=%d salud_min=%d" % [motivo, Juego.punto, Juego.bajas, Juego.muertes, Juego.decisiones, _max_culpa, _min_salud])
	set_process(false)
	get_tree().quit(codigo)


func _process(delta: float) -> void:
	t += delta
	_cuadros += 1
	_max_culpa = maxf(_max_culpa, Juego.culpa)
	_min_salud = minf(_min_salud, Juego.salud)
	if t > float(_op.get("limite", "900")):
		fin("LÍMITE DE TIEMPO", 2)
		return
	if _op.has("hasta") and Juego.punto == _op["hasta"] and Juego.jugando:
		fin("OBJETIVO ALCANZADO")
		return
	if principal.capa.find_children("*", "Creditos", true, false).size() > 0:
		fin("CRÉDITOS")
		return
	if Pantalla._obj.text != _obj:
		_obj = Pantalla._obj.text
		nota("OBJETIVO " + _obj)
	if Pantalla._sub.text != _sub:
		_sub = Pantalla._sub.text
		nota("  · " + _sub.replace("[center]", "").replace("[/center]", "").replace("[i]", "").replace("[/i]", ""))
	for a in ["mover_adelante", "correr", "saltar"]:
		Input.action_release(a)
	_pulsa -= delta
	if _pulsa <= 0.0:
		Input.action_release("interactuar")
	if Pantalla.eligiendo():
		_elige += delta
		if _elige > 1.0:
			_elige = 0.0
			var e := String(_op.get("elige", "verdad"))
			if e != "callar":
				nota("ELIGE " + Pantalla._elec_ops[0 if e == "mentir" else 1].text)
				Pantalla.eleccion_hecha.emit(0 if e == "mentir" else 1)
		return
	if Cine.activo and Cine.saltable and _op.has("saltar"):
		Input.action_press("saltar")
		return
	var n := principal.nivel
	if n == null or n.joe == null or n.joe.modo != Jugador.Modo.LIBRE or not n.joe.vivo():
		return
	if _nav_hecha != n:
		_nav_hecha = n
		if n.region == null:
			n.navegacion(n.limites())
	if n.robot(self, delta):
		return
	_jugar(n, delta)


func _jugar(n: Nivel, delta: float) -> void:
	var meta: Variant = null
	var inter: Interactuable = null
	var mejor := 999
	for i: Interactuable in get_tree().get_nodes_in_group("interactuable"):
		var k := ORDEN.find(i.clave)
		if i.activo and k >= 0 and k < mejor:
			mejor = k
			inter = i
	if inter:
		meta = inter.global_position
	elif n.guia != null:
		meta = n.guia
	if meta == null:
		return
	if inter and n.joe._inter == inter:
		if inter.sostener > 0.0:
			Input.action_press("interactuar")
			_pulsa = 0.1
		elif _pulsa <= -0.4:
			nota("USA " + inter.clave)
			Input.action_press("interactuar")
			_pulsa = 0.12
		return
	ir(n, meta, delta)


## Avanza hacia `meta` por la malla de navegación, con el stick hacia delante.
func ir(n: Nivel, meta: Vector3, delta: float, corre := false) -> void:
	var j := n.joe
	_t_camino -= delta
	if _t_camino <= 0.0 or _camino.is_empty():
		_t_camino = 0.5
		_camino = NavigationServer3D.map_get_path(n.region.get_navigation_map(), j.global_position, meta, true)
		if _camino.size() > 1:
			_camino.remove_at(0)  # el primer punto es donde ya está
	var p := meta
	while _camino.size() > 1 and Vector2(_camino[0].x - j.global_position.x, _camino[0].z - j.global_position.z).length() < 0.3:
		_camino.remove_at(0)
	if not _camino.is_empty():
		p = _camino[0]
	var d := p - j.global_position
	j._yaw = atan2(d.x, d.z) + PI
	Input.action_press("mover_adelante")
	if corre:
		Input.action_press("correr")
	_quieto = _quieto + delta if j.global_position.distance_to(_ant) < 0.004 else 0.0
	_ant = j.global_position
	if _quieto > 6.0:
		nota("ATASCADO en %s hacia %s (sig %s)" % [j.global_position, meta, p])
		for k in j.get_slide_collision_count():
			var c := j.get_slide_collision(k)
			nota("  choca con %s en %s normal %s" % [c.get_collider().get_parent().name, c.get_position(), c.get_normal()])
		fin("ATASCADO", 3)
