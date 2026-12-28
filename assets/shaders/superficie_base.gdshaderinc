// Shader maestro del mundo: PBR + suciedad + ceniza depositada + charcos + anillo de culpa.
uniform sampler2D tex_a : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_h : hint_default_white, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_manchas : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D tex_ceniza : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D tex_ceniza_n : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float escala = 0.5;
uniform vec3 tinte : source_color = vec3(1.0);
uniform float relieve = 1.0;
uniform float suciedad = 0.35;
uniform float ceniza = 0.0;
uniform float charcos = 0.0;
uniform float rugosidad = 1.0;
uniform float metal = 0.0;
uniform float especular = 0.4;
global uniform vec3 culpa_pos;
global uniform float culpa_radio;
global uniform float culpa_ver;

varying vec3 v_mundo;
varying vec3 v_normal;

void terminar(vec3 a, vec3 nmap, vec3 h, float ao_v, vec3 wp, vec3 wn, out vec3 alb, out vec3 nor, out float rug, out float ao, out float esp) {
	vec3 m = texture(tex_manchas, (abs(wn.y) > 0.6 ? wp.xz : vec2(wp.x + wp.z, -wp.y)) * 0.13).rgb;
	vec3 m2 = texture(tex_manchas, (abs(wn.y) > 0.6 ? wp.zx : vec2(wp.x + wp.z, -wp.y)) * 0.041 + 0.37).rgb;
	float mugre = clamp(smoothstep(0.35, 0.85, m.r * 0.6 + m2.r * 0.5) * suciedad * 1.5, 0.0, 0.85);
	if (abs(wn.y) < 0.6) { mugre = clamp(mugre + smoothstep(0.55, 0.95, m.g) * suciedad * 0.8, 0.0, 0.9); }
	mugre = max(mugre, (1.0 - ao_v) * 0.75);
	a = mix(a, a * vec3(0.36, 0.33, 0.29), mugre);
	rug = clamp(h.g * rugosidad + mugre * 0.18, 0.03, 1.0);
	ao = h.r * mix(0.45, 1.0, ao_v);
	esp = especular;
	// charcos: solo en suelos
	if (charcos > 0.001 && wn.y > 0.7) {
		float agua = smoothstep(1.0 - charcos, 1.0 - charcos + 0.09, m2.r * 0.75 + m.b * 0.25 + (0.5 - h.b) * 0.22);
		float humedo = smoothstep(1.0 - charcos - 0.22, 1.0 - charcos + 0.05, m2.r * 0.75 + m.b * 0.25);
		a *= mix(1.0, 0.5, humedo);
		rug = mix(mix(rug, rug * 0.55, humedo), 0.05, agua);
		nmap = mix(nmap, vec3(0.5, 0.5, 1.0), agua * 0.97);
		a = mix(a, a * 0.5, agua);
		esp = mix(esp, 0.6, agua);
	}
	if (ceniza > 0.001) {
		float k = smoothstep(0.62, 0.92, wn.y + (m.b - 0.5) * 0.5 + (h.b - 0.5) * 0.35) * smoothstep(1.0 - ceniza, 1.0 - ceniza + 0.35, m.r * 0.55 + m2.b * 0.3 + 0.28 - h.b * 0.12);
		a = mix(a, texture(tex_ceniza, wp.xz * 0.6).rgb * 0.8, k);
		nmap = mix(nmap, texture(tex_ceniza_n, wp.xz * 0.6).rgb, k * 0.9);
		rug = mix(rug, 0.97, k);
		esp = mix(esp, 0.15, k);
	}
	// La ceniza tiembla en el borde de lo que Joe calla.
	if (culpa_ver > 0.001 && wn.y > 0.6) {
		float d = distance(wp.xz, culpa_pos.xz);
		float n = texture(tex_manchas, wp.xz * 0.9 + vec2(sin(TIME * 7.0), cos(TIME * 6.1)) * 0.012).b;
		float borde = exp(-pow((d - culpa_radio + (n - 0.5) * 0.5) / 0.16, 2.0));
		float ondas = exp(-max(culpa_radio - d, 0.0) * 0.7) * step(d, culpa_radio) * (0.5 + 0.5 * sin(d * 16.0 - TIME * 9.0));
		float k = (borde * 0.9 + ondas * 0.22) * culpa_ver * smoothstep(3.0, 1.0, abs(wp.y - culpa_pos.y)) * smoothstep(0.3, 0.7, n + 0.15);
		a = mix(a, vec3(0.62, 0.64, 0.67), clamp(k, 0.0, 0.8));
		nmap.xy += (n - 0.5) * k * 0.7;
	}
	alb = a;
	nor = nmap;
}
