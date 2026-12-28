class_name RecuerdoSuelo
extends Node3D
## Un recuerdo que Joe deja atrás. Los ausentes acuden a él: por unos segundos, algo los llena.

const PROPS := {"anillo": "anillo", "bufanda": "bufanda", "petaca": "petaca", "carta": "carta", "dibujo": "dibujo"}

var nombre := ""
var queda := 0.0


static func crear(padre: Node, recuerdo: String, pos: Vector3) -> RecuerdoSuelo:
	var r := RecuerdoSuelo.new()
	r.nombre = recuerdo
	padre.add_child(r)
	r.global_position = pos
	return r


func _ready() -> void:
	add_to_group("recuerdos")
	queda = Juego.num("recuerdo_duracion")
	var o := Atrezo.crear(PROPS.get(nombre, "carta"))
	add_child(o)
	o.scale = Vector3.ONE * (4.0 if nombre == "anillo" else 1.0)
	var l := OmniLight3D.new()
	l.light_color = Color(1.0, 0.66, 0.32)
	l.light_energy = 1.6
	l.omni_range = 3.2
	l.position.y = 0.35
	l.shadow_enabled = false
	add_child(l)
	Sonido.sfx("recuerdo_dejar", global_position)
	await get_tree().create_timer(1.2, false).timeout
	if is_inside_tree():
		Sonido.sfx("recuerdo_atraer", global_position, 0.0, 0.03, 30.0)


func _process(delta: float) -> void:
	queda -= delta
	(get_child(1) as OmniLight3D).light_energy = 1.6 * clampf(queda / 4.0, 0.0, 1.0) * (0.85 + 0.15 * sin(Time.get_ticks_msec() * 0.007))
	if queda <= 0.0:
		remove_from_group("recuerdos")
		set_process(false)
