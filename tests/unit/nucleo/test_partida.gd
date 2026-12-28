extends PruebaBase
## Guardado y recuperación. Usa el directorio de usuario de pruebas, ranura "3", y la restaura al acabar.


func antes() -> void:
	Juego.nueva()


func prueba_ida_y_vuelta_del_estado() -> void:
	Juego.culpa = 41.0
	Juego.recuerdos = ["anillo", "carta", "dibujo"]
	Juego.responder("tom", "mentir")
	Juego.linterna = true
	Juego.punto = "casa_sellar"
	var d: Dictionary = JSON.parse_string(JSON.stringify(Juego.a_diccionario()))
	Juego.nueva()
	cierto(Juego.de_diccionario(d))
	casi(Juego.culpa, 50.0)
	igual(Juego.recuerdos, ["anillo", "carta", "dibujo"])
	igual(Juego.decisiones, {"tom": "mentir"})
	igual(Juego.punto, "casa_sellar")
	cierto(Juego.linterna)


func prueba_rechaza_versiones_ajenas_y_basura() -> void:
	cierto(not Juego.de_diccionario({}))
	cierto(not Juego.de_diccionario({"version": 999, "punto": "casa_dia"}))
	cierto(not Juego.de_diccionario({"version": Juego.VERSION}))


func prueba_dejar_recuerdo_lo_pierde_para_siempre() -> void:
	Juego.recuerdos = ["anillo", "petaca"]
	Juego.recuerdo_activo = 1
	igual(Juego.dejar_recuerdo(), "petaca")
	igual(Juego.recuerdos, ["anillo"])
	igual(Juego.dejados, ["petaca"])
	igual(Juego.dejar_recuerdo(), "anillo")
	igual(Juego.dejar_recuerdo(), "")


func prueba_partida_corrupta_no_rompe() -> void:
	var r := Juego.DIR + "3.json"
	var previo := FileAccess.get_file_as_string(r) if FileAccess.file_exists(r) else ""
	var f := FileAccess.open(r, FileAccess.WRITE)
	f.store_string("{esto no es json")
	f.close()
	igual(Juego.leer("3"), {})
	cierto(not Juego.cargar("3"))
	if previo == "":
		DirAccess.remove_absolute(r)
	else:
		f = FileAccess.open(r, FileAccess.WRITE)
		f.store_string(previo)
		f.close()
