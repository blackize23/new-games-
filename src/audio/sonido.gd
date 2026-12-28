extends Node
## Director de sonido: música por capas, ambientes con fundido, efectos con variaciones y acústica por zona.

const R := "res://assets/audio/"
const ACUSTICA := {
	"interior": {"sala": 0.28, "hum": 0.62, "mez": 0.16}, "sotano": {"sala": 0.5, "hum": 0.4, "mez": 0.3}, "calle": {"sala": 0.82, "hum": 0.75, "mez": 0.12},
	"ruina": {"sala": 0.72, "hum": 0.45, "mez": 0.3}, "mente": {"sala": 0.97, "hum": 0.2, "mez": 0.5}, "tienda": {"sala": 0.45, "hum": 0.55, "mez": 0.2},
}

var _musica: Array[AudioStreamPlayer] = []
var _mi := 0
var _tema := ""
var _capas: AudioStreamPlayer
var _capas_activas := false
var _capa_vol := [0.0, 0.0, 0.0]
var _capa_meta := [0.0, 0.0, 0.0]
var _amb := {}  # nombre -> AudioStreamPlayer
var _amb_meta := {}
var _variantes := {}
var _paso_bajo: AudioEffectLowPassFilter
var _reverb: AudioEffectReverb
var _agacha_musica := 0.0
var _fc_meta := 20000.0


func _enter_tree() -> void:
	for n: String in ["Musica", "Ambiente", "Efectos", "Voces", "Interfaz"]:
		if AudioServer.get_bus_index(n) < 0:
			AudioServer.add_bus()
			var i := AudioServer.bus_count - 1
			AudioServer.set_bus_name(i, n)
			AudioServer.set_bus_send(i, "Master")
	_reverb = AudioEffectReverb.new()
	_reverb.wet = 0.15
	_reverb.predelay_msec = 20
	AudioServer.add_bus_effect(AudioServer.get_bus_index("Efectos"), _reverb)
	_paso_bajo = AudioEffectLowPassFilter.new()
	_paso_bajo.cutoff_hz = 20000
	for b: String in ["Ambiente", "Efectos"]:
		AudioServer.add_bus_effect(AudioServer.get_bus_index(b), _paso_bajo)
	var lim := AudioEffectHardLimiter.new()
	lim.ceiling_db = -0.8
	AudioServer.add_bus_effect(0, lim)


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	for i in 2:
		var p := AudioStreamPlayer.new()
		p.bus = "Musica"
		p.volume_db = -80.0
		add_child(p)
		_musica.append(p)
	_capas = AudioStreamPlayer.new()
	_capas.bus = "Musica"
	add_child(_capas)


static func _cargar(ruta: String, bucle := false) -> AudioStream:
	if not ResourceLoader.exists(ruta):
		return null
	var s: AudioStream = load(ruta)
	if s is AudioStreamOggVorbis:
		(s as AudioStreamOggVorbis).loop = bucle
	return s


## Cambia de tema con fundido cruzado. "" = silencio.
func musica(nombre: String, fundido := 2.5, bucle := true, vol := 0.0) -> void:
	if nombre == _tema and nombre != "":
		return
	_tema = nombre
	var viejo := _musica[_mi]
	_mi = 1 - _mi
	var nuevo := _musica[_mi]
	var tw := create_tween().set_parallel()
	tw.tween_property(viejo, "volume_db", -60.0, fundido).set_ease(Tween.EASE_IN)
	tw.tween_callback(viejo.stop).set_delay(fundido)
	if nombre == "":
		return
	var s := _cargar(R + "music/" + nombre + ".ogg", bucle)
	if s == null:
		return
	nuevo.stop()
	nuevo.stream = s
	nuevo.volume_db = -40.0 if fundido > 0.3 else vol
	nuevo.play()
	tw.tween_property(nuevo, "volume_db", vol, fundido).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)


## Música vertical de la calle: base/tensión/peligro sonando a la vez; `capas()` decide cuánto de cada una.
func iniciar_capas() -> void:
	var sinc := AudioStreamSynchronized.new()
	var n := 0
	for c: String in ["base", "tension", "peligro"]:
		var s := _cargar(R + "music/mus_calle_%s.ogg" % c, true)
		if s:
			sinc.stream_count = n + 1
			sinc.set_sync_stream(n, s)
			sinc.set_sync_stream_volume(n, -60.0)
			n += 1
	if n < 3:
		return
	_capas.stream = sinc
	_capas.volume_db = 0.0
	_capas.play()
	_capas_activas = true
	_capa_vol = [0.0, 0.0, 0.0]


func capas(base: float, tension: float, peligro: float) -> void:
	_capa_meta = [base, tension, peligro]


func parar_capas(fundido := 2.0) -> void:
	if not _capas_activas:
		return
	_capas_activas = false
	var tw := create_tween()
	tw.tween_property(_capas, "volume_db", -60.0, fundido)
	tw.tween_callback(_capas.stop)


## Fija el conjunto de ambientes: {"amb_calle": 0.8}. Los que no estén, se apagan.
func ambiente(mezcla: Dictionary, sustituir := true) -> void:
	if sustituir:
		for k: String in _amb_meta:
			_amb_meta[k] = 0.0
	for k: String in mezcla:
		_amb_meta[k] = float(mezcla[k])
		if not _amb.has(k):
			var s := _cargar(R + "ambience/" + k + ".ogg", true)
			if s == null:
				continue
			var p := AudioStreamPlayer.new()
			p.stream = s
			p.bus = "Voces" if k.begins_with("amb_voces") else "Ambiente"
			p.volume_db = -60.0
			add_child(p)
			_amb[k] = p


## Congela o reanuda todo lo que suena, salvo la interfaz: así las escenas no se desincronizan al pausar.
func pausar(si: bool) -> void:
	for p in get_children():
		if p is AudioStreamPlayer and (p as AudioStreamPlayer).bus != "Interfaz":
			(p as AudioStreamPlayer).stream_paused = si


func nivel_ambiente(nombre: String, k: float) -> void:
	ambiente({nombre: k}, false)


func acustica(zona: String) -> void:
	var a: Dictionary = ACUSTICA[zona]
	_reverb.room_size = a["sala"]
	_reverb.damping = a["hum"]
	_reverb.wet = a["mez"]


## 0 = normal, 1 = bajo el agua: el mundo se apaga cuando Joe se encierra en su cabeza.
func ahogar(k: float) -> void:
	_fc_meta = lerpf(20000.0, 420.0, pow(clampf(k, 0.0, 1.0), 0.45))


func _elegir(nombre: String) -> AudioStream:
	if not _variantes.has(nombre):
		var l: Array[AudioStream] = []
		var s := _cargar(R + "sfx/" + nombre + ".wav")
		if s:
			l.append(s)
		var i := 1
		while ResourceLoader.exists(R + "sfx/%s_%d.wav" % [nombre, i]):
			l.append(load(R + "sfx/%s_%d.wav" % [nombre, i]))
			i += 1
		_variantes[nombre] = l
	var v: Array = _variantes[nombre]
	return null if v.is_empty() else v[randi() % v.size()]


## Efecto. Con `pos` suena en el espacio 3D.
func sfx(nombre: String, pos: Variant = null, vol := 0.0, tono := 0.06, alcance := 18.0) -> void:
	var s := _elegir(nombre)
	if s == null:
		return
	if pos is Vector3:
		var p := AudioStreamPlayer3D.new()
		p.stream = s
		p.bus = "Efectos"
		p.volume_db = vol
		p.max_distance = alcance * 2.2
		p.unit_size = alcance * 0.28
		p.attenuation_filter_cutoff_hz = 6000
		p.pitch_scale = randf_range(1.0 - tono, 1.0 + tono)
		get_tree().root.add_child(p)
		p.global_position = pos
		p.volume_db += _oclusion(pos)
		p.play()
		p.finished.connect(p.queue_free)
	else:
		var p := AudioStreamPlayer.new()
		p.stream = s
		p.bus = "Interfaz" if nombre.begins_with("ui_") else "Efectos"
		p.volume_db = vol
		p.pitch_scale = randf_range(1.0 - tono, 1.0 + tono)
		add_child(p)
		p.play()
		p.finished.connect(p.queue_free)


## Atenuación si hay pared entre la cámara y la fuente.
func _oclusion(pos: Vector3) -> float:
	var cam := get_viewport().get_camera_3d()
	if cam == null or not cam.is_inside_tree():
		return 0.0
	var q := PhysicsRayQueryParameters3D.create(cam.global_position, pos, 1)
	return -7.0 if not cam.get_world_3d().direct_space_state.intersect_ray(q).is_empty() else 0.0


## Voz dentro de la cabeza (o por radio). `lado` -1..1 no usa posición del mundo.
func voz(nombre: String, vol := 0.0) -> float:
	var s := _cargar(R + "voice/" + nombre + ".wav")
	if s == null:
		return 0.0
	var p := AudioStreamPlayer.new()
	p.stream = s
	p.bus = "Voces"
	p.volume_db = vol
	add_child(p)
	p.play()
	p.finished.connect(p.queue_free)
	return s.get_length()


func voz_en(nombre: String, donde: Node3D, vol := 0.0) -> AudioStreamPlayer3D:
	var p := AudioStreamPlayer3D.new()
	var s := _cargar(R + "voice/" + nombre + ".wav")
	if s == null:
		s = _cargar(R + "ambience/" + nombre + ".ogg", true)
	p.stream = s
	p.bus = "Efectos"
	p.volume_db = vol
	p.unit_size = 4.0
	donde.add_child(p)
	p.play()
	return p


func _process(delta: float) -> void:
	for k: String in _amb:
		var p: AudioStreamPlayer = _amb[k]
		var m := float(_amb_meta.get(k, 0.0))
		var act := db_to_linear(p.volume_db)
		act = lerpf(act, m, 1.0 - exp(-delta * 1.6))
		p.volume_db = linear_to_db(maxf(act, 0.0005))
		if m > 0.002 and not p.playing:
			p.play()
		elif m <= 0.002 and act < 0.004 and p.playing:
			p.stop()
	if _capas_activas and _capas.stream is AudioStreamSynchronized:
		for i in 3:
			_capa_vol[i] = lerpf(_capa_vol[i], _capa_meta[i], 1.0 - exp(-delta * 0.9))
			(_capas.stream as AudioStreamSynchronized).set_sync_stream_volume(i, linear_to_db(maxf(_capa_vol[i], 0.0008)))
	_paso_bajo.cutoff_hz = lerpf(_paso_bajo.cutoff_hz, _fc_meta, 1.0 - exp(-delta * 3.0))
