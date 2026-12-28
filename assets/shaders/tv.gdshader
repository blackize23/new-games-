shader_type spatial;
render_mode unshaded;
uniform float encendida = 1.0;
uniform float figura = 0.0; // siluetas que se intuyen entre la nieve
float az(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void fragment() {
	vec2 uv = UV;
	float t = floor(TIME * 24.0);
	float n = az(floor(uv * vec2(210.0, 160.0)) + t);
	float banda = smoothstep(0.05, 0.0, abs(fract(uv.y - TIME * 0.17) - 0.5) - 0.06) * 0.4;
	float s = 0.0;
	for (int i = 0; i < 4; i++) {
		float fi = float(i);
		vec2 c = vec2(0.2 + fi * 0.2 + sin(TIME * 0.6 + fi * 2.0) * 0.03, 0.52 + sin(fi * 5.0) * 0.05);
		vec2 d = (uv - c) * vec2(1.35, 1.0);
		float cab = smoothstep(0.065, 0.05, length(d - vec2(0.02 * sin(TIME + fi), -0.13)));
		float cue = smoothstep(0.02, 0.0, abs(d.x) - 0.075 + d.y * 0.08) * step(-0.07, d.y);
		s = max(s, max(cab, cue));
	}
	float fondo = 0.42 + 0.2 * uv.y;
	float img = mix(n * 0.75, mix(fondo, 0.05, s) * 0.8 + n * 0.32, figura * (0.7 + 0.3 * step(0.3, az(vec2(t, 3.0)))));
	img = img * (0.8 + 0.2 * sin(uv.y * 620.0)) + banda * n;
	vec2 v = uv - 0.5;
	img *= smoothstep(0.62, 0.35, length(v));
	ALBEDO = vec3(0.62, 0.78, 0.95) * img * 1.9 * encendida + vec3(0.012, 0.014, 0.015);
}
