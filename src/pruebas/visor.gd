extends Node3D
## Visor de reparto para dirección de arte: godot res://src/pruebas/visor.tscn -- quien=joe anim=idle t=1 modo=cuerpo|cara sal=/ruta.png
var _f: Array[Figura] = []
var _arg := {}
func _ready() -> void:
	for a in OS.get_cmdline_user_args():
		var p := a.split("=")
		_arg[p[0]] = p[1]
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.09, 0.1, 0.11)
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color(0.5, 0.58, 0.66)
	env.environment.ambient_light_energy = 0.35
	env.environment.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.environment.ssao_enabled = true
	add_child(env)
	for d in [[Vector3(2, 2.4, 2.4), Color(1, 0.82, 0.62), 5.0], [Vector3(-2.4, 2.2, -1.6), Color(0.5, 0.68, 1), 7.0], [Vector3(-2, 1.2, 2.5), Color(0.6, 0.75, 0.9), 0.9]]:
		var l := SpotLight3D.new()
		l.light_color = d[1]; l.light_energy = d[2]; l.spot_range = 9.0; l.spot_angle = 40.0; l.shadow_enabled = true; l.light_size = 0.15
		add_child(l)
		l.look_at_from_position(d[0], Vector3(0, 1.0, 0))
	var suelo := MeshInstance3D.new()
	suelo.mesh = PlaneMesh.new(); (suelo.mesh as PlaneMesh).size = Vector2(20, 20)
	add_child(suelo)
	var quienes: PackedStringArray = _arg.get("quien", "joe").split(",")
	var anims: PackedStringArray = _arg.get("anim", "idle").split(",")
	var n := maxi(quienes.size(), anims.size())
	var sep := float(_arg.get("sep", "0.9"))
	for i in n:
		var f := Figura.new(quienes[i % quienes.size()])
		add_child(f); _f.append(f)
		f.position.x = (i - (n - 1) * 0.5) * sep
		f.rotation.y = deg_to_rad(float(_arg.get("giro", "0")))
		var an := anims[i % anims.size()]
		f.anim.play(an)
		var ts: PackedStringArray = _arg.get("t", "0.5").split(",")
		f.anim.seek(float(ts[i % ts.size()]), true); f.anim.pause()
		if _arg.has("expr"): f.expresar({_arg["expr"]: 1.0})
		if _arg.has("alt"): for m in ["Ropa", "Camisa", "Chaqueta"]: f.mostrar(m, (m == "Camisa" or m == "Chaqueta" or f.quien == "ray"))
	var c := Camera3D.new(); add_child(c)
	if _arg.get("modo", "cuerpo") == "cara":
		var o: Array = _f[0].datos["ojo"]
		var y := float(o[1]) - 0.03
		c.fov = 24; c.look_at_from_position(Vector3(0.25, y + 0.02, 1.25 + 0.5 * (n - 1)), Vector3(0, y, 0))
	else:
		c.fov = 32; c.look_at_from_position(Vector3(0.5, 1.35, 2.6 + 0.95 * n), Vector3(0, 0.88, 0))
	for i in int(_arg.get("frames", "12")): await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_arg.get("sal", "/tmp/v.png"))
	get_tree().quit()
