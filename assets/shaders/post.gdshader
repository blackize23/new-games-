shader_type canvas_item;
// Acabado cinematográfico + lo que Joe siente: culpa (visión que se cierra y se dobla), daño, alcohol.
uniform sampler2D pantalla : hint_screen_texture, repeat_disable, filter_linear_mipmap;
uniform float culpa = 0.0;
uniform float dano = 0.0;
uniform float ebrio = 0.0;
uniform float grano = 0.045;
uniform float vineta = 0.42;
uniform float brillo = 1.0;
uniform float mente = 0.0; // 0..1 capítulo de las voces: desatura y vira a verde enfermo
uniform float destello = 0.0;
uniform float quieto = 0.0; // accesibilidad: sin distorsión

float azar(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void fragment() {
	vec2 uv = SCREEN_UV;
	vec2 c = uv - 0.5;
	float r2 = dot(c, c);
	float mov = 1.0 - quieto;
	float latido = pow(max(0.0, sin(TIME * 5.6)), 6.0) * culpa;
	uv += c * (r2 * (0.05 * culpa + 0.03 * ebrio) + latido * 0.004) * mov;
	uv.x += (sin(uv.y * 9.0 + TIME * 1.3) * 0.006 * ebrio + sin(uv.y * 60.0 + TIME * 11.0) * 0.0009 * culpa * culpa) * mov;
	float ab = (0.0009 + 0.0055 * culpa * culpa + 0.004 * ebrio) * (0.3 + r2 * 3.0) * mix(0.35, 1.0, mov);
	vec3 col;
	col.r = texture(pantalla, uv + c * ab * 2.0).r;
	col.g = texture(pantalla, uv).g;
	col.b = texture(pantalla, uv - c * ab * 2.0).b;
	// imagen fantasma cuando las voces mandan
	float f = smoothstep(0.55, 1.0, culpa) * 0.35 * mov + ebrio * 0.3;
	if (f > 0.01) {
		vec2 d = vec2(sin(TIME * 0.9), cos(TIME * 0.7)) * 0.011;
		col = mix(col, max(col, texture(pantalla, uv + d).rgb), f);
	}
	float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
	col = mix(col, vec3(l), 0.42 * culpa + 0.5 * mente);
	// gradación: sombras frías, luces cálidas
	col = mix(col, col * mix(vec3(0.88, 0.98, 1.10), vec3(1.06, 1.0, 0.92), smoothstep(0.02, 0.5, l)), 0.75);
	col = mix(col, col * vec3(0.92, 1.04, 0.94), mente * 0.6);
	float v = smoothstep(0.85, 0.12, sqrt(r2) * (1.0 + 0.28 * culpa + 0.25 * mente + latido * 0.1));
	col *= mix(1.0, v, vineta + 0.38 * culpa);
	float borde = smoothstep(0.12, 0.5, r2);
	col = mix(col, vec3(0.09, 0.006, 0.004), borde * dano * 1.3);
	col = mix(col, vec3(dot(col, vec3(0.333))), dano * 0.4);
	col += (azar(uv * vec2(1920.0, 1080.0) + fract(TIME) * 91.0) - 0.5) * grano * (1.0 - l * 0.6);
	col = col * brillo + destello;
	COLOR = vec4(col, 1.0);
}
