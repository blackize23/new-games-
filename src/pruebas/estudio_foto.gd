extends Node3D
## Estudio fotográfico: retrata al reparto para el retrato familiar del juego. Herramienta de producción; no se exporta.
## args: sal=/ruta/base.png variante=1..4


func _ready() -> void:
	var op := {}
	for s in OS.get_cmdline_user_args():
		if "=" in s:
			op[s.get_slice("=", 0)] = s.substr(s.find("=") + 1)
	var v := int(op.get("variante", "1"))
	Pantalla.visible = false
	Ajustes.calidad_forzada = 1
	Ajustes.aplicar_video()
	var we := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.55, 0.55, 0.52)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.9, 0.9, 1.0)
	e.ambient_light_energy = 0.55
	e.tonemap_mode = Environment.TONE_MAPPER_AGX
	e.ssao_enabled = true
	we.environment = e
	add_child(we)
	var c := Constructor.new(self, 4)
	c.muro("fachada", "fachada", Vector2(-4, -1.5), Vector2(4, -1.5), 0, 4, 0.2)
	c.suelo("acera", -4, -2, 4, 3, 0)
	c.entregar()
	var sol := DirectionalLight3D.new()
	sol.light_energy = 2.4
	sol.light_color = Color(1.0, 0.95, 0.85)
	sol.shadow_enabled = true
	add_child(sol)
	sol.look_at_from_position(Vector3(2.4, 3.6, 3.4), Vector3(0, 1, 0))
	var ojos := Vector3(0.0, 1.35, 3.0)
	for p: Array in [["joe", Vector3(0.42, 0, 0), -0.18], ["elisabeth", Vector3(-0.34, 0, 0.05), 0.2], ["ray", Vector3(0.03, 0, 0.42), 0.0]]:
		if v == 4 and p[0] == "ray":
			continue
		var f := Figura.new(p[0])
		add_child(f)
		f.position = p[1]
		f.rotation.y = p[2]
		var a := AjusteCorporal.new()
		f.esqueleto.add_child(a)
		f.anim.play("idle")
		f.anim.seek(0.4 if p[0] == "joe" else 1.1, true)
		a.mirar = ojos
		a.mirar_peso = 1.0
		var gesto := {"sonrisa": 0.85}
		if p[0] == "elisabeth":
			f.mostrar("Bata", false)
			if v == 2:
				gesto = {"sonrisa": 0.5, "miedo": 0.35, "tristeza": 0.4}
			elif v != 1:
				a.mirar = Vector3(0.4, 1.7, 0.1)
		if p[0] == "ray" and v >= 3:
			gesto = {"tristeza": 0.9}
		if p[0] == "joe":
			gesto = {"sonrisa": 0.55, "entorna": 0.3}
			a.brazo["r"] = Vector3(-0.42, 1.28, -0.12)
			a.brazo_peso["r"] = 0.95
			a.brazo["l"] = Vector3(0.18, 1.0, 0.42)
			a.brazo_peso["l"] = 0.95
		f.expresar(gesto)
	var cam := Camera3D.new()
	add_child(cam)
	cam.fov = 31.0
	cam.look_at_from_position(ojos, Vector3(0.02, 1.18, 0))
	cam.make_current()
	for i in 40:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(op["sal"])
	OS.kill(OS.get_process_id())
