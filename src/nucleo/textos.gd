extends Node
## Todo el texto visible vive en assets/data/textos.<idioma>.json. Añadir un idioma = añadir un archivo.

signal idioma_cambiado

var idioma := "es"
var _t := {}


func _ready() -> void:
	cargar(idioma)


func cargar(codigo: String) -> void:
	var ruta := "res://assets/data/textos.%s.json" % codigo
	if not FileAccess.file_exists(ruta):
		push_warning("Idioma no disponible: " + codigo)
		return
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(ruta))
	assert(d is Dictionary, "JSON de textos inválido: " + ruta)
	_t = d
	idioma = codigo
	idioma_cambiado.emit()


## Devuelve el texto de una clave; si falta, la propia clave (visible en pruebas).
func t(clave: String, vars := {}) -> String:
	var s := String(_t.get(clave, clave))
	return s.format(vars) if not vars.is_empty() else s


func hay(clave: String) -> bool:
	return _t.has(clave)
