shader_type spatial;
render_mode cull_back, diffuse_burley;
#include "superficie_base.gdshaderinc"
void vertex() {
	v_mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	vec2 uv = UV * escala;
	vec3 alb; vec3 nor; float rug; float ao; float esp;
	terminar(texture(tex_a, uv).rgb * tinte, texture(tex_n, uv).rgb, texture(tex_h, uv).rgb, COLOR.r, v_mundo, v_normal, alb, nor, rug, ao, esp);
	ALBEDO = alb; NORMAL_MAP = nor; NORMAL_MAP_DEPTH = relieve; ROUGHNESS = rug; METALLIC = metal; SPECULAR = esp; AO = ao; AO_LIGHT_AFFECT = 0.25;
}
