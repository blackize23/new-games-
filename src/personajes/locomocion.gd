class_name Locomocion
extends Node
## Mezcla de marcha: ciclos normalizados a 1 s y en fase (pie izquierdo delante) para que
## caminar→trotar no arrastre los pies; acciones encima con OneShot; posturas sostenidas aparte.

var figura: Figura
var arbol: AnimationTree
var cuerpo: AjusteCorporal

var _raiz: AnimationNodeBlendTree
var _pasos: Array = []  # [[vel, zancada], ...] de pie
var _pasos_ag: Array = []
var _movil := 0.0
var _agacha := 0.0
var _sost := 0.0
var _clip_accion: AnimationNodeAnimation
var _clip_sost: AnimationNodeAnimation
var _sost_meta := 0.0
var _fin_accion := 0.0


func _init(f: Figura, marcha: Array, marcha_agachado: Array) -> void:
	figura = f
	cuerpo = AjusteCorporal.new()
	f.esqueleto.add_child(cuerpo)
	_raiz = AnimationNodeBlendTree.new()
	_raiz.add_node("idle", _clip("idle"))
	_raiz.add_node("idle_ag", _clip("agachado_idle"))
	_raiz.add_node("pie", _espacio(marcha, _pasos))
	_raiz.add_node("ag", _espacio(marcha_agachado, _pasos_ag))
	for n: String in ["ritmo", "ritmo_ag", "ritmo_acc"]:
		_raiz.add_node(n, AnimationNodeTimeScale.new())
	for n: String in ["mov", "mov_ag", "postura", "sost"]:
		_raiz.add_node(n, AnimationNodeBlend2.new())
	_clip_accion = _clip("idle")
	_clip_sost = _clip("idle")
	_raiz.add_node("clip_acc", _clip_accion)
	_raiz.add_node("clip_sost", _clip_sost)
	var os := AnimationNodeOneShot.new()
	os.fadein_time = 0.12
	os.fadeout_time = 0.28
	_raiz.add_node("accion", os)
	for c: Array in [["ritmo", 0, "pie"], ["ritmo_ag", 0, "ag"], ["mov", 0, "idle"], ["mov", 1, "ritmo"], ["mov_ag", 0, "idle_ag"], ["mov_ag", 1, "ritmo_ag"],
			["postura", 0, "mov"], ["postura", 1, "mov_ag"], ["sost", 0, "postura"], ["sost", 1, "clip_sost"], ["ritmo_acc", 0, "clip_acc"], ["accion", 0, "sost"], ["accion", 1, "ritmo_acc"], ["output", 0, "accion"]]:
		_raiz.connect_node(c[0], c[1], c[2])
	arbol = AnimationTree.new()
	arbol.tree_root = _raiz
	f.anim.get_parent().add_child(arbol)
	arbol.anim_player = arbol.get_path_to(f.anim)
	arbol.active = true


func _clip(n: String) -> AnimationNodeAnimation:
	var a := AnimationNodeAnimation.new()
	a.animation = n
	return a


func _espacio(marcha: Array, pasos: Array) -> AnimationNodeBlendSpace1D:
	var e := AnimationNodeBlendSpace1D.new()
	e.sync = true
	e.min_space = 0.0
	e.max_space = 6.0
	for c: String in marcha:
		var a := _clip(c)
		a.use_custom_timeline = true
		a.timeline_length = 1.0
		a.stretch_time_scale = true
		a.loop_mode = Animation.LOOP_LINEAR
		var v := figura.velocidad_de(c)
		e.add_blend_point(a, v, -1, c)
		pasos.append([v, v * figura.duracion_de(c)])
	return e


static func _zancada(pasos: Array, v: float) -> float:
	if v <= pasos[0][0]:
		return pasos[0][1]
	for i in range(1, pasos.size()):
		if v <= pasos[i][0]:
			return lerpf(pasos[i - 1][1], pasos[i][1], (v - pasos[i - 1][0]) / (pasos[i][0] - pasos[i - 1][0]))
	return pasos[-1][1]


## Llamar cada fotograma con la velocidad real sobre el suelo.
func mover(v: float, agachado: bool, delta: float) -> void:
	_movil = lerpf(_movil, clampf(v / 0.35, 0.0, 1.0), 1.0 - exp(-delta * 9.0))
	_agacha = lerpf(_agacha, 1.0 if agachado else 0.0, 1.0 - exp(-delta * 6.5))
	_sost = lerpf(_sost, _sost_meta, 1.0 - exp(-delta * 6.0))
	arbol.set("parameters/mov/blend_amount", _movil)
	arbol.set("parameters/mov_ag/blend_amount", _movil)
	arbol.set("parameters/postura/blend_amount", _agacha)
	arbol.set("parameters/sost/blend_amount", _sost)
	arbol.set("parameters/pie/blend_position", v)
	arbol.set("parameters/ag/blend_position", v)
	arbol.set("parameters/ritmo/scale", clampf(v / maxf(_zancada(_pasos, v), 0.1), 0.35, 2.4))
	arbol.set("parameters/ritmo_ag/scale", clampf(v / maxf(_zancada(_pasos_ag, v), 0.1), 0.35, 2.0))


## Reproduce un gesto una vez y devuelve su duración real.
func accion(clip: String, ritmo := 1.0, entra := 0.12, sale := 0.28) -> float:
	_clip_accion.animation = clip
	var os := _raiz.get_node("accion") as AnimationNodeOneShot
	os.fadein_time = entra
	os.fadeout_time = sale
	arbol.set("parameters/ritmo_acc/scale", ritmo)
	arbol.set("parameters/accion/request", AnimationNodeOneShot.ONE_SHOT_REQUEST_FIRE)
	return figura.duracion_de(clip) / ritmo


func cortar_accion() -> void:
	arbol.set("parameters/accion/request", AnimationNodeOneShot.ONE_SHOT_REQUEST_FADE_OUT)


## Postura en bucle (sentado, arrodillado, llorar...). "" para volver a la locomoción.
func sostener(clip: String) -> void:
	if clip == "":
		_sost_meta = 0.0
		return
	_clip_sost.animation = clip
	_sost_meta = 1.0


func sostener_ya(clip: String) -> void:
	sostener(clip)
	_sost = _sost_meta
