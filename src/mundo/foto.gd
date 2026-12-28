class_name Foto
## La fotografía doblada. Cambia: 1 normal · 2 Elisabeth te mira · 3 Ray no sonríe · 4 falta alguien.


static func textura(n: int) -> Texture2D:
	var r := "res://assets/art/ui/foto_%d.png" % n
	return load(r) if ResourceLoader.exists(r) else null


static func material(n: int) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = textura(n)
	m.albedo_color = Color(0.8, 0.78, 0.74)
	m.roughness = 0.35
	return m
