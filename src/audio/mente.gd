class_name Mente
extends Node
## Traduce la culpa en sensaciones: voces, latido, mundo ahogado, anillo de ceniza y capas musicales.
## Es el puente entre Juego (números) y Sonido/shaders (lo que el jugador siente). No cambia ninguna regla.

const VOCES := {"v_debil": "voz_01", "v_tom": "voz_02", "v_silencio": "voz_03", "v_escondes": "voz_04", "v_llave": "voz_05", "v_mano": "voz_06",
	"v_borracho": "voz_07", "v_mataras": "voz_08", "v_noestuviste": "voz_09", "v_nomires": "voz_11", "v_mentiroso": "voz_12"}

var nivel: Nivel
var anillo := 1.0        ## cuánto se ve el alcance de la culpa en el suelo (0 en interiores seguros)
var susurros := true
var capas := false       ## la música de la calle responde al peligro
var fuerza := 1.0
var tranquilo := 0.0     ## >0: silencia las voces (abrazos, escenas)

var _k := 0.0
var _hasta := 14.0
var _ultima := ""
var _ver := 0.0
var _peligro := 0.0
var _tension := 0.0


func _process(delta: float) -> void:
	var joe := nivel.joe
	if joe == null:
		return
	var c := Juego.culpa / 100.0 * fuerza * (1.0 - tranquilo)
	if joe.de_la_mano:
		c *= 0.55
	_k = lerpf(_k, c, 1.0 - exp(-delta * 2.2))
	var libre := joe.modo == Jugador.Modo.LIBRE and joe.vivo()
	_ver = move_toward(_ver, anillo * (1.0 if libre else 0.0), delta * 0.8)
	RenderingServer.global_shader_parameter_set("culpa_ver", _ver * (1.6 if Ajustes.v("acceso", "resaltar_culpa") else 1.0))
	RenderingServer.global_shader_parameter_set("culpa_radio", Juego.radio_culpa() * (0.8 if joe.agachado else 1.0))
	Pantalla.onda.mano = move_toward(Pantalla.onda.mano, 1.0 if joe.de_la_mano else 0.0, delta * 2.0)
	Sonido.nivel_ambiente("amb_voces_1", smoothstep(0.30, 0.75, _k) * 0.55)
	Sonido.nivel_ambiente("amb_voces_2", smoothstep(0.62, 1.0, _k) * 0.7)
	Sonido.nivel_ambiente("amb_latido", smoothstep(0.55, 0.95, _k) * 0.8)
	var v := Vector2(joe.velocity.x, joe.velocity.z).length()
	var agita := maxf(smoothstep(2.0, 3.6, v), 1.0 - Juego.salud / 100.0)
	Sonido.nivel_ambiente("amb_resp_joe_agitada", agita * 0.5 if libre else 0.0)
	Sonido.nivel_ambiente("amb_resp_joe", (1.0 - agita) * smoothstep(0.35, 0.7, _k) * 0.4 if libre else 0.0)
	Sonido.ahogar(smoothstep(0.68, 1.0, _k) * 0.75)
	if susurros and libre and _k > 0.48:
		_hasta -= delta * (0.6 + _k)
		if _hasta <= 0.0:
			_hasta = randf_range(13.0, 24.0)
			var l := VOCES.keys()
			l.erase(_ultima)
			_ultima = l[randi() % l.size()]
			Sonido.voz(VOCES[_ultima], -5.0)
	if capas:
		_musica(delta, joe)


func _musica(delta: float, joe: Jugador) -> void:
	var t := 0.0
	var p := 0.0
	for i: Infectado in get_tree().get_nodes_in_group("infectados"):
		if not i.vivo() or i.sordo:
			continue
		var d := i.global_position.distance_to(joe.global_position)
		if i.estado in [Infectado.Estado.SEGUIR, Infectado.Estado.EMBESTIR, Infectado.Estado.ATURDIDO]:
			p = 1.0
		elif i.estado == Infectado.Estado.OBSERVAR:
			t = 1.0
		t = maxf(t, 1.0 - smoothstep(6.0, 13.0, d))
	_tension = move_toward(_tension, t, delta * (0.5 if t > _tension else 0.12))
	_peligro = move_toward(_peligro, p, delta * (1.2 if p > _peligro else 0.15))
	Sonido.capas(1.0, _tension, _peligro)


## Una acusación concreta, con su subtítulo.
static func acusa(clave: String, vol := 0.0) -> void:
	Sonido.voz(VOCES[clave], vol)
	await Pantalla.decir("voz", clave)


func _exit_tree() -> void:
	RenderingServer.global_shader_parameter_set("culpa_ver", 0.0)
	Sonido.ahogar(0.0)
