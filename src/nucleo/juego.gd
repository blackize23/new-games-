extends Node
## Estado de la partida y reglas emocionales: culpa, confianza, recuerdos y decisiones.
## Fuente de los números: assets/data/equilibrio.json (documentado en GAME_DESIGN_DOCUMENT.md).

signal culpa_cambiada(valor: float)
signal salud_cambiada(valor: float)
signal recuerdos_cambiados
signal guardado(ranura: String)

const DIR := "user://partidas/"
const RANURAS := ["auto", "1", "2", "3"]
const VERSION := 1

var e := {}  ## equilibrio
var culpa := 25.0: set = _fijar_culpa
var salud := 100.0: set = _fijar_salud
var confianza := 0
var recuerdos: Array = []
var dejados: Array = []
var recuerdo_activo := 0
var decisiones := {}
var bajas := 0
var reloj := 0.0  ## segundos de juego: mueve respiraciones y cámara sin depender del reloj real
var muertes := 0
var punto := "casa_intro"
var tiempo := 0.0
var chaqueta_dada := false
var hierro := false
var linterna := false
var jugando := false  ## true cuando el tiempo de partida corre


func _ready() -> void:
	e = JSON.parse_string(FileAccess.get_file_as_string("res://assets/data/equilibrio.json"))
	DirAccess.make_dir_recursive_absolute(DIR)


func _process(delta: float) -> void:
	reloj += delta
	if jugando:
		tiempo += delta


func num(clave: String) -> float:
	assert(e.has(clave), "Falta en equilibrio.json: " + clave)
	return float(e[clave])


## Multiplicador de dificultad para lo que castiga al jugador.
func dureza() -> float:
	return [0.65, 1.0, 1.35][clampi(int(Ajustes.v("juego", "dificultad")), 0, 2)]


func _fijar_culpa(v: float) -> void:
	culpa = clampf(v, 0.0, 100.0)
	culpa_cambiada.emit(culpa)


func _fijar_salud(v: float) -> void:
	salud = clampf(v, 0.0, 100.0)
	salud_cambiada.emit(salud)


## Radio (m) al que los ausentes oyen lo que Joe calla.
static func radio_de_culpa(valor: float, minimo: float, maximo: float) -> float:
	var k := clampf(valor / 100.0, 0.0, 1.0)
	return lerpf(minimo, maximo, k * k * (3.0 - 2.0 * k))


func radio_culpa() -> float:
	return radio_de_culpa(culpa, num("radio_min"), num("radio_max"))


## Lo que Ray no puede calmar: cada mentira que Joe le ha dicho deja un poso que la mano no borra.
func suelo_culpa() -> float:
	return suelo_de_culpa(decisiones.values().count("mentir"), num("culpa_base"), num("culpa_poso_mentira"))


static func suelo_de_culpa(mentiras: int, base: float, por_mentira: float) -> float:
	return minf(base + por_mentira * mentiras, 60.0)


## Aplica una respuesta a Ray: "mentir", "verdad" o "callar".
func responder(momento: String, respuesta: String) -> void:
	decisiones[momento] = respuesta
	culpa += num("culpa_" + respuesta)
	confianza += int(num("confianza_" + respuesta))


func dejar_recuerdo() -> String:
	if recuerdos.is_empty():
		return ""
	recuerdo_activo = wrapi(recuerdo_activo, 0, recuerdos.size())
	var r: String = recuerdos[recuerdo_activo]
	recuerdos.remove_at(recuerdo_activo)
	dejados.append(r)
	recuerdo_activo = 0
	recuerdos_cambiados.emit()
	return r


func nueva() -> void:
	culpa = 25.0
	salud = 100.0
	confianza = 0
	recuerdos = []
	dejados = []
	recuerdo_activo = 0
	decisiones = {}
	bajas = 0
	muertes = 0
	punto = "casa_intro"
	tiempo = 0.0
	chaqueta_dada = false
	hierro = false
	linterna = false


func a_diccionario() -> Dictionary:
	return {"version": VERSION, "culpa": culpa, "salud": salud, "confianza": confianza, "recuerdos": recuerdos, "dejados": dejados,
		"decisiones": decisiones, "bajas": bajas, "muertes": muertes, "punto": punto, "tiempo": tiempo, "chaqueta_dada": chaqueta_dada,
		"hierro": hierro, "linterna": linterna, "fecha": Time.get_datetime_string_from_system(false, true)}


## Devuelve false si los datos no son una partida válida.
func de_diccionario(d: Dictionary) -> bool:
	if int(d.get("version", 0)) != VERSION or not d.has("punto"):
		return false
	nueva()
	for k: String in ["culpa", "salud", "punto", "tiempo", "chaqueta_dada", "hierro", "linterna", "recuerdos", "dejados", "decisiones"]:
		if d.has(k):
			set(k, d[k])
	confianza = int(d.get("confianza", 0))
	bajas = int(d.get("bajas", 0))
	muertes = int(d.get("muertes", 0))
	recuerdos_cambiados.emit()
	return true


func guardar(ranura := "auto") -> bool:
	var f := FileAccess.open(DIR + ranura + ".tmp", FileAccess.WRITE)
	if f == null:
		push_error("No se pudo guardar: %s" % FileAccess.get_open_error())
		return false
	f.store_string(JSON.stringify(a_diccionario(), " "))
	f.close()
	# Escritura en dos pasos: un corte a mitad no destruye la partida anterior.
	if DirAccess.rename_absolute(DIR + ranura + ".tmp", DIR + ranura + ".json") != OK:
		return false
	guardado.emit(ranura)
	return true


func leer(ranura: String) -> Dictionary:
	var r := DIR + ranura + ".json"
	if not FileAccess.file_exists(r):
		return {}
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(r))
	return d if d is Dictionary and int(d.get("version", 0)) == VERSION else {}


func cargar(ranura: String) -> bool:
	var d := leer(ranura)
	return not d.is_empty() and de_diccionario(d)


## Ranura con la partida más reciente, o "".
func ultima() -> String:
	var mejor := ""
	var fecha := ""
	for r: String in RANURAS:
		var d := leer(r)
		if not d.is_empty() and String(d.get("fecha", "")) > fecha:
			fecha = d["fecha"]
			mejor = r
	return mejor


func punto_control(nombre: String) -> void:
	punto = nombre
	guardar("auto")
