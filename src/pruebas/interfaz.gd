extends Node
## Galería de pantallas: fotografía cada menú y estado de la interfaz sin nivel 3D detrás. args: sal=prefijo solo=a,b


func _ready() -> void:
	var op := {}
	for s in OS.get_cmdline_user_args():
		if "=" in s:
			op[s.get_slice("=", 0)] = s.substr(s.find("=") + 1)
	var f := ColorRect.new()
	f.color = Color(0.09, 0.1, 0.12)
	add_child(f)
	f.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var capa := CanvasLayer.new()
	capa.layer = 15
	add_child(capa)
	Juego.nueva()
	Juego.recuerdos = ["bufanda", "petaca", "dibujo"]
	Juego.guardar("1")
	var solo := String(op.get("solo", "menu,ajustes,controles,partidas,hud,eleccion,documento,capitulo,pausa,ident,creditos")).split(",")
	for n in solo:
		var nodo: Node = null
		Pantalla.mostrar_hud(false, 0.0)
		Pantalla.quitar_titulo()
		var esperar := 1.2
		match n:
			"menu":
				nodo = MenuPrincipal.new()
				capa.add_child(nodo)
				esperar = 9.0
			"ajustes", "controles":
				nodo = MenuAjustes.new()
				capa.add_child(nodo)
				if n == "controles":
					nodo.abrir(2)
			"partidas":
				nodo = MenuPartidas.new()
				capa.add_child(nodo)
			"hud":
				Pantalla.mostrar_hud(true, 0.0)
				Juego.culpa = 62.0
				Pantalla.refrescar_recuerdos()
				Pantalla.objetivo("ob_sellar")
				Pantalla.consejo("tu_culpa", {}, 5.0)
				Pantalla.decir("ray", "so_ray", 5.0)
				Pantalla.aviso("interactuar", Textos.t("it_tablon"), 0.6)
				Pantalla._aviso.modulate.a = 1.0
				esperar = 1.6
			"eleccion":
				Pantalla.decir("ray", "so_ray", 0.4)
				Pantalla.elegir(["el_tom_mentir", "el_tom_verdad"], 9.0)
				esperar = 2.0
			"documento": Pantalla.documento(Foto.textura(1))
			"capitulo":
				Pantalla.cerrar_documento()
				Pantalla.capitulo("cap1_n", "cap1")
				esperar = 2.4
			"pausa":
				nodo = Pausa.new()
				add_child(nodo)
				Juego.jugando = true
				(nodo as Pausa).abrir()
			"ident":
				nodo = Ident.new()
				capa.add_child(nodo)
				esperar = 2.2
			"creditos":
				nodo = Creditos.new()
				capa.add_child(nodo)
				esperar = 9.0
			"final":
				nodo = PaginaFinal.new()
				capa.add_child(nodo)
				esperar = 9.0
		var t := 0.0
		while t < esperar:
			await get_tree().process_frame
			t += get_process_delta_time()
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(op["sal"] + n + ".png")
		if n == "eleccion":
			Pantalla.eleccion_hecha.emit(0)
		if nodo is Pausa:
			(nodo as Pausa).cerrar()
		if nodo:
			nodo.queue_free()
		await get_tree().process_frame
	OS.kill(OS.get_process_id())
