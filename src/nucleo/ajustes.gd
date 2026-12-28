extends Node
## Preferencias del jugador: gráficos, sonido, controles y accesibilidad. Persisten en user://ajustes.cfg.

signal cambiado(seccion: String, clave: String)
signal dispositivo_cambiado(mando: bool)

const RUTA := "user://ajustes.cfg"
const DEFECTO := {
	"video": {"calidad": 2, "pantalla_completa": true, "resolucion": "1920x1080", "escala": 1.0, "vsync": true, "fps_max": 0, "brillo": 1.0, "grano": true, "desenfoque": true},
	"sonido": {"general": 1.0, "musica": 0.8, "efectos": 1.0, "ambiente": 0.9, "voces": 1.0, "interfaz": 0.8},
	"controles": {"sensibilidad": 1.0, "sens_mando": 1.0, "invertir_y": false, "vibracion": true, "correr_alternar": false, "agachar_alternar": true, "mano_alternar": true},
	"juego": {"dificultad": 1, "idioma": "es", "subtitulos": true, "subtitulos_tam": 1, "subtitulos_fondo": true, "nombres": true},
	"acceso": {"resaltar_culpa": false, "reducir_temblor": false, "reducir_destellos": false, "auto_forcejeo": false, "tiempo_eleccion": 1.0, "guia": true, "alto_contraste": false},
	"teclas": {},
}
## acción: [teclas], [botones mando], [ejes mando: eje, signo]
const ACCIONES := {
	"mover_adelante": [[KEY_W, KEY_UP], [], [[JOY_AXIS_LEFT_Y, -1.0]]],
	"mover_atras": [[KEY_S, KEY_DOWN], [], [[JOY_AXIS_LEFT_Y, 1.0]]],
	"mover_izquierda": [[KEY_A, KEY_LEFT], [], [[JOY_AXIS_LEFT_X, -1.0]]],
	"mover_derecha": [[KEY_D, KEY_RIGHT], [], [[JOY_AXIS_LEFT_X, 1.0]]],
	"cam_izquierda": [[], [], [[JOY_AXIS_RIGHT_X, -1.0]]],
	"cam_derecha": [[], [], [[JOY_AXIS_RIGHT_X, 1.0]]],
	"cam_arriba": [[], [], [[JOY_AXIS_RIGHT_Y, -1.0]]],
	"cam_abajo": [[], [], [[JOY_AXIS_RIGHT_Y, 1.0]]],
	"correr": [[KEY_SHIFT], [JOY_BUTTON_LEFT_STICK], []],
	"agachar": [[KEY_C, KEY_CTRL], [JOY_BUTTON_B], []],
	"mano": [[KEY_Q], [JOY_BUTTON_LEFT_SHOULDER], []],
	"interactuar": [[KEY_E], [JOY_BUTTON_X], []],
	"atacar": [[MOUSE_BUTTON_LEFT], [JOY_BUTTON_RIGHT_SHOULDER], [[JOY_AXIS_TRIGGER_RIGHT, 1.0]]],
	"recuerdo": [[KEY_G], [JOY_BUTTON_Y], []],
	"recuerdo_sig": [[KEY_TAB], [JOY_BUTTON_DPAD_RIGHT], []],
	"linterna": [[KEY_F], [JOY_BUTTON_DPAD_UP], []],
	"saltar": [[KEY_SPACE], [JOY_BUTTON_A], []],
	"pausa": [[KEY_ESCAPE], [JOY_BUTTON_START], []],
}
const REASIGNABLES := ["mover_adelante", "mover_atras", "mover_izquierda", "mover_derecha", "correr", "agachar", "mano", "interactuar", "atacar", "recuerdo", "recuerdo_sig", "linterna"]

var _c := ConfigFile.new()
var con_mando := false
var calidad_forzada := -1  ## solo pruebas: perfil sin tocar las preferencias


func _enter_tree() -> void:
	_c.load(RUTA)
	_registrar_acciones()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	aplicar_todo.call_deferred()


func v(seccion: String, clave: String) -> Variant:
	return _c.get_value(seccion, clave, DEFECTO[seccion].get(clave))


func fijar(seccion: String, clave: String, valor: Variant) -> void:
	_c.set_value(seccion, clave, valor)
	_c.save(RUTA)
	match seccion:
		"video": aplicar_video()
		"sonido": aplicar_sonido()
	cambiado.emit(seccion, clave)


func restablecer(seccion: String) -> void:
	if _c.has_section(seccion):
		_c.erase_section(seccion)
	_c.save(RUTA)
	if seccion in ["teclas", "controles"]:
		_c.erase_section("teclas") if _c.has_section("teclas") else null
		_registrar_acciones()
	aplicar_todo()
	for k: String in DEFECTO[seccion]:
		cambiado.emit(seccion, k)


func aplicar_todo() -> void:
	aplicar_video()
	aplicar_sonido()


func aplicar_sonido() -> void:
	for par: Array in [["Master", "general"], ["Musica", "musica"], ["Efectos", "efectos"], ["Ambiente", "ambiente"], ["Voces", "voces"], ["Interfaz", "interfaz"]]:
		var i := AudioServer.get_bus_index(par[0])
		if i >= 0:
			var k := float(v("sonido", par[1]))
			AudioServer.set_bus_volume_db(i, linear_to_db(maxf(k, 0.0001)))
			AudioServer.set_bus_mute(i, k <= 0.001)


func calidad() -> int:
	return calidad_forzada if calidad_forzada >= 0 else clampi(int(v("video", "calidad")), 0, 3)


func aplicar_video() -> void:
	var q := calidad()
	var ventana := get_window()
	if DisplayServer.get_name() != "headless" and not OS.has_feature("captura") and not "--captura" in OS.get_cmdline_user_args():
		var completa: bool = v("video", "pantalla_completa")
		var modo := Window.MODE_FULLSCREEN if completa else Window.MODE_WINDOWED
		if ventana.mode != modo:
			ventana.mode = modo
		if not completa:
			var r := String(v("video", "resolucion")).split("x")
			ventana.size = Vector2i(int(r[0]), int(r[1]))
			ventana.move_to_center()
		DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_ENABLED if v("video", "vsync") else DisplayServer.VSYNC_DISABLED)
	Engine.max_fps = int(v("video", "fps_max"))
	var vp := get_viewport()
	vp.scaling_3d_mode = Viewport.SCALING_3D_MODE_FSR2 if q >= 2 else Viewport.SCALING_3D_MODE_BILINEAR
	vp.scaling_3d_scale = float(v("video", "escala")) * [0.67, 0.77, 0.77, 1.0][q]
	vp.screen_space_aa = Viewport.SCREEN_SPACE_AA_FXAA if q < 2 else Viewport.SCREEN_SPACE_AA_DISABLED
	vp.use_debanding = true
	vp.positional_shadow_atlas_size = [1024, 2048, 4096, 4096][q]
	RenderingServer.directional_shadow_atlas_set_size([1024, 2048, 4096, 4096][q], true)
	RenderingServer.directional_soft_shadow_filter_set_quality([0, 1, 3, 4][q])
	RenderingServer.positional_soft_shadow_filter_set_quality([0, 1, 3, 4][q])
	RenderingServer.environment_set_ssao_quality([0, 1, 2, 3][q], q < 3, 0.5, 2, 50, 300)
	RenderingServer.environment_set_ssil_quality([0, 1, 2, 3][q], true, 0.5, 4, 50, 300)
	RenderingServer.environment_set_volumetric_fog_volume_size([48, 64, 96, 128][q], [32, 48, 64, 96][q])
	RenderingServer.sub_surface_scattering_set_quality([0, 1, 2, 3][q])
	RenderingServer.camera_attributes_set_dof_blur_quality([0, 1, 2, 3][q], q >= 2)
	vp.mesh_lod_threshold = [4.0, 2.0, 1.0, 0.7][q]


func _registrar_acciones() -> void:
	for a: String in ACCIONES:
		if InputMap.has_action(a):
			InputMap.erase_action(a)
		InputMap.add_action(a, 0.22)
		var d: Array = ACCIONES[a]
		var teclas: Array = d[0]
		if _c.has_section_key("teclas", a):
			teclas = [int(_c.get_value("teclas", a))]
		for k: int in teclas:
			InputMap.action_add_event(a, _evento(k))
		for b: int in d[1]:
			var ev := InputEventJoypadButton.new()
			ev.button_index = b as JoyButton
			InputMap.action_add_event(a, ev)
		for x: Array in d[2]:
			var ev := InputEventJoypadMotion.new()
			ev.axis = x[0]
			ev.axis_value = x[1]
			InputMap.action_add_event(a, ev)


static func _evento(codigo: int) -> InputEvent:
	if codigo > 0 and codigo < 10:
		var m := InputEventMouseButton.new()
		m.button_index = codigo as MouseButton
		return m
	var k := InputEventKey.new()
	k.physical_keycode = codigo as Key
	return k


## Reasigna una acción a una tecla (código físico) o botón de ratón (<10). Libera duplicados.
func reasignar(accion: String, codigo: int) -> void:
	for otra: String in REASIGNABLES:
		if otra != accion and codigo_de(otra) == codigo:
			_c.set_value("teclas", otra, codigo_de(accion))
	_c.set_value("teclas", accion, codigo)
	_c.save(RUTA)
	_registrar_acciones()
	cambiado.emit("teclas", accion)


func codigo_de(accion: String) -> int:
	var d: Array = ACCIONES[accion][0]
	return int(_c.get_value("teclas", accion, d[0] if d.size() > 0 else 0))


## Nombre corto del control para los avisos en pantalla, según el dispositivo en uso.
func glifo(accion: String) -> String:
	if con_mando:
		var b: Array = ACCIONES[accion][1]
		var ej: Array = ACCIONES[accion][2]
		if accion == "atacar":
			return "RT"
		if b.size() > 0:
			return {JOY_BUTTON_A: "A", JOY_BUTTON_B: "B", JOY_BUTTON_X: "X", JOY_BUTTON_Y: "Y", JOY_BUTTON_LEFT_SHOULDER: "LB", JOY_BUTTON_RIGHT_SHOULDER: "RB", JOY_BUTTON_LEFT_STICK: "L3", JOY_BUTTON_DPAD_UP: "↑", JOY_BUTTON_DPAD_RIGHT: "→", JOY_BUTTON_START: "Menú"}.get(b[0], "?")
		return "Stick" if ej.size() > 0 else "?"
	return nombre_codigo(codigo_de(accion))


static func nombre_codigo(c: int) -> String:
	if c > 0 and c < 10:
		return ["", "Clic izq.", "Clic der.", "Clic central"][c] if c < 4 else "Ratón %d" % c
	match c:
		KEY_SHIFT: return "Mayús"
		KEY_CTRL: return "Ctrl"
		KEY_SPACE: return "Espacio"
		KEY_TAB: return "Tab"
		KEY_ESCAPE: return "Esc"
	return OS.get_keycode_string(DisplayServer.keyboard_get_keycode_from_physical(c as Key) if DisplayServer.get_name() != "headless" else c as Key)


func _input(ev: InputEvent) -> void:
	var m := con_mando
	if ev is InputEventJoypadButton or (ev is InputEventJoypadMotion and absf(ev.axis_value) > 0.4):
		m = true
	elif ev is InputEventKey or ev is InputEventMouseButton or (ev is InputEventMouseMotion and ev.relative.length() > 4.0):
		m = false
	if m != con_mando:
		con_mando = m
		dispositivo_cambiado.emit(m)


func vibrar(debil: float, fuerte: float, dur: float) -> void:
	if con_mando and v("controles", "vibracion"):
		for id in Input.get_connected_joypads():
			Input.start_joy_vibration(id, debil, fuerte, dur)
