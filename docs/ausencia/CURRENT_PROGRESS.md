# AUSENCIA · Estado actual

**Demo del capítulo 1, versión 0.1.0.** Capítulos 2 y 3 aparcados por decisión del autor.

## Los 20 puntos del encargo
| # | Punto | Estado |
|---|---|---|
| 1–3 | Ident T33, logotipo, menú animado y funcional | Hecho; menú probado con teclas reales |
| 4 | Banda sonora original | Integrada; **sin escuchar por una persona** |
| 5 | Cinemática de apertura (95 s) | Hecha; se salta y se vuelve a ver |
| 6–7 | Protagonista y escenario explorable | Joe y la casa: seis estancias y sótano doble |
| 8–9 | Movimiento, cámara y animaciones | Hecho |
| 10–11 | Mecánica principal y distintiva | Sigilo; culpa, mano, mentiras y recuerdos |
| 12–13 | Interacciones y objetivo narrativo | Hecho |
| 14 | Reto | El sótano con Tom |
| 15 | Momento cinematográfico | La puerta tapiada y la salida |
| 16 | Diseño de sonido | Integrado; **provisional** |
| 17–18 | Pausa, guardado y carga | Probado con teclas reales |
| 19 | Controles y gráficos | Hecho. Mando **sin probar** |
| 20 | Final que deja con ganas | Avance de la calle y página final |

## Pruebas ejecutadas
| Prueba | Resultado |
|---|---|
| `tools/comprueba.sh` | 49 guiones, 0 errores |
| Unitarias | 16 de 16 |
| Capítulo 1 completo, automático | 3 de 3 respuestas llegan a la página final |
| Sótano con 9 semillas distintas (6 antes y 3 después del último arreglo) | 9 de 9 superadas |
| `tools/menus.sh` | Los 24 pasos responden |
| Exportación | Windows, macOS y Linux sin errores; **solo se ha ejecutado la de Linux** |

Capturas y registro en `production/qa/evidence/capitulo-1/`.

## Tráiler (100 s)
Se rueda con el propio juego: no hay vídeo generado ni voces sintéticas.

- Tomas: `src/pruebas/trailer.gd`, con `tools/trailer/rueda.sh <toma> <carpeta>` (24 fps, 1280×536).
- Sonido: `tools/trailer/sonido.py` mezcla la música y los efectos del juego.
- Montaje: `tools/trailer/monta.py <tomas> <mezcla> <salida>` (1080p).
- Incluye escenas del capítulo 2, que está en desarrollo; el rótulo final lo dice.

## Autoevaluación (1–10)
Comparada con un gran estudio, no con un prototipo. Es mi valoración a partir de las capturas y las pruebas.

| Área | Nota | Por qué |
|---|---|---|
| Historia y tono | 8 | Fiel al libro; los añadidos nacen de sus frases |
| Mecánica distintiva | 7 | Funciona y es legible; falta verla en manos de alguien |
| Dirección de arte y luz | 7 | Portada, cocina y salida son sólidas; algunos pasillos quedan oscuros |
| Interfaz | 8 | Propia y coherente |
| Cinemáticas | 7 | Buenos planos; manos algo rígidas |
| Personajes | 5 | Correctos a media distancia; de cerca se nota la falta de escaneo y de tela |
| Animación | 6 | Captura real con ajuste de pies y manos; faltan transiciones y dedos |
| Audio | sin nota | Nadie lo ha escuchado |
| Rendimiento | sin nota | Sin tarjeta gráfica donde medirlo |
| Estabilidad | 7 | Partidas automáticas completas; falta juego humano |
