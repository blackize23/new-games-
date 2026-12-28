extends Node
## Ejecuta todas las pruebas de tests/unit. Código de salida 1 si alguna falla.


func _ready() -> void:
	await get_tree().process_frame
	var bien := 0
	var mal := 0
	var pila := ["res://tests/unit/"]
	while not pila.is_empty():
		var d: String = pila.pop_back()
		for s in DirAccess.get_directories_at(d):
			pila.append(d + s + "/")
		for f in DirAccess.get_files_at(d):
			if f.begins_with("test_") and f.ends_with(".gd"):
				var p: PruebaBase = (load(d + f) as GDScript).new()
				var r := p.ejecutar()
				bien += r[0]
				mal += r[1]
				print("%-28s %d bien, %d mal" % [f, r[0], r[1]])
				for x in p.fallos:
					print("   ✗ ", x)
	print("TOTAL %d bien, %d mal" % [bien, mal])
	get_tree().quit(1 if mal else 0)
