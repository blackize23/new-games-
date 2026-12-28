# AUSENCIA · Dirección de arte

**Idea.** Una página de un libro leída a oscuras. La luz siempre viene de algo pequeño que se está acabando: una bombilla, unas pilas, una rendija.

## Paleta
| Uso | Color |
|---|---|
| Exterior y rendijas | azul ceniza |
| Interior habitado | bombilla sucia, ámbar |
| Ray, brasas, foco del menú | ocre / brasa `#EE9E4D` |
| La voz | óxido `#B9493C` |
| Texto | tinta hueso |

Regla: si algo es cálido, importa.

## Luz y cámara
- Una fuente motivada por espacio, relleno muy bajo y niebla volumétrica leve. Curva AgX, grano y viñeta (el grano se puede apagar).
- En juego: sobre el hombro, 60° de campo, más cerca en interiores y más baja con la mano cogida.
- En cinemática: bandas, 32–52°, movimiento lento con respiración de mano.

## Interfaz
EB Garamond para la historia, Courier Prime para lo impreso. Sin marcos ni iconos de plantilla: una línea ámbar marca el foco. Los objetivos aparecen y se borran.

## Logotipo
AUS**E**NCIA: la **E** es la que falta y se deshace en ceniza. Es también el icono del programa. El ident de T33 usa la misma familia y la misma ceniza.

## Superficies
Texturas propias generadas por código (`tools/textures/`). El desgaste se añade en el sombreador `assets/shaders/objeto.gdshader`, con oclusión guardada en los vértices.

## Personajes
Anatomía y morphs base de MakeHuman (CC0), con ropa, pelo, materiales y proporciones montados en `tools/blender/personajes.py`. Estilo realista con detalle medio.

**Límite honesto.** Las caras y la tela no alcanzan el nivel de un gran estudio: sin escaneos, sin simulación de ropa y con expresiones de siete morphs.
