extends Node
## Captura de un nivel desde cámaras fijas. args: nivel=casa|calle|edificio cams="x,y,z,tx,ty,tz,fov;..." sal=/ruta/prefijo joe=x,y,z,rumbo
var _a := {}
func _ready() -> void:
	for s in OS.get_cmdline_user_args():
		if "=" in s: _a[s.get_slice("=", 0)] = s.substr(s.find("=") + 1)
	Juego.jugando = false
	Ajustes.calidad_forzada = int(_a.get("calidad", "1"))
	Ajustes.aplicar_video()
	var n: Nivel = {"casa": Casa}.get(_a.get("nivel", "casa")).new() if _a.get("nivel", "casa") == "casa" else load("res://src/mundo/%s.gd" % _a["nivel"]).new()
	add_child(n)
	n.construir()
	if _a.has("met"): n.call(_a["met"])
	if _a.has("culpa"): Juego.culpa = float(_a["culpa"])
	if _a.has("linterna"): Juego.linterna = true
	if _a.has("joe"):
		var p: PackedFloat64Array = (_a["joe"] as String).split_floats(",")
		n.poner_joe(Vector3(p[0], p[1], p[2]), deg_to_rad(p[3])); n.joe.modo = Jugador.Modo.GUION
		if _a.has("linterna"): n.joe.encender_linterna(true, false)
	if _a.has("ray"):
		var p: PackedFloat64Array = (_a["ray"] as String).split_floats(",")
		n.poner_ray(Vector3(p[0], p[1], p[2]), deg_to_rad(p[3])); n.ray.poner_mochila(true)
		if _a.has("clip"): n.ray.quieto(_a["clip"])
	if _a.has("mano"): n.ray.dar_mano(n.joe); n.joe.de_la_mano = true
	var c := Camera3D.new(); add_child(c); c.make_current(); c.near = 0.05
	c.attributes = CameraAttributesPractical.new()
	Pantalla.negro(false, 0.0)
	var i := 0
	for s in (_a["cams"] as String).split(";"):
		var p := s.split_floats(",")
		c.fov = p[6] if p.size() > 6 else 55.0
		c.look_at_from_position(Vector3(p[0], p[1], p[2]), Vector3(p[3], p[4], p[5]))
		for k in int(_a.get("frames", "14")) if i == 0 else int(_a.get("frames2", "5")): await get_tree().process_frame
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_jpg(_a.get("sal", "/tmp/n") + "%d.jpg" % i, 0.92)
		i += 1
	print("CAPTURAS LISTAS")
	OS.kill(OS.get_process_id())  # el cierre ordenado tarda minutos con Vulkan por software
