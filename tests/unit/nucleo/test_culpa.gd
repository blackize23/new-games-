extends PruebaBase
## Fórmulas de la culpa (GAME_DESIGN_DOCUMENT.md §Fórmulas).


func antes() -> void:
	Juego.nueva()


func prueba_radio_en_los_extremos() -> void:
	casi(Juego.radio_de_culpa(0.0, 1.6, 15.0), 1.6)
	casi(Juego.radio_de_culpa(100.0, 1.6, 15.0), 15.0)
	casi(Juego.radio_de_culpa(50.0, 1.6, 15.0), 8.3)


func prueba_radio_nunca_decrece() -> void:
	var antes_ := -1.0
	for c in range(0, 101, 5):
		var r: float = Juego.radio_de_culpa(c, 1.6, 15.0)
		cierto(r >= antes_, "culpa %d" % c)
		antes_ = r


func prueba_radio_acota_valores_fuera_de_rango() -> void:
	casi(Juego.radio_de_culpa(-20.0, 1.0, 10.0), 1.0)
	casi(Juego.radio_de_culpa(400.0, 1.0, 10.0), 10.0)


func prueba_culpa_acotada() -> void:
	Juego.culpa = 500.0
	casi(Juego.culpa, 100.0)
	Juego.culpa = -3.0
	casi(Juego.culpa, 0.0)


func prueba_mentir_sube_y_la_verdad_baja() -> void:
	Juego.culpa = 50.0
	Juego.responder("tom", "mentir")
	casi(Juego.culpa, 50.0 + Juego.num("culpa_mentir"))
	Juego.culpa = 50.0
	Juego.responder("tom", "verdad")
	casi(Juego.culpa, 50.0 + Juego.num("culpa_verdad"))
	igual(Juego.decisiones["tom"], "verdad")
	igual(Juego.confianza, 1)


func prueba_cada_mentira_deja_poso() -> void:
	casi(Juego.suelo_de_culpa(0, 8.0, 9.0), 8.0)
	casi(Juego.suelo_de_culpa(2, 8.0, 9.0), 26.0)
	casi(Juego.suelo_de_culpa(99, 8.0, 9.0), 60.0)
	Juego.responder("tom", "mentir")
	casi(Juego.suelo_culpa(), Juego.num("culpa_base") + Juego.num("culpa_poso_mentira"))
