extends Node
## Director de cámara. Planos con movimiento, óptica, desenfoque y respiración de mano; secuencias saltables.
## Uso:  Cine.empezar(); Cine.plano({...}); await Cine.espera(3.0); await Cine.terminar(jugador)

signal terminado

var camara: Camera3D
var activo := false
var saltable := true

var _plano := {}
var _t := 0.0
var _pulsado := 0.0
var _semilla := 0.0
var _temblor := 0.0
var _sigue: Node3D
var _visto := 0.0
var _reloj := 0.0  ## segundos desde empezar(); sincroniza planos con la música


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_PAUSABLE
	camara = Camera3D.new()
	camara.name = "CamaraCine"
	camara.near = 0.04
	camara.far = 260.0
	var at := CameraAttributesPractical.new()
	camara.attributes = at
	add_child(camara)


func empezar(se_puede_saltar := true, bandas := 1.0) -> void:
	activo = true
	saltable = se_puede_saltar
	Pantalla.saltando = false
	_pulsado = 0.0
	_visto = 3.0
	_reloj = 0.0
	Pantalla.mostrar_hud(false, 0.3)
	Pantalla.bandas(bandas)


## p: {de:Vector3, a:Vector3, mira:Vector3|Node3D, mira_a:Vector3, fov, fov_a, dur, curva, foco, f(0..1), mano, giro}
func plano(p: Dictionary) -> void:
	_plano = p
	_t = 0.0
	_semilla = randf() * 100.0
	camara.make_current()
	_aplicar(0.0)
	camara.reset_physics_interpolation()


func temblor(k: float) -> void:
	_temblor = maxf(_temblor, k * (0.25 if Ajustes.v("acceso", "reducir_temblor") else 1.0))


static func _pos(v: Variant) -> Vector3:
	return (v as Node3D).global_position if v is Node3D else (v as Callable).call() if v is Callable else v


func _aplicar(k: float) -> void:
	var de := _pos(_plano["de"])
	var a := _pos(_plano.get("a", _plano["de"]))
	var m0 := _pos(_plano["mira"])
	var m1 := _pos(_plano.get("mira_a", _plano["mira"]))
	var e := k
	match String(_plano.get("curva", "suave")):
		"suave": e = k * k * (3.0 - 2.0 * k)
		"entra": e = k * k
		"sale": e = 1.0 - (1.0 - k) * (1.0 - k)
	var pos := de.lerp(a, e)
	var mira := m0.lerp(m1, e)
	var tm := Time.get_ticks_msec() * 0.001 + _semilla
	var mano := float(_plano.get("mano", 0.35)) * (0.3 if Ajustes.v("acceso", "reducir_temblor") else 1.0)
	pos += Vector3(sin(tm * 0.83) + sin(tm * 1.9) * 0.4, sin(tm * 1.07 + 1.3) + sin(tm * 2.3) * 0.35, sin(tm * 0.71 + 4.0)) * 0.006 * mano
	mira += Vector3(sin(tm * 1.21 + 2.0), sin(tm * 0.93), sin(tm * 1.4)) * 0.011 * mano
	if _temblor > 0.001:
		pos += Vector3(randf() - 0.5, randf() - 0.5, randf() - 0.5) * 0.16 * _temblor
	if pos.distance_squared_to(mira) < 0.0001:
		return
	camara.look_at_from_position(pos, mira, Vector3.UP if absf((mira - pos).normalized().y) < 0.99 else Vector3.FORWARD)
	camara.rotate_object_local(Vector3.BACK, deg_to_rad(float(_plano.get("giro", 0.0))))
	camara.fov = lerpf(float(_plano.get("fov", 40.0)), float(_plano.get("fov_a", _plano.get("fov", 40.0))), e)
	var at := camara.attributes as CameraAttributesPractical
	var f := float(_plano.get("f", 0.0)) if Ajustes.v("video", "desenfoque") else 0.0
	at.dof_blur_far_enabled = f > 0.0
	at.dof_blur_near_enabled = f > 0.0
	if f > 0.0:
		var d := pos.distance_to(_pos(_plano["foco"]) if _plano.has("foco") else mira)
		at.dof_blur_amount = f * 0.14
		at.dof_blur_far_distance = d + 0.35
		at.dof_blur_far_transition = maxf(1.2, d * 1.2)
		at.dof_blur_near_distance = maxf(0.05, d - 0.4)
		at.dof_blur_near_transition = maxf(0.3, d * 0.5)


func _process(delta: float) -> void:
	_temblor = move_toward(_temblor, 0.0, delta * 2.2)
	if not activo:
		return
	_reloj += delta
	if not _plano.is_empty():
		_t += delta
		_aplicar(clampf(_t / maxf(float(_plano.get("dur", 5.0)), 0.01), 0.0, 1.0))
	if saltable and not Pantalla.saltando and not Pantalla.eligiendo():
		_visto = move_toward(_visto, 0.0, delta)
		if Input.is_action_pressed("saltar"):
			_pulsado += delta
			_visto = 2.0
			if _pulsado > 0.85:
				saltar()
		else:
			_pulsado = move_toward(_pulsado, 0.0, delta * 3.0)
		Pantalla.aviso_salto(clampf(_visto, 0.0, 0.55) + _pulsado * 0.6)
	else:
		Pantalla.aviso_salto(0.0)


func _input(ev: InputEvent) -> void:
	if activo and saltable and (ev is InputEventKey or ev is InputEventJoypadButton) and ev.is_pressed():
		_visto = 2.5


func saltar() -> void:
	Pantalla.saltando = true
	Pantalla.callar_subtitulo()
	Pantalla.negro(true, 0.0)


## Espera cinematográfica: vuelve al instante si el jugador salta la secuencia.
func espera(s: float) -> void:
	var t := 0.0
	while t < s and not Pantalla.saltando:
		await get_tree().process_frame
		if not get_tree().paused:
			t += get_process_delta_time()


## Espera hasta el segundo `s` de la secuencia (para clavar cortes a la música).
func hasta(s: float) -> void:
	while activo and _reloj < s and not Pantalla.saltando:
		await get_tree().process_frame


## Devuelve el control. Si hay `jugador`, la cámara vuela hasta la suya sin corte.
func terminar(jugador: Node = null, dur := 1.6) -> void:
	var salto := Pantalla.saltando
	Pantalla.saltando = false
	Pantalla.aviso_salto(0.0)
	Pantalla.bandas(0.0, 1.0)
	if jugador and jugador.has_method("camara_juego"):
		var destino: Camera3D = jugador.camara_juego()
		if not salto and dur > 0.0:
			var t0 := camara.global_transform
			var f0 := camara.fov
			_plano = {}
			var t := 0.0
			while t < dur:
				await get_tree().process_frame
				t += get_process_delta_time()
				var k := clampf(t / dur, 0.0, 1.0)
				k = k * k * (3.0 - 2.0 * k)
				camara.global_transform = t0.interpolate_with(destino.global_transform, k)
				camara.fov = lerpf(f0, destino.fov, k)
		destino.make_current()
	activo = false
	_plano = {}
	if salto:
		Pantalla.negro(false, 0.8)
	Pantalla.mostrar_hud(true)
	terminado.emit()
