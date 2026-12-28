class_name Interactuable
extends Node3D
## Punto de interacción. El jugador muestra el aviso del más cercano y centrado.

signal usado

var clave := ""        ## texto del aviso
var radio := 1.5
var sostener := 0.0    ## segundos manteniendo pulsado (0 = pulsación)
var una_vez := true
var activo := true
var necesita_mirar := true
var accion := "interactuar"
var progreso := 0.0


static func crear(padre: Node, pos: Vector3, texto: String, alcance := 1.5, segundos := 0.0, unico := true) -> Interactuable:
	var i := Interactuable.new()
	i.clave = texto
	i.radio = alcance
	i.sostener = segundos
	i.una_vez = unico
	padre.add_child(i)
	i.global_position = pos
	return i


func _ready() -> void:
	add_to_group("interactuable")


func usar() -> void:
	if not activo:
		return
	if una_vez:
		activo = false
	progreso = 0.0
	usado.emit()
