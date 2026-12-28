extends PruebaBase
## Todo texto que pide el código existe en el idioma y ningún punto de control se queda sin nombre.


func _fuentes() -> String:
	var todo := ""
	var pila := ["res://src/"]
	while not pila.is_empty():
		var d: String = pila.pop_back()
		for s in DirAccess.get_directories_at(d):
			pila.append(d + s + "/")
		for f in DirAccess.get_files_at(d):
			if f.ends_with(".gd"):
				todo += FileAccess.get_file_as_string(d + f)
	return todo


func prueba_claves_usadas_existen() -> void:
	# decir(quién, "clave") · objetivo/consejo/Textos.t("clave") · punto(..., "clave")
	var vistas := {}
	var src := _fuentes()
	for patron: String in ['decir\\("[a-z]*", "([a-z0-9_]+)"[,)]', '(?:objetivo|consejo|Textos\\.t|acusa)\\("([a-z0-9_]+)"[,)]', 'punto\\([^"\\n]*"([a-z0-9_]+)"', 'el_[a-z_]+_dejar|"(ob_[a-z_]+)"']:
		for m in RegEx.create_from_string(patron).search_all(src):
			if m.get_string(1) != "" and not m.get_string(1).ends_with("_"):
				vistas[m.get_string(1)] = true
	for k: String in vistas:
		cierto(Textos.hay(k), k)
	cierto(vistas.size() > 80, "se han comprobado %d claves" % vistas.size())


func prueba_respuestas_completas() -> void:
	for m: String in ["tom", "ven", "mataste", "bien"]:
		for r: String in ["mentir", "verdad"]:
			cierto(Textos.hay("el_%s_%s" % [m, r]) and Textos.hay("di_%s_%s" % [m, r]), m + r)
		for r: String in ["mentir", "verdad", "callar"]:
			cierto(Textos.hay("re_%s_%s" % [m, r]), m + r)


func prueba_puntos_de_control_con_nombre() -> void:
	for p: String in ["casa_intro", "casa_noche", "casa_dia", "casa_sellar", "calle", "calle_tienda", "calle_callejon", "edificio"]:
		cierto(Textos.hay("punto_" + p), p)
