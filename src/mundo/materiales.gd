class_name Materiales
## Biblioteca única de materiales. Todo el mundo comparte estos recursos: coherencia y pocas draw calls.

const T := "res://assets/art/textures/"
## nombre: [textura, escala, tinte, opciones]
const MUNDO := {
	"ladrillo": ["ladrillo", 0.42, Color(0.62, 0.64, 0.66), {"ceniza": 0.45}],
	"hormigon": ["hormigon", 0.4, Color(0.8, 0.82, 0.85), {"ceniza": 0.5}],
	"hormigon_int": ["hormigon", 0.4, Color(0.7, 0.7, 0.7), {"suciedad": 0.55}],
	"yeso": ["yeso", 0.33, Color.WHITE, {"suciedad": 0.5}],
	"yeso_oscuro": ["yeso", 0.33, Color(0.62, 0.62, 0.6), {"suciedad": 0.7}],
	"fachada": ["fachada", 0.25, Color(0.85, 0.82, 0.78), {"suciedad": 0.6, "ceniza": 0.4}],
	"fachada_b": ["fachada_b", 0.25, Color(0.8, 0.82, 0.82), {"suciedad": 0.6, "ceniza": 0.4}],
	"papel": ["papel", 0.5, Color(0.92, 0.88, 0.8), {"suciedad": 0.35}],
	"parque": ["parque", 0.62, Color(0.85, 0.8, 0.78), {"suciedad": 0.35, "rugosidad": 0.85}],
	"madera_oscura": ["madera_oscura", 0.9, Color(1.15, 1.1, 1.05), {"suciedad": 0.2, "rugosidad": 0.75}],
	"madera_clara": ["madera_clara", 0.9, Color(0.85, 0.85, 0.85), {"suciedad": 0.35, "ceniza": 0.25}],
	"madera_pintada": ["madera_pintada", 0.6, Color(0.9, 0.9, 0.88), {"suciedad": 0.35}],
	"asfalto": ["asfalto", 0.3, Color(1.25, 1.27, 1.32), {"ceniza": 0.55, "charcos": 0.47, "suciedad": 0.1}],
	"acera": ["acera", 0.5, Color(0.85, 0.87, 0.9), {"ceniza": 0.62, "charcos": 0.4, "suciedad": 0.35}],
	"baldosa": ["baldosa", 0.42, Color(0.9, 0.88, 0.85), {"suciedad": 0.5}],
	"azulejo": ["azulejo", 0.8, Color(0.9, 0.92, 0.9), {"suciedad": 0.4}],
	"linoleo": ["linoleo", 0.6, Color(0.95, 1.0, 0.98), {"suciedad": 0.25, "rugosidad": 0.7}],
	"oxido": ["oxido", 0.8, Color(0.75, 0.75, 0.75), {"metal": 0.35, "ceniza": 0.35}],
	"metal_pintado": ["metal_pintado", 0.6, Color(0.8, 0.8, 0.8), {"metal": 0.2, "ceniza": 0.4}],
	"persiana": ["metal_pintado", 0.6, Color(1.5, 1.4, 1.2), {"suciedad": 0.6, "ceniza": 0.3}],
	"hierro": ["oxido", 0.9, Color(0.3, 0.3, 0.32), {"metal": 0.5, "ceniza": 0.4}],
	"ceniza": ["ceniza", 0.6, Color(0.8, 0.8, 0.82), {"suciedad": 0.2}],
	"tela_toldo": ["tela", 1.2, Color(0.35, 0.12, 0.09), {"suciedad": 0.7, "ceniza": 0.6}],
	"negro": ["hormigon", 0.4, Color(0.02, 0.02, 0.022), {}],
}
## Materiales de atrezo (nombres de ranura exportados por el taller de props).
const ATREZO := {
	"m_madera_oscura": ["madera_oscura", 1.6, Color(1.25, 1.15, 1.05), {"rugosidad": 0.7}],
	"m_madera_clara": ["madera_clara", 1.6, Color(0.95, 0.92, 0.88), {}],
	"m_madera_pintada": ["madera_pintada", 1.2, Color(0.95, 0.92, 0.85), {}],
	"m_metal_oxidado": ["oxido", 1.6, Color(0.6, 0.6, 0.62), {"metal": 0.4}],
	"m_metal_pintado": ["metal_pintado", 1.1, Color(0.85, 0.88, 0.86), {"metal": 0.15}],
	"m_metal_cromo": ["tela", 0.2, Color(1.0, 1.0, 1.05), {"metal": 0.95, "rugosidad": 0.3, "relieve": 0.05, "suciedad": 0.5}],
	"m_plastico_negro": ["tela", 0.15, Color(0.045, 0.045, 0.05), {"rugosidad": 0.5, "relieve": 0.05}],
	"m_plastico_claro": ["tela", 0.15, Color(0.75, 0.71, 0.6), {"rugosidad": 0.5, "relieve": 0.05, "suciedad": 0.5}],
	"m_tela_gris": ["tela", 1.6, Color(0.62, 0.62, 0.62), {"suciedad": 0.5}],
	"m_tela_roja": ["tela", 1.6, Color(0.62, 0.17, 0.12), {"suciedad": 0.45}],
	"m_tela_verde": ["tela", 1.6, Color(0.36, 0.4, 0.28), {"suciedad": 0.5}],
	"m_cuero": ["yeso", 0.9, Color(0.32, 0.17, 0.09), {"rugosidad": 0.6, "relieve": 0.4}],
	"m_papel": ["ceniza", 0.7, Color(2.0, 1.85, 1.5), {"relieve": 0.15, "suciedad": 0.4}],
	"m_carton": ["ceniza", 0.9, Color(1.35, 1.0, 0.66), {"relieve": 0.2, "suciedad": 0.6}],
	"m_goma": ["tela", 0.6, Color(0.06, 0.06, 0.06), {"rugosidad": 0.95, "relieve": 0.3}],
	"m_ceramica": ["azulejo", 0.05, Color(1.2, 1.2, 1.15), {"rugosidad": 0.7, "relieve": 0.05}],
	"m_hormigon": ["hormigon", 0.8, Color(0.8, 0.82, 0.85), {}],
	"m_ladrillo": ["ladrillo", 0.8, Color(0.8, 0.7, 0.65), {}],
	"m_pintura_coche_azul": ["metal_pintado", 0.35, Color(0.38, 0.55, 0.78), {"metal": 0.25, "rugosidad": 0.5, "relieve": 0.35, "suciedad": 0.6}],
	"m_pintura_coche_rojo": ["metal_pintado", 0.35, Color(1.1, 0.24, 0.18), {"metal": 0.2, "rugosidad": 0.5, "relieve": 0.35, "suciedad": 0.6}],
	"m_pintura_coche_blanco": ["metal_pintado", 0.35, Color(2.3, 2.1, 2.0), {"metal": 0.1, "rugosidad": 0.5, "relieve": 0.35, "suciedad": 0.6}],
	"m_laton": ["oxido", 0.1, Color(4.2, 3.0, 1.2), {"metal": 0.9, "rugosidad": 0.45, "relieve": 0.1}],
	"m_ceniza": ["ceniza", 0.8, Color(0.85, 0.85, 0.87), {}],
	"m_carne_seca": ["yeso", 1.4, Color(0.3, 0.1, 0.08), {"rugosidad": 0.6}],
	"m_vegetal_seco": ["madera_clara", 1.8, Color(0.42, 0.38, 0.34), {}],
}

static var _cache := {}


static func _crea(sombreador: String, d: Array, extra := {}) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://assets/shaders/" + sombreador + ".gdshader")
	m.set_shader_parameter("tex_a", load(T + d[0] + "_a.jpg"))
	m.set_shader_parameter("tex_n", load(T + d[0] + "_n.png"))
	m.set_shader_parameter("tex_h", load(T + d[0] + "_h.jpg"))
	m.set_shader_parameter("tex_manchas", load(T + "manchas.png"))
	m.set_shader_parameter("tex_ceniza", load(T + "ceniza_a.jpg"))
	m.set_shader_parameter("tex_ceniza_n", load(T + "ceniza_n.png"))
	m.set_shader_parameter("escala", d[1])
	m.set_shader_parameter("tinte", d[2])
	for k: String in d[3]:
		m.set_shader_parameter(k, d[3][k])
	for k: String in extra:
		m.set_shader_parameter(k, extra[k])
	return m


## Material de arquitectura (UV métricas).
static func mundo(nombre: String) -> Material:
	if not _cache.has(nombre):
		_cache[nombre] = _crea("superficie", MUNDO[nombre])
	return _cache[nombre]


## Material de atrezo. `ceniza` > 0 para objetos a la intemperie.
static func atrezo(ranura: String, ceniza := 0.0) -> Material:
	var clave := "%s|%.2f" % [ranura, ceniza]
	if _cache.has(clave):
		return _cache[clave]
	var m: Material
	match ranura:
		"m_cristal", "m_cristal_roto":
			var s := StandardMaterial3D.new()
			s.albedo_color = Color(0.42, 0.47, 0.45, 0.28) if ceniza <= 0.0 else Color(0.2, 0.21, 0.21, 0.72)
			s.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
			s.roughness = 0.08 if ceniza <= 0.0 else 0.45
			s.metallic_specular = 0.7
			s.cull_mode = BaseMaterial3D.CULL_DISABLED
			m = s
		"m_emisivo_calido", "m_emisivo_frio":
			var s := StandardMaterial3D.new()
			s.albedo_color = Color(0.2, 0.2, 0.2)
			s.emission_enabled = true
			s.emission = Color(1.0, 0.62, 0.26) if ranura == "m_emisivo_calido" else Color(0.72, 0.9, 1.0)
			s.emission_energy_multiplier = 6.0 if ranura == "m_emisivo_calido" else 3.0
			m = s
		"m_pantalla":
			var s := StandardMaterial3D.new()
			s.albedo_color = Color(0.02, 0.024, 0.024)
			s.roughness = 0.12
			s.metallic_specular = 0.7
			m = s
		"m_foto", "m_etiqueta":
			var s := StandardMaterial3D.new()
			s.albedo_color = Color(0.62, 0.57, 0.46)
			s.roughness = 0.5
			m = s
		_:
			if not ATREZO.has(ranura):
				push_warning("Material de atrezo desconocido: " + ranura)
				ranura = "m_metal_pintado"
			m = _crea("objeto", ATREZO[ranura], {"ceniza": ceniza})
	_cache[clave] = m
	return m


static func emisivo(color: Color, energia: float) -> StandardMaterial3D:
	var s := StandardMaterial3D.new()
	s.albedo_color = Color(0.03, 0.03, 0.03)
	s.emission_enabled = true
	s.emission = color
	s.emission_energy_multiplier = energia
	return s
