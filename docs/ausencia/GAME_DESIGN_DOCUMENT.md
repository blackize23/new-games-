# AUSENCIA — The Last Hope · Documento de diseño

T33 Studios · versión 0.1 (demo, capítulo 1) · Fuente: `design/narrative/libro_original.txt`

## 1. Resumen
Terror narrativo en tercera persona. Joe, un padre que falló a todos, saca a su hijo Ray de una casa tapiada en un mundo sin sol. Los **ausentes** no cazan por vista ni por ruido: **sienten la culpa que Joe calla**. Lo que lo hace visible es lo que no dice.

**Por qué este juego y no otro.** El libro lo escribe en tres frases: «*No sienten hambre. Sienten ausencia*», «*El frío se puede soportar. La culpa no*» y «*Ray me abraza. Las voces se callan. Por ahora*». La mecánica distintiva es traducir esas tres frases a reglas.

## 2. Fantasía del jugador
Ser un padre que miente para proteger y descubrir que cada mentira pesa. No es poder: es sostener una mano y tener que soltarla.

## 3. Reglas
### Culpa (0–100)
- Crece sola cuando Joe está lejos de Ray, más si corre o tiene un ausente cerca, y menos si va agachado.
- Fija el **radio** en el que los ausentes lo sienten. Se ve en el mundo: un anillo de ceniza que tiembla en el suelo. En la interfaz, una onda de voz.
- Se oye: susurros, latido y filtrado del sonido. No hay barra numérica.
### La mano
- Coger la mano de Ray calma la culpa y apaga las voces. A cambio, Joe camina despacio y no corre ni ataca.
- En el sótano Ray se queda arriba y **cuenta en voz alta**. Junto a la escalera, donde se le oye, la culpa baja.
### Mentir, decir la verdad o callar
- Preguntas de Ray con tiempo límite. Mentir: +9 culpa y un **poso permanente**. La verdad: −14 y confianza. Callar: +4 y resta confianza.
- El poso sube el suelo de culpa que la mano ya no puede calmar.
### Recuerdos
- Joe se lleva **tres de cinco**: anillo, bufanda, petaca, carta y dibujo. Dejar uno en el suelo atrae a los ausentes 16 s, y **se pierde para siempre**.
- En la demo el resumen final nombra lo que se llevó, lo que dejó abajo y lo que se quedó en casa.
### Ausentes
Vagar → Observar → Seguir → Embestir. Un recuerdo los desvía en cualquiera de esos estados. En el capítulo 1 solo está Tom: no se le puede matar y no sale de su sótano.

## 4. Fórmulas
Valores en `assets/data/equilibrio.json`; pruebas en `tests/unit/`.

| Regla | Fórmula |
|---|---|
| Radio | `lerp(radio_min, radio_max, k²(3 − 2k))`, con `k = culpa / 100` = 1,6 → 15 m |
| Radio agachado | × 0,8 |
| Percepción | `d ≥ r → 0`; si no, `(1 − d/r) · 0,75 + 0,25` |
| Atención | sube `percepción · 0,85 · dureza` por segundo; baja 0,32/s |
| Umbrales | > 0,22 observa; ≥ 1,0 sigue; a < 4,2 m con línea libre embiste |
| Culpa/s suelto | `(0,9 · dureza + 3,2 si corre + 2,6 si hay un ausente a < 3,8 m) · 0,4 si va agachado` |
| Culpa/s con la mano | −5 (+2,6 con ausente cerca) |
| Culpa/s junto a la voz de Ray | −3,5 |
| Suelo de culpa | `min(60, 8 + 9 · mentiras)` |
| Daño | 27 por golpe, 100 de salud, regenera tras 5 s |

**Por qué son así.** Con culpa 24 (inicio del sótano) el radio es de 3,6 m, menos que el ancho de la pieza: se puede pasar. Al apagarse la bombilla se suman 22 y el radio supera los 6 m: ya no, y hay que correr o entregar un recuerdo.

## 5. Capítulo 1, «La luz del sol» (demo)
1. **Cinemática de apertura** (95 s, sincronizada con la música; se puede saltar y volver a ver desde el menú).
2. **Noche.** Cocina: la última lata. Opcionales: whisky, espejo, televisor, retrato, ventana, nevera, Ray.
3. **Sótano con Tom.** «Papá, ¿crees que se pondrá bien?» Primera elección.
4. **La radio.** La cura existe, pero no es para todos. Se acaban las pilas.
5. **Día.** La maleta: tres recuerdos y la linterna. El abrazo.
6. **El sótano, otra vez** (reto principal, aportación nueva). Tom ha roto la reja. Hay que coger tablones y clavos mientras ronda; la bombilla muere y toca huir.
7. **Tapiar la puerta** con Tom al otro lado, y salir. Ray mira su casa por última vez.
8. **Avance de la calle** en tiempo real, título y página final.

## 6. Casos límite
- Morir devuelve al último punto de control y no repite la despedida de la escalera.
- Sin recuerdos aún se puede escapar corriendo: Tom no pisa la escalera.
- Un ausente absorto con un recuerdo no bloquea el paso.
- Partida guardada corrupta o de otra versión: se ignora sin romper el juego.
- Una elección nunca se salta sola: el salto de cinemática se detiene en ella.

## 7. Dependencias
Culpa → audio (`mente.gd`), IA (`infectado.gd`), interfaz (`onda.gd`) y sombreador del suelo. Decisiones → página final. Ver `TECHNICAL_ARCHITECTURE.md`.

## 8. Ajustes de equilibrio
Todo en `equilibrio.json`. La dificultad (Relato 0,65 · Superviviente 1 · Sin esperanza 1,35) fija `dureza`. Los más sensibles: `radio_max`, `culpa_cerca`, `inf_atencion_sube`, `recuerdo_duracion`.

## 9. Criterios de aceptación de la demo
- [x] Se completa de la noche a la página final con las tres respuestas (robot, `tools/pruebas.sh`).
- [x] Cruzar el sótano sin cuidado conduce a la muerte; con cuidado o entregando un recuerdo se supera (robot «torpe» frente a robot normal).
- [x] Todo texto mostrado existe en el fichero de idioma (prueba unitaria).
- [ ] Una persona ajena al desarrollo entiende la culpa sin explicación. **Pendiente: nadie ha jugado aún la demo a mano.**
