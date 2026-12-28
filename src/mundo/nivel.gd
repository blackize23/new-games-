class_name Nivel
extends Node3D
## Base de cada capítulo: entorno, partículas, reparto y utilidades de guion.

signal completado(siguiente: String)

var c: Constructor
var joe: Jugador
var ray: Ray
var entorno: WorldEnvironment
var luna: DirectionalLight3D
var ceniza: GPUParticles3D
var region: NavigationRegion3D
var mente: Mente
var guia: Variant = null  ## Vector3 hacia el que lleva el objetivo actual
var figuras := {}  ## quien -> Figura, para mover la boca al hablar
var _muriendo := false


func _enter_tree() -> void:
	if not Pantalla.hablando.is_connected(_al_hablar):
		Pantalla.hablando.connect(_al_hablar)


func _al_hablar(quien: String, si: bool) -> void:
	if figuras.has(quien) and is_instance_valid(figuras[quien]):
		(figuras[quien] as Figura).hablar(si)


func construir() -> void:
	pass


## Cada nivel implementa su guion a partir del punto de control.
func guion(_punto: String) -> void:
	pass


## Caja que abarca la zona transitable (para la malla de navegación).
func limites() -> AABB:
	return AABB(Vector3(-20, -4, -20), Vector3(60, 12, 60))


## Táctica propia del robot de pruebas en este nivel; true si ya ha decidido qué hacer.
func robot(_r: Robot, _delta: float) -> bool:
	return false


func preparar(semilla := 7) -> void:
	c = Constructor.new(self, semilla)
	entorno = WorldEnvironment.new()
	var e := Environment.new()
	e.tonemap_mode = Environment.TONE_MAPPER_AGX
	e.tonemap_exposure = 1.0
	e.tonemap_agx_contrast = 1.18
	e.ssao_enabled = true
	e.ssao_radius = 1.1
	e.ssao_intensity = 2.4
	e.ssao_power = 1.4
	e.glow_enabled = true
	e.glow_intensity = 0.55
	e.glow_bloom = 0.04
	e.glow_hdr_threshold = 1.1
	e.glow_blend_mode = Environment.GLOW_BLEND_MODE_SOFTLIGHT if false else Environment.GLOW_BLEND_MODE_SCREEN
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color.BLACK
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	entorno.environment = e
	add_child(entorno)
	_calidad()
	Ajustes.cambiado.connect(func(s: String, _k: String) -> void: if s == "video": _calidad())


func _calidad() -> void:
	var q := Ajustes.calidad()
	var e := entorno.environment
	e.ssil_enabled = q >= 2
	e.ssil_intensity = 0.9
	e.ssr_enabled = q >= 1
	e.ssr_max_steps = [16, 24, 48, 72][q]
	e.ssao_enabled = q >= 1
	if ceniza:
		ceniza.amount_ratio = [0.3, 0.6, 1.0, 1.0][q]


func niebla(densidad: float, color: Color, alcance := 70.0, aniso := 0.35) -> void:
	var e := entorno.environment
	e.volumetric_fog_enabled = true
	e.volumetric_fog_density = densidad
	e.volumetric_fog_albedo = color
	e.volumetric_fog_length = alcance
	e.volumetric_fog_anisotropy = aniso
	e.volumetric_fog_ambient_inject = 0.35
	e.volumetric_fog_sky_affect = 1.0


func ambiental(color: Color, energia: float) -> void:
	entorno.environment.ambient_light_color = color
	entorno.environment.ambient_light_energy = energia


## Cielo costra: gris continuo, sin sol, con vetas.
func cielo_costra() -> void:
	var sh := Shader.new()
	sh.code = """shader_type sky;
uniform sampler2D m : repeat_enable, filter_linear_mipmap;
void sky() {
	vec3 d = EYEDIR; float h = max(d.y, 0.0);
	vec2 uv = d.xz / (h + 0.18) * 0.05 + TIME * 0.0004;
	float n = texture(m, uv).r * 0.6 + texture(m, uv * 2.7).b * 0.4;
	vec3 c = mix(vec3(0.105, 0.115, 0.13), vec3(0.028, 0.032, 0.040), smoothstep(0.0, 0.75, h));
	COLOR = c * mix(0.55, 1.35, n);
}"""
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mat.set_shader_parameter("m", load("res://assets/art/textures/manchas.png"))
	var s := Sky.new()
	s.sky_material = mat
	s.radiance_size = Sky.RADIANCE_SIZE_128
	var e := entorno.environment
	e.background_mode = Environment.BG_SKY
	e.sky = s
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY


func luz_cielo(color: Color, energia: float, dir := Vector3(-0.4, -1.0, -0.25)) -> void:
	luna = DirectionalLight3D.new()
	luna.light_color = color
	luna.light_energy = energia
	luna.shadow_enabled = true
	luna.light_angular_distance = 4.0
	luna.directional_shadow_max_distance = 60.0
	luna.shadow_blur = 2.0
	luna.light_volumetric_fog_energy = 0.6
	add_child(luna)
	luna.look_at_from_position(Vector3.ZERO, dir, Vector3.RIGHT)


func omni(pos: Vector3, color: Color, energia: float, alcance: float, sombra := false, niebla_ := 0.6) -> OmniLight3D:
	var l := OmniLight3D.new()
	l.light_color = color
	l.light_energy = energia
	l.omni_range = alcance
	l.omni_attenuation = 1.3
	l.shadow_enabled = sombra
	l.light_size = 0.05 if sombra else 0.0
	l.light_volumetric_fog_energy = niebla_
	add_child(l)
	l.position = pos
	return l


func foco(pos: Vector3, a: Vector3, color: Color, energia: float, alcance: float, angulo: float, sombra := true, niebla_ := 1.0) -> SpotLight3D:
	var l := SpotLight3D.new()
	l.light_color = color
	l.light_energy = energia
	l.spot_range = alcance
	l.spot_angle = angulo
	l.shadow_enabled = sombra
	l.light_size = 0.06 if sombra else 0.0
	l.light_volumetric_fog_energy = niebla_
	add_child(l)
	l.look_at_from_position(pos, a, Vector3.UP if absf((a - pos).normalized().y) < 0.98 else Vector3.RIGHT)
	return l


## Ceniza en el aire alrededor de la cámara.
func particulas_ceniza(cantidad := 900, caja := Vector3(16, 7, 16), vel := 0.35, polvo := false) -> void:
	ceniza = GPUParticles3D.new()
	ceniza.amount = cantidad
	ceniza.lifetime = 14.0
	ceniza.preprocess = 12.0
	ceniza.local_coords = false
	ceniza.visibility_aabb = AABB(-caja * 1.5, caja * 3.0)
	var p := ParticleProcessMaterial.new()
	p.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	p.emission_box_extents = caja
	p.direction = Vector3(0.4, -1, 0.15)
	p.spread = 25.0
	p.initial_velocity_min = vel * 0.4
	p.initial_velocity_max = vel
	p.gravity = Vector3.ZERO
	p.turbulence_enabled = true
	p.turbulence_noise_strength = 0.35
	p.turbulence_noise_scale = 3.5
	p.turbulence_influence_min = 0.03
	p.turbulence_influence_max = 0.09
	p.angle_max = 360.0
	p.scale_min = 0.35
	p.scale_max = 1.25
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 0))
	g.add_point(0.12, Color(1, 1, 1, 1))
	g.add_point(0.85, Color(1, 1, 1, 1))
	g.set_color(g.get_point_count() - 1, Color(1, 1, 1, 0))
	var gt := GradientTexture1D.new()
	gt.gradient = g
	p.color_ramp = gt
	ceniza.process_material = p
	var q := QuadMesh.new()
	q.size = Vector2(0.022, 0.017) if not polvo else Vector2(0.006, 0.006)
	var m := StandardMaterial3D.new()
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = Color(0.5, 0.51, 0.53, 0.85) if not polvo else Color(0.75, 0.68, 0.55, 0.5)
	var gr := GradientTexture2D.new()
	gr.fill = GradientTexture2D.FILL_RADIAL
	gr.fill_from = Vector2(0.5, 0.5)
	gr.fill_to = Vector2(0.98, 0.5)
	gr.width = 32
	gr.height = 32
	var gg := Gradient.new()
	gg.set_color(0, Color(1, 1, 1, 1))
	gg.add_point(0.55, Color(1, 1, 1, 0.85))
	gg.set_color(gg.get_point_count() - 1, Color(1, 1, 1, 0))
	gr.gradient = gg
	m.albedo_texture = gr
	m.roughness = 1.0
	q.material = m
	ceniza.draw_pass_1 = q
	add_child(ceniza)


func sonda(pos: Vector3, tam: Vector3, interior := true) -> void:
	var s := ReflectionProbe.new()
	s.size = tam
	s.interior = interior
	s.box_projection = true
	s.update_mode = ReflectionProbe.UPDATE_ONCE
	s.max_distance = 40.0
	s.ambient_mode = ReflectionProbe.AMBIENT_DISABLED
	add_child(s)
	s.position = pos


func navegacion(aabb: AABB, celda := 0.1) -> void:
	region = NavigationRegion3D.new()
	var n := NavigationMesh.new()
	n.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_STATIC_COLLIDERS
	n.geometry_source_geometry_mode = NavigationMesh.SOURCE_GEOMETRY_GROUPS_WITH_CHILDREN
	n.geometry_source_group_name = "geometria_nav"
	n.agent_radius = 0.3 if celda < 0.15 else 0.4
	n.agent_height = 1.6
	n.agent_max_climb = 0.3
	n.cell_size = celda
	n.cell_height = 0.05
	n.filter_baking_aabb = aabb
	c.cuerpo.add_to_group("geometria_nav")
	region.navigation_mesh = n
	add_child(region)
	NavigationServer3D.map_set_cell_size(region.get_navigation_map(), celda)
	NavigationServer3D.map_set_cell_height(region.get_navigation_map(), 0.05)
	region.bake_navigation_mesh(false)


func poner_joe(pos: Vector3, rumbo: float) -> void:
	joe = Jugador.new()
	add_child(joe)
	joe.colocar(pos, rumbo)
	joe.murio.connect(_al_morir)
	figuras["joe"] = joe.figura
	mente = Mente.new()
	mente.nivel = self
	add_child(mente)


func poner_ray(pos: Vector3, rumbo: float) -> void:
	ray = Ray.new()
	add_child(ray)
	ray.colocar(pos, rumbo)
	joe.ray_ = ray
	figuras["ray"] = ray.figura


func _al_morir() -> void:
	if _muriendo:
		return
	_muriendo = true
	Juego.jugando = false
	Sonido.parar_capas(1.5)
	Sonido.musica("stg_derrota", 0.2, false)
	await get_tree().create_timer(1.6).timeout
	Pantalla.color_fundido(Color.BLACK)
	await Pantalla.negro(true, 1.8)
	await Pantalla.decir("voz", "muerte_%d" % (1 + Juego.muertes % 4), 3.4)
	var m := Juego.muertes
	if not Juego.cargar("auto"):
		Juego.nueva()
	Juego.muertes = m
	Juego.salud = 100.0
	completado.emit("recargar")


## Elección mentir/verdad/callar frente a Ray. Devuelve "mentir", "verdad" o "callar".
func preguntar(momento: String, tiempo := 9.0) -> String:
	if Pantalla.saltando:  # nadie decide por el jugador: el salto se detiene aquí
		Pantalla.saltando = false
		await Pantalla.negro(false, 0.4)
	var i := await Pantalla.elegir(["el_%s_mentir" % momento, "el_%s_verdad" % momento], tiempo)
	var r: String = "mentir" if i == 0 else ("verdad" if i == 1 else "callar")
	Juego.responder(momento, r)
	if r != "callar":
		await Pantalla.decir("joe", "di_%s_%s" % [momento, r])
	else:
		await Cine.espera(1.2)
	await Pantalla.decir("ray", "re_%s_%s" % [momento, r])
	return r


## Empieza una escena con guion: Joe deja de obedecer al mando y la cámara pasa al director.
func escena(se_puede_saltar := true, bandas := 1.0) -> void:
	if joe:
		joe.soltar_mano()
		joe.guion(true)
	Cine.empezar(se_puede_saltar, bandas)


## Termina la escena y devuelve el control con la cámara volando hasta el hombro de Joe.
func fin_escena(dur := 1.6) -> void:
	await Cine.terminar(joe, dur)
	if joe:
		joe.mirar(null)
		joe.guion(false)
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


## Coloca un punto de interacción y conecta su efecto.
func punto(pos: Vector3, clave: String, efecto: Callable, radio := 1.5, segundos := 0.0, unico := true) -> Interactuable:
	var i := Interactuable.crear(self, pos, clave, radio, segundos, unico)
	i.usado.connect(efecto)
	return i


## Espera a que Joe entre en un cilindro alrededor de `pos`.
func llega(pos: Vector3, radio: float) -> void:
	while is_inside_tree() and (joe == null or Vector2(joe.global_position.x - pos.x, joe.global_position.z - pos.z).length() > radio or absf(joe.global_position.y - pos.y) > 1.8):
		await get_tree().process_frame


func espera(s: float) -> void:
	await get_tree().create_timer(s, false).timeout


func hasta(cond: Callable) -> void:
	while is_inside_tree() and not cond.call():
		await get_tree().process_frame


func _process(_d: float) -> void:
	if ceniza:
		var cam := get_viewport().get_camera_3d()
		if cam:
			ceniza.global_position = cam.global_position + Vector3.UP * 1.5


func _exit_tree() -> void:
	RenderingServer.global_shader_parameter_set("culpa_ver", 0.0)
