extends PruebaBase
## Los ausentes sienten la culpa, no ven ni oyen.


func prueba_fuera_del_radio_no_sienten() -> void:
	casi(Infectado.percepcion(5.0, 5.0), 0.0)
	casi(Infectado.percepcion(9.0, 5.0), 0.0)
	casi(Infectado.percepcion(1.0, 0.0), 0.0)


func prueba_mas_cerca_sienten_mas() -> void:
	cierto(Infectado.percepcion(1.0, 10.0) > Infectado.percepcion(6.0, 10.0))
	casi(Infectado.percepcion(0.0, 10.0), 1.0)


func prueba_en_el_borde_hay_un_minimo_audible() -> void:
	cierto(Infectado.percepcion(9.99, 10.0) >= 0.25)
