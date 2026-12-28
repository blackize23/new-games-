class_name Salpicadura
extends CPUParticles3D
## Impacto breve: gotas oscuras, nunca festivas.


static func crear(padre: Node, pos: Vector3, dir: Vector3) -> void:
	var p := Salpicadura.new()
	padre.add_child(p)
	p.global_position = pos
	p.one_shot = true
	p.explosiveness = 0.95
	p.amount = 26
	p.lifetime = 0.7
	p.direction = dir + Vector3.UP * 0.4
	p.spread = 38.0
	p.initial_velocity_min = 1.0
	p.initial_velocity_max = 4.2
	p.gravity = Vector3(0, -9.8, 0)
	p.scale_amount_min = 0.5
	p.scale_amount_max = 1.6
	var m := SphereMesh.new()
	m.radius = 0.011
	m.height = 0.03
	m.radial_segments = 5
	m.rings = 3
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.07, 0.008, 0.007)
	mat.roughness = 0.2
	m.material = mat
	p.mesh = m
	p.emitting = true
	p.finished.connect(p.queue_free)
