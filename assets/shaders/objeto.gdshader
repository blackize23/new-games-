shader_type spatial;
render_mode cull_disabled, diffuse_burley;
// Triplanar en espacio del objeto: los props no necesitan UV cuidadas.
#include "superficie_base.gdshaderinc"
varying vec3 v_local;
varying vec3 v_nlocal;
void vertex() {
	v_local = VERTEX * vec3(length(MODEL_MATRIX[0].xyz), length(MODEL_MATRIX[1].xyz), length(MODEL_MATRIX[2].xyz));
	v_nlocal = NORMAL;
	v_mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	v_normal = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	// tangente coherente con la proyección dominante
	vec3 an = abs(NORMAL);
	TANGENT = an.x > an.y && an.x > an.z ? vec3(0.0, 0.0, -sign(NORMAL.x)) : (an.y > an.z ? vec3(1.0, 0.0, 0.0) : vec3(sign(NORMAL.z), 0.0, 0.0));
	TANGENT = normalize(TANGENT - NORMAL * dot(NORMAL, TANGENT));
	BINORMAL = cross(NORMAL, TANGENT);
}
void fragment() {
	vec3 w = pow(abs(normalize(v_nlocal)), vec3(6.0));
	w /= w.x + w.y + w.z;
	vec3 p = v_local * escala;
	vec2 ux = p.zy * vec2(1.0, -1.0); vec2 uy = p.xz; vec2 uz = p.xy * vec2(1.0, -1.0);
	vec3 a = texture(tex_a, ux).rgb * w.x + texture(tex_a, uy).rgb * w.y + texture(tex_a, uz).rgb * w.z;
	vec3 n = texture(tex_n, ux).rgb * w.x + texture(tex_n, uy).rgb * w.y + texture(tex_n, uz).rgb * w.z;
	vec3 h = texture(tex_h, ux).rgb * w.x + texture(tex_h, uy).rgb * w.y + texture(tex_h, uz).rgb * w.z;
	vec3 alb; vec3 nor; float rug; float ao; float esp;
	vec3 wn = FRONT_FACING ? v_normal : -v_normal;
	terminar(a * tinte, n, h, COLOR.r, v_mundo, wn, alb, nor, rug, ao, esp);
	ALBEDO = alb; NORMAL_MAP = nor; NORMAL_MAP_DEPTH = relieve * 0.7; ROUGHNESS = rug; METALLIC = metal; SPECULAR = esp; AO = ao; AO_LIGHT_AFFECT = 0.3;
}
