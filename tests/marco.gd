class_name PruebaBase
extends RefCounted
## Marco mínimo de pruebas: cada método `prueba_*` de una clase derivada se ejecuta con estado limpio.
## Se usa en lugar de un addon para no añadir dependencias al proyecto.

var fallos: Array[String] = []
var _actual := ""


func antes() -> void:
	pass


func igual(obtenido: Variant, esperado: Variant, nota := "") -> void:
	if obtenido != esperado:
		fallos.append("%s: esperaba %s, obtuvo %s %s" % [_actual, esperado, obtenido, nota])


func casi(obtenido: float, esperado: float, margen := 0.001, nota := "") -> void:
	if absf(obtenido - esperado) > margen:
		fallos.append("%s: esperaba ≈%s, obtuvo %s %s" % [_actual, esperado, obtenido, nota])


func cierto(cond: bool, nota := "") -> void:
	if not cond:
		fallos.append("%s: condición falsa %s" % [_actual, nota])


## Devuelve [superadas, falladas].
func ejecutar() -> Array:
	var bien := 0
	var mal := 0
	for m in get_method_list():
		if String(m["name"]).begins_with("prueba_"):
			_actual = m["name"]
			var n := fallos.size()
			antes()
			call(_actual)
			if fallos.size() == n:
				bien += 1
			else:
				mal += 1
	return [bien, mal]
