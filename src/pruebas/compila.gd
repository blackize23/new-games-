extends Node
## Carga todos los scripts del proyecto para sacar a la luz errores de compilación.


func _ready() -> void:
	var n := 0
	var malos := 0
	var pila := ["res://src/"]
	while not pila.is_empty():
		var d: String = pila.pop_back()
		for s in DirAccess.get_directories_at(d):
			pila.append(d + s + "/")
		for f in DirAccess.get_files_at(d):
			if f.ends_with(".gd"):
				n += 1
				var g := load(d + f) as GDScript
				if g == null or not g.can_instantiate():
					malos += 1
					print("MAL res://", d + f)
	print("COMPILADOS %d, con error %d" % [n, malos])
	get_tree().quit(1 if malos else 0)
