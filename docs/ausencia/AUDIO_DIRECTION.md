# AUSENCIA — The Last Hope · Dirección de audio

T33 Studios · Documento vivo · Fuente narrativa: `design/narrative/libro_original.txt`

> **Cómo leer este documento.** Lo que figura como *medido* sale de `tools/audio/analyze.py` y `check_motif.py`.
> **Nadie ha escuchado aún estos archivos con oídos humanos**: se compusieron por código y se verificaron con
> medidas y espectrogramas. Antes de darlos por buenos hace falta una escucha crítica (lista al final).

## 1. La idea: el silencio es alivio, el sonido es culpa

Los infectados no cazan por ruido: sienten la **ausencia**, y siguen la culpa de Joe. Por eso el audio funciona al revés que en el género:

- Cuando Joe suelta a Ray, el mundo **se llena** (susurros, metal, corazón). Cuando le coge la mano, **se vacía**. El alivio del jugador es un fundido a casi nada.
- Lo que falta suena más que lo que hay. El tema de Elisabeth es una frase a la que siempre le falta la última nota.
- Sin bombo de acción, sin metales heroicos, sin sustos gratuitos. El peligro es un corazón y una cuerda grave que insiste.

## 2. El motivo de Elisabeth

3/4, negra ≈ 60, en órbita de Re menor / Fa mayor.

```
Compás   1                2             3        4
         La4  .  Do5 Fa5 | Mi5  -  Do5 | Sol4 - - | (Fa4)   <- AUSENTE
Pulsos   1½      ½   1     2       1     3          silencio
Grado    3       5   8     7       5     2          (1)
Interv.     +3m   +4J   -2m    -3M    -4J      (-2M)
MIDI     69      72  77    76      72    67         (65)
```

- Sube como una pregunta y se queda en el segundo grado: el oído *exige* el Fa. En el compás 4 el acompañamiento también se retira; el hueco está escrito.
- **Respuesta** (segunda frase): La Do **La5** | Sol Mi | Re Do | Sol… Alcanza más alto y vuelve a quedarse en Sol.
- **Regla de la obra.** Ninguna aparición del motivo llega a su séptima nota y el acorde de Fa mayor en estado fundamental no aparece, salvo en `mus_abrazo` (**47,3 s**). En los créditos vuelve a faltar.
- **Sol** es la nota suspendida. Es también el pitido del monitor del hospital (Sol5, 784 Hz), la resonancia de `recuerdo_dejar` y el pitido plano de `stg_derrota`.

### Transformaciones

| Tema | Qué hace con el motivo | Dónde |
|---|---|---|
| **Elisabeth** | Motivo literal, piano con fieltro | menú, intro, hospital, créditos |
| **Ray** | Mismos intervalos una octava arriba en caja de música rota: cada púa tiene su desafinación fija (σ ≈ 17 cents, conjunto −14), tropieza y se queda sin cuerda. En `mus_abrazo` **está afinada** | menú (coda), casa, créditos, `radio_muere`, `ui_guardar` |
| **Joe** | El suspiro Fa–Mi (semitono descendente) aislado y obsesivo, chelo grave; en las secciones B busca La mayor y se queda en Do♯ | menú B, tensión, créditos |
| **Voces / infectados** | Motivo al revés, estirado en niebla y duplicado a un semitono | `mus_voces`, `mus_calle_base` (niebla) |

## 3. Paleta

| Personaje / fuerza | Timbre | Nunca |
|---|---|---|
| Elisabeth | Piano con fieltro, muy cerca; mecánica audible | Piano de concierto brillante |
| Joe | Violonchelo solo, registro grave, vibrato tardío, portamento, ruido de arco | Virtuosismo |
| Ray | Caja de música / piano de juguete, madera | Ternura edulcorada |
| Tom | Golpes en la puerta, cerrojo, casi-respiración en `amb_sotano` | Música propia: Tom es sonido |
| Culpa / voces | Metal frotado, susurro sin tono, subgraves, racimos Re–Mi♭ | Sintetizador reconocible |
| Infectados | Garganta seca, chasquidos, exhalación triste | Rugidos |
| Peligro | Latido, parche grave, hierro, cuerda en ostinato cromático (Re Re Mi♭ Re Fa Mi Mi♭ Re) | Percusión épica |

## 4. Sistema adaptativo (propuesta para integración)

Variable maestra: **`culpa` 0–1**. Mano cogida la hace caer; soledad, recuerdos y eventos de guion la suben.

| Elemento | Comportamiento |
|---|---|
| `mus_calle_base` | Siempre activa en la calle |
| `mus_calle_tension` | Volumen −60 → 0 dB entre `culpa` 0,25 y 0,6 (fundido 3–4 s) |
| `mus_calle_peligro` | Entra con infectado alertado; subida 1,5 s, bajada 6 s |
| `mus_persecucion` | Sustituye las tres capas (fundido 0,4 s, precedida de `stg_descubierto`) |
| `amb_voces_1` | Entra desde `culpa` 0,3 |
| `amb_voces_2` | Entra desde `culpa` 0,65; por encima de 0,8, filtro paso bajo del mundo a ~1,2 kHz |
| `amb_latido` | Desde 0,5; `pitch_scale` 1,0–1,6 |
| `voz_01`–`voz_12` | Una cada 12–25 s con `culpa` > 0,5, nunca dos seguidas iguales |
| **Coger la mano** | `mano_coger`; voces, latido y tensión a −60 dB en 1,2 s. Dejar ~2 s solo con el ambiente antes de devolver música. Es el gesto sonoro del juego: no taparlo |
| **Soltar** | `mano_soltar`; las voces vuelven en 5–8 s, primero `voces_1` |

Las tres capas de calle miden **2 822 400 muestras exactas** cada una. Deben arrancar en el mismo instante (`AudioStreamSynchronized`) y cambiar solo de volumen. Sumadas a 0 dB: −15,7 LUFS, pico −2,1 dBFS.

**Importación en Godot.** El OGG no lleva marca de bucle: activar `loop` en los archivos con «sí» en la tabla (o `stream.loop = true`), con `loop_offset = 0`. Las `voz_*` son **estéreo** (doblaje alrededor de la cabeza): reproducir con `AudioStreamPlayer`, no 3D. Los SFX son mono y secos: la reverberación la pone el bus del espacio.

### Puntos de sincronía

| Pieza | Momento |
|---|---|
| `mus_intro` | 2,0 s primera nota · 27 s motivo entero · 30 s chelo · 54 s latido y marea · **72,0 s golpe de título** · 86,0 s corte · 94,6 s silencio |
| `mus_elisabeth` | 3 s motivo · 26,6 s chelo · 50 s cima · **65,9 s último Sol** · silencio |
| `mus_abrazo` | 12 s motivo · 38 s todos · **47,3 s la nota que faltaba** · 59,6 s eco en piano y caja |
| `mus_creditos` | 69,6 s tutti · 103 s caja sola · 113 s último Sol, el mecanismo se para |

## 5. Buses y niveles

| Bus | Contenido | Nivel inicial | Notas |
|---|---|---:|---|
| `Music` | música, stingers | −6 dB | Reducción de 4 dB cuando habla alguien |
| `Ambience` | ambientes | 0 dB | Ya entregados a −28 / −31 LUFS |
| `Mind` | `amb_voces_*`, `voz_*`, latido, `mus_voces` | −2 dB | Sin reverberación de sala: está dentro de la cabeza |
| `SFX` | pasos, objetos, combate | −6 dB | Envío a reverb por zona: casa 0,4 s · tienda 0,7 s · edificio 2,3 s · sótano 1,9 s · calle eco largo muy bajo |
| `Voice` | diálogo, radio, TV | −3 dB | Prioridad máxima |
| `UI` | interfaz | −4 dB | |
| `Master` | | 0 dB | Limitador −1 dBTP; objetivo de juego ≈ −20 LUFS integrados |

Pasos: volumen ±2 dB y tono ±4 % por disparo, sin repetir la variación anterior. Joe a −10 dB respecto al pico; Ray, mismos archivos con tono +18 % y −6 dB más.

## 6. Estado de los assets

- **Final**: apto para publicar tras la escucha crítica; sin sustitución prevista.
- **Maqueta apta**: composición terminada; interpretación por instrumentos muestreados. Puede publicarse; se recomienda regrabar.
- **Provisional**: sustituir por actores.

### Música

| Archivo | Dur. (s) | Bucle | LUFS | Pico dBFS | Estado | Descripción |
|---|---:|:-:|---:|---:|---|---|
| `mus_abrazo.ogg` | 70.00 | — | -18.0 | -2.5 | Maqueta apta | El abrazo. Todo se resuelve: la caja afina y suena, por única vez, la nota que falta (Fa) |
| `mus_calle_base.ogg` | 64.00 | sí | -21.0 | -6.9 | Maqueta apta | Calle, capa 1: desolación. Metal lejano y el motivo aumentado, sin pulso |
| `mus_calle_peligro.ogg` | 64.00 | sí | -19.0 | -4.8 | Maqueta apta | Calle, capa 3: corazón, parche grave y cuerda en ostinato cromático |
| `mus_calle_tension.ogg` | 64.00 | sí | -22.0 | -7.9 | Maqueta apta | Calle, capa 2: pulso apagado, metal frotado en semitono, el suspiro Fa-Mi |
| `mus_casa.ogg` | 80.00 | sí | -22.0 | -3.4 | Maqueta apta | La casa: notas de fieltro muy separadas, un resto de calor, la caja de música en otra habitación |
| `mus_creditos.ogg` | 120.00 | — | -18.0 | -2.7 | Maqueta apta | Créditos. Los tres temas se encuentran; la caja se queda sin cuerda antes de la última nota |
| `mus_elisabeth.ogg` | 75.00 | — | -18.0 | -3.0 | Maqueta apta | Hospital. Piano y violonchelo; el monitor en Sol; la frase se queda sin su última nota |
| `mus_intro.ogg` | 95.00 | — | -18.0 | -1.4 | Maqueta apta | Cinemática de apertura (95 s): una nota, el motivo a medias, gran marea contenida 72-86 s, vacío |
| `mus_logo.ogg` | 6.00 | — | -19.0 | -6.5 | Maqueta apta | Ident de T33 Studios: un golpe de metal grave y una respiración |
| `mus_menu.ogg` | 120.00 | sí | -18.0 | -3.5 | Maqueta apta | Tema principal. Piano con fieltro, violonchelo y una caja de música que no termina la frase |
| `mus_persecucion.ogg` | 40.00 | sí | -16.6 | -2.1 | Maqueta apta | Persecución: 3/4 a 144, corazón y hierro, aliento cortado; el motivo gritado por encima |
| `mus_voces.ogg` | 70.00 | sí | -19.0 | -5.1 | Provisional | Voces que no existen: el motivo al revés, paredes que se acercan, un sótano que respira |
| `stg_derrota.ogg` | 7.00 | — | -18.0 | -5.3 | Maqueta apta | Derrota: el motivo cae y la cinta se frena; queda un pitido plano en Sol |
| `stg_descubierto.ogg` | 2.00 | — | -14.5 | -1.7 | Maqueta apta | Te sienten: hierro, racimo y aire aspirado |
| `stg_revelacion.ogg` | 6.00 | — | -18.0 | -4.9 | Maqueta apta | Lo que no encaja en la foto: marea invertida que se detiene en un semitono |
| `stg_titulo.ogg` | 8.00 | — | -17.0 | -5.3 | Maqueta apta | Título: metal grave y Fa-Mi-Do-Sol en la cuerda; la última nota no llega |

### Ambientes

| Archivo | Dur. (s) | Bucle | LUFS | Pico dBFS | Estado | Descripción |
|---|---:|:-:|---:|---:|---|---|
| `amb_calle.ogg` | 45.00 | sí | -28.0 | -9.5 | **Final** | Ciudad muerta: viento con ceniza, chapa suelta, un gemido de estructura muy lejos |
| `amb_casa.ogg` | 40.00 | sí | -31.1 | -18.4 | **Final** | La casa: aire quieto, madera que se asienta, viento al otro lado de la pared |
| `amb_edificio.ogg` | 44.00 | sí | -29.0 | -13.2 | **Final** | Edificio medio derrumbado: polvo que cae, ferralla que cruje, el hueco de la escalera sopla |
| `amb_hospital.ogg` | 32.00 | sí | -29.0 | -14.1 | **Final** | Habitación de Elisabeth: ventilación y un monitor lento en Sol5, la nota suspendida del motivo |
| `amb_latido.ogg` | 20.00 | sí | -26.0 | -6.6 | **Final** | Latido lento, uno por segundo, oído desde dentro del pecho |
| `amb_radio_estatica.ogg` | 24.00 | sí | -28.3 | -17.6 | **Final** | Dial entre emisoras: soplo, crepitar, un heterodino que casi es melodía |
| `amb_resp_joe.ogg` | 28.00 | sí | -30.2 | -15.8 | Provisional | Joe respira: contenido, nervioso |
| `amb_resp_joe_agitada.ogg` | 20.00 | sí | -26.2 | -11.5 | Provisional | Joe sin aliento tras correr o golpear |
| `amb_resp_ray.ogg` | 24.00 | sí | -31.2 | -18.3 | Provisional | Ray asustado: respiración pequeña, a saltos, un sollozo que no sale |
| `amb_sotano.ogg` | 40.00 | sí | -29.0 | -15.6 | **Final** | El sótano: presión grave, tuberías que gotean, algo respira detrás de la puerta |
| `amb_tienda.ogg` | 36.00 | sí | -29.0 | -16.5 | **Final** | Tienda saqueada: el viento entra por el escaparate roto, un rótulo chirría, plástico |
| `amb_tv_estatica.ogg` | 20.00 | sí | -28.2 | -19.3 | **Final** | Televisor sin emisión: nieve, zumbido de red, barrido |
| `amb_voces_1.ogg` | 36.00 | sí | -30.2 | -12.8 | Provisional | Culpa leve: susurros dispersos, ininteligibles, que rodean la cabeza |
| `amb_voces_2.ogg` | 32.00 | sí | -24.2 | -10.5 | Provisional | Culpa aguda: enjambre de susurros agresivos, consonantes, casi tu nombre |

### Voces

| Archivo | Dur. (s) | Bucle | LUFS | Pico dBFS | Estado | Descripción |
|---|---:|:-:|---:|---:|---|---|
| `radio_boletin.wav` | 25.89 | — | -23.0 | -4.0 | Provisional | Boletín automático de emergencia por radio AM; la señal muere con las pilas |
| `radio_eco.wav` | 6.95 | — | -25.0 | -7.0 | Provisional | La radio recordada: lejana, dentro de la cabeza de Joe |
| `tv_noticias.wav` | 12.62 | — | -21.3 | -8.0 | Provisional | Murmullo de telediario tras la pared |
| `voz_01.wav` | 2.98 | — | -20.3 | -6.0 | Provisional | Susurro interior: «Siempre fuiste débil, Joe.» |
| `voz_02.wav` | 3.04 | — | -22.4 | -6.0 | Provisional | Susurro interior: «¿Y Tom? ¿También fue por él?» |
| `voz_03.wav` | 2.70 | — | -18.9 | -6.0 | Provisional | Susurro interior: «Te gusta el silencio ahora.» |
| `voz_04.wav` | 3.59 | — | -22.7 | -6.0 | Provisional | Susurro interior: «Cuando todo se cae, tú te escondes.» |
| `voz_05.wav` | 3.46 | — | -22.2 | -6.0 | Provisional | Susurro interior: «Tú cerraste. Tú giraste la llave.» |
| `voz_06.wav` | 2.07 | — | -20.0 | -6.0 | Provisional | Susurro interior: «Ella soltó tu mano.» |
| `voz_07.wav` | 1.81 | — | -21.4 | -6.0 | Provisional | Susurro interior: «Llegaste borracho.» |
| `voz_08.wav` | 3.54 | — | -21.2 | -6.0 | Provisional | Susurro interior: «¿Me matarás? Ya lo intentaste.» |
| `voz_09.wav` | 1.90 | — | -18.8 | -6.0 | Provisional | Susurro interior: «No estuviste ahí.» |
| `voz_10.wav` | 0.90 | — | -21.0 | -6.0 | Provisional | Susurro interior: «Joe...» |
| `voz_11.wav` | 1.95 | — | -20.4 | -6.0 | Provisional | Susurro interior: «No mires atrás.» |
| `voz_12.wav` | 1.43 | — | -18.6 | -6.0 | Provisional | Susurro interior: «Mentiroso.» |

### Efectos

| Archivo | Dur. (s) | Bucle | LUFS | Pico dBFS | Estado | Descripción |
|---|---:|:-:|---:|---:|---|---|
| `botella_beber.wav` | 2.28 | — | -23.8 | -7.0 | **Final** | Joe bebe: dos tragos, el cristal suena vacío |
| `botella_dejar.wav` | 0.55 | — | -26.4 | -5.0 | **Final** | La botella vuelve a la mesa |
| `botella_rompe.wav` | 1.87 | — | -18.9 | -3.0 | **Final** | La botella se rompe contra el suelo |
| `cerrojo.wav` | 0.84 | — | -24.2 | -4.0 | **Final** | La llave gira: el gesto que Joe no olvida |
| `corazon_1.wav` | 0.54 | — | -24.7 | -4.0 | **Final** | Un latido (lub-dub) |
| `cremallera.wav` | 0.97 | — | -22.2 | -7.0 | **Final** | Cremallera de la mochila de Ray |
| `cristal_rompe.wav` | 3.03 | — | -16.3 | -3.0 | **Final** | Escaparate que revienta y cae |
| `foto_papel.wav` | 0.89 | — | -28.6 | -9.0 | **Final** | La foto doblada se abre |
| `golpe_joe_1.wav` | 0.75 | — | -23.0 | -3.0 | Provisional | Joe recibe un golpe: impacto en el cuerpo y aire que se escapa |
| `golpe_joe_2.wav` | 0.80 | — | -21.3 | -3.0 | Provisional | Joe recibe un golpe: impacto en el cuerpo y aire que se escapa |
| `golpe_joe_3.wav` | 0.80 | — | -21.9 | -3.0 | Provisional | Joe recibe un golpe: impacto en el cuerpo y aire que se escapa |
| `hierro_aire_1.wav` | 0.42 | — | -18.8 | -3.0 | **Final** | Barra de hierro cortando el aire; pesada |
| `hierro_aire_2.wav` | 0.51 | — | -19.4 | -3.0 | **Final** | Barra de hierro cortando el aire; pesada |
| `hierro_aire_3.wav` | 0.53 | — | -17.2 | -3.0 | **Final** | Barra de hierro cortando el aire; pesada |
| `hierro_carne_1.wav` | 0.52 | — | -20.9 | -3.0 | **Final** | Hierro contra cuerpo: golpe sordo, húmedo, hueso |
| `hierro_carne_2.wav` | 0.55 | — | -21.1 | -3.0 | **Final** | Hierro contra cuerpo: golpe sordo, húmedo, hueso |
| `hierro_carne_3.wav` | 0.54 | — | -21.2 | -3.0 | **Final** | Hierro contra cuerpo: golpe sordo, húmedo, hueso |
| `hierro_carne_4.wav` | 0.56 | — | -22.9 | -3.0 | **Final** | Hierro contra cuerpo: golpe sordo, húmedo, hueso |
| `hierro_pared_1.wav` | 1.53 | — | -23.9 | -3.0 | **Final** | La barra falla y golpea hormigón: vibra en las manos |
| `hierro_pared_2.wav` | 1.56 | — | -22.1 | -3.0 | **Final** | La barra falla y golpea hormigón: vibra en las manos |
| `inf_alerta_1.wav` | 1.59 | — | -23.4 | -4.0 | Provisional | El infectado siente la ausencia: aspira de golpe, la cabeza se ladea |
| `inf_alerta_2.wav` | 1.69 | — | -23.5 | -4.0 | Provisional | El infectado siente la ausencia: aspira de golpe, la cabeza se ladea |
| `inf_alerta_3.wav` | 1.77 | — | -21.8 | -4.0 | Provisional | El infectado siente la ausencia: aspira de golpe, la cabeza se ladea |
| `inf_arrastre_1.wav` | 1.04 | — | -21.4 | -7.0 | **Final** | Pierna arrastrada sobre asfalto y ceniza |
| `inf_arrastre_2.wav` | 1.06 | — | -23.4 | -7.0 | **Final** | Pierna arrastrada sobre asfalto y ceniza |
| `inf_arrastre_3.wav` | 0.95 | — | -23.6 | -7.0 | **Final** | Pierna arrastrada sobre asfalto y ceniza |
| `inf_ataque_1.wav` | 1.10 | — | -17.3 | -3.0 | Provisional | Ataque: aire y voz rota, desesperación más que furia |
| `inf_ataque_2.wav` | 1.22 | — | -19.3 | -3.0 | Provisional | Ataque: aire y voz rota, desesperación más que furia |
| `inf_ataque_3.wav` | 1.32 | — | -18.7 | -3.0 | Provisional | Ataque: aire y voz rota, desesperación más que furia |
| `inf_idle_1.wav` | 2.47 | — | -21.2 | -6.0 | Provisional | Infectado en reposo: garganta seca, chasquido, una exhalación triste |
| `inf_idle_2.wav` | 2.19 | — | -23.0 | -6.0 | Provisional | Infectado en reposo: garganta seca, chasquido, una exhalación triste |
| `inf_idle_3.wav` | 2.85 | — | -24.8 | -6.0 | Provisional | Infectado en reposo: garganta seca, chasquido, una exhalación triste |
| `inf_idle_4.wav` | 1.96 | — | -22.1 | -6.0 | Provisional | Infectado en reposo: garganta seca, chasquido, una exhalación triste |
| `inf_idle_5.wav` | 2.66 | — | -22.3 | -6.0 | Provisional | Infectado en reposo: garganta seca, chasquido, una exhalación triste |
| `inf_muerte_1.wav` | 2.60 | — | -21.7 | -4.0 | Provisional | El infectado se apaga: una exhalación que casi es alivio |
| `inf_muerte_2.wav` | 2.80 | — | -19.8 | -4.0 | Provisional | El infectado se apaga: una exhalación que casi es alivio |
| `linterna_click.wav` | 0.14 | — | -31.7 | -9.0 | **Final** | Interruptor de la linterna |
| `mano_coger.wav` | 1.06 | — | -26.5 | -8.0 | **Final** | La mano de Ray en la de Joe: piel, tela, un calor grave (alivio) |
| `mano_soltar.wav` | 0.73 | — | -26.0 | -10.0 | **Final** | La mano se suelta: roce que se aleja y un vacío leve |
| `martillo_1.wav` | 0.43 | — | -17.3 | -3.0 | **Final** | Martillo sobre clavo y tablón |
| `martillo_2.wav` | 0.40 | — | -18.5 | -3.0 | **Final** | Martillo sobre clavo y tablón |
| `martillo_3.wav` | 0.41 | — | -17.4 | -3.0 | **Final** | Martillo sobre clavo y tablón |
| `objeto_coger.wav` | 0.47 | — | -28.3 | -8.0 | **Final** | Joe recoge un objeto |
| `paso_asfalto_1.wav` | 0.32 | — | -24.9 | -3.0 | **Final** | Suela sobre asfalto con arenilla |
| `paso_asfalto_2.wav` | 0.29 | — | -27.4 | -3.0 | **Final** | Suela sobre asfalto con arenilla |
| `paso_asfalto_3.wav` | 0.30 | — | -27.8 | -3.0 | **Final** | Suela sobre asfalto con arenilla |
| `paso_asfalto_4.wav` | 0.30 | — | -29.0 | -3.0 | **Final** | Suela sobre asfalto con arenilla |
| `paso_asfalto_5.wav` | 0.29 | — | -27.3 | -3.0 | **Final** | Suela sobre asfalto con arenilla |
| `paso_baldosa_1.wav` | 0.26 | — | -23.0 | -3.0 | **Final** | Paso sobre baldosa de hospital: seco, duro, con aire |
| `paso_baldosa_2.wav` | 0.29 | — | -27.1 | -3.0 | **Final** | Paso sobre baldosa de hospital: seco, duro, con aire |
| `paso_baldosa_3.wav` | 0.27 | — | -27.2 | -3.0 | **Final** | Paso sobre baldosa de hospital: seco, duro, con aire |
| `paso_baldosa_4.wav` | 0.28 | — | -25.8 | -3.0 | **Final** | Paso sobre baldosa de hospital: seco, duro, con aire |
| `paso_baldosa_5.wav` | 0.27 | — | -24.4 | -3.0 | **Final** | Paso sobre baldosa de hospital: seco, duro, con aire |
| `paso_ceniza_1.wav` | 0.47 | — | -19.5 | -3.0 | **Final** | Paso hundido en ceniza: crujido sordo, seco, casi nieve |
| `paso_ceniza_2.wav` | 0.46 | — | -22.0 | -3.0 | **Final** | Paso hundido en ceniza: crujido sordo, seco, casi nieve |
| `paso_ceniza_3.wav` | 0.44 | — | -20.8 | -3.0 | **Final** | Paso hundido en ceniza: crujido sordo, seco, casi nieve |
| `paso_ceniza_4.wav` | 0.47 | — | -21.0 | -3.0 | **Final** | Paso hundido en ceniza: crujido sordo, seco, casi nieve |
| `paso_ceniza_5.wav` | 0.47 | — | -20.9 | -3.0 | **Final** | Paso hundido en ceniza: crujido sordo, seco, casi nieve |
| `paso_cristal_1.wav` | 0.42 | — | -23.8 | -3.0 | **Final** | Paso sobre cristales rotos: esquirlas que se parten y ruedan |
| `paso_cristal_2.wav` | 0.33 | — | -23.5 | -3.0 | **Final** | Paso sobre cristales rotos: esquirlas que se parten y ruedan |
| `paso_cristal_3.wav` | 0.33 | — | -22.9 | -3.0 | **Final** | Paso sobre cristales rotos: esquirlas que se parten y ruedan |
| `paso_cristal_4.wav` | 0.35 | — | -24.3 | -3.0 | **Final** | Paso sobre cristales rotos: esquirlas que se parten y ruedan |
| `paso_cristal_5.wav` | 0.40 | — | -23.3 | -3.0 | **Final** | Paso sobre cristales rotos: esquirlas que se parten y ruedan |
| `paso_madera_1.wav` | 0.43 | — | -24.3 | -3.0 | **Final** | Paso sobre tarima vieja; la tabla cede y a veces cruje |
| `paso_madera_2.wav` | 0.52 | — | -25.2 | -3.0 | **Final** | Paso sobre tarima vieja; la tabla cede y a veces cruje |
| `paso_madera_3.wav` | 0.37 | — | -25.3 | -3.0 | **Final** | Paso sobre tarima vieja; la tabla cede y a veces cruje |
| `paso_madera_4.wav` | 0.53 | — | -23.1 | -3.0 | **Final** | Paso sobre tarima vieja; la tabla cede y a veces cruje |
| `paso_madera_5.wav` | 0.45 | — | -24.8 | -3.0 | **Final** | Paso sobre tarima vieja; la tabla cede y a veces cruje |
| `puerta_abrir.wav` | 2.01 | — | -27.1 | -5.0 | **Final** | Puerta vieja que se abre: pomo, bisagra, tabla |
| `puerta_cerrar.wav` | 1.24 | — | -18.7 | -3.0 | **Final** | Puerta que se cierra despacio y encaja |
| `puerta_golpe_1.wav` | 1.07 | — | -21.0 | -3.0 | **Final** | Tom golpea desde dentro la puerta del sótano |
| `puerta_golpe_2.wav` | 1.28 | — | -16.3 | -3.0 | **Final** | Tom golpea desde dentro la puerta del sótano |
| `puerta_golpe_3.wav` | 0.97 | — | -20.5 | -3.0 | **Final** | Tom golpea desde dentro la puerta del sótano |
| `puerta_golpe_4.wav` | 1.65 | — | -16.5 | -3.0 | **Final** | Tom golpea desde dentro la puerta del sótano |
| `radio_click.wav` | 0.13 | — | -32.6 | -8.0 | **Final** | Interruptor de la radio |
| `radio_muere.wav` | 3.57 | — | -12.8 | -5.0 | **Final** | Las pilas se agotan: la canción favorita de Ray se hunde hasta callar |
| `recuerdo_atraer.wav` | 3.15 | — | -23.7 | -8.0 | **Final** | El recuerdo llama: la misma resonancia al revés, aspirada hacia el objeto |
| `recuerdo_dejar.wav` | 3.91 | — | -21.3 | -6.0 | **Final** | Un objeto querido se posa en la ceniza; resuena la nota suspendida del motivo (Sol) |
| `ropa_1.wav` | 0.40 | — | -23.3 | -10.0 | **Final** | Roce de ropa al moverse |
| `ropa_2.wav` | 0.34 | — | -25.7 | -10.0 | **Final** | Roce de ropa al moverse |
| `ropa_3.wav` | 0.39 | — | -26.4 | -10.0 | **Final** | Roce de ropa al moverse |
| `ropa_4.wav` | 0.35 | — | -26.9 | -10.0 | **Final** | Roce de ropa al moverse |
| `tablon.wav` | 1.08 | — | -21.1 | -4.0 | **Final** | Tablón apoyado contra la puerta |
| `tela_chaqueta.wav` | 2.23 | — | -22.6 | -6.0 | **Final** | Joe se quita la chaqueta y se la pone a Ray |
| `tren_juguete.wav` | 2.82 | — | -27.4 | -7.0 | **Final** | El tren roto de Ray: ruedas de madera, una cojea |
| `tv_apagar.wav` | 1.13 | — | -26.9 | -6.0 | **Final** | Televisor de tubo que se apaga: chasquido, colapso, estática en el cristal |
| `ui_aceptar.wav` | 1.21 | — | -24.4 | -11.0 | **Final** | Interfaz: aceptar. Dos notas de fieltro (La-Do, cabeza del motivo) |
| `ui_eleccion.wav` | 3.21 | — | -19.3 | -7.0 | **Final** | Interfaz: elección moral. Metal grave frotado y una respiración contenida |
| `ui_guardar.wav` | 1.55 | — | -25.7 | -13.0 | **Final** | Interfaz: guardado. Dos púas de caja de música |
| `ui_mover.wav` | 0.13 | — | -38.1 | -16.0 | **Final** | Interfaz: mover foco. Un roce de fieltro |
| `ui_nueva.wav` | 4.50 | — | -20.9 | -7.0 | **Final** | Interfaz: nueva partida. El motivo sin su última nota, bajo un golpe de metal grave |
| `ui_volver.wav` | 1.02 | — | -24.8 | -13.0 | **Final** | Interfaz: volver. Do-Sol descendente, apagado |

## 7. Licencias

| Recurso | Uso | Licencia |
|---|---|---|
| Composición y código de síntesis | Todo | Original, T33 Studios |
| FluidR3 GM (Frank Wen y colaboradores) | Piano, chelo, cuerda, coro | MIT. Incluir el aviso de copyright en los créditos legales |
| SVOX Pico (es-ES) | Origen de `voice/` y de los susurros de `amb_voces_*`, `mus_voces` | Motor Apache-2.0. **Aviso**: Debian lo distribuye en *non-free* porque los datos de idioma declaran Apache-2.0 sin publicar sus fuentes. Consultar antes de lanzar, o sustituir por actores |
| WORLD / pyworld | Análisis de voz | BSD modificada / MIT (herramienta, no se distribuye) |
| NumPy, SciPy, mido, pyloudnorm, FluidSynth, FFmpeg | Herramientas | No se distribuyen con el juego |

No se han usado muestras comerciales, grabaciones ajenas ni servicios de pago.

## 8. Especificación para la grabación definitiva

**Entrega común:** WAV 48 kHz / 24 bit, sin limitar, picos ≤ −6 dBFS, ruido de fondo < −60 dBFS, nombres idénticos a los actuales con sufijo `_tNN` por toma. Conversión a los formatos del juego al final.

### Música
- **Plantilla:** piano vertical con sordina de fieltro; un violonchelo solista; cuerda 6-5-4-4-2 con sordina; caja de música real de 30 notas (perforar el motivo y desafinar limando púas; una segunda caja afinada para `mus_abrazo`); placa de metal y platos con arco; bombo de concierto con maza blanda.
- **Indicaciones:** piano *ppp–mp*, pedal de resonancia, conservar crujidos de banqueta y mecánica. Chelo *senza vibrato* al atacar y vibrato solo cuando la nota ya duele. No redondear el final de las frases: cortar antes de lo cómodo. El silencio del cuarto compás dura lo escrito.
- **Micrófonos:** piano, par de condensador de membrana pequeña a 15 cm del fieltro + sala; chelo, cinta a 60 cm + par de sala; cuerda, árbol Decca + *spots*; caja, contacto + membrana pequeña a 10 cm.
- **Partitura:** los MIDI humanizados se generan en el directorio de trabajo al ejecutar `gen_music.py`; sirven de guía de tempo y para copiar particellas. Entregar *stems* por familia; las tres capas de calle, con claqueta común a 60.

### Voces (castellano de España)
| Papel | Perfil | Dirección |
|---|---|---|
| **Joe** | 38–48, grave, gastada, sin impostar | Habla poco y bajo. Grabar también susurros de `voz_01`–`12` **con su propia voz**: en el libro «suena como yo». Respiraciones (calma tensa, agitada, contener), 12 esfuerzos, 8 golpes recibidos, tragos |
| **Ray** | 8–10 años; niño o niña real si es posible, sesiones de < 1 h con tutor | Contenido, nunca lloroso. Lo peor es que no llora. No exponerlo a imágenes ni contexto violento |
| **Elisabeth** | 35–42, cálida, cansada | Sonríe para no preocupar. Muy cerca del micro |
| **Tom** | 35–45, parecido tímbrico con Joe (ideal: el mismo actor) | Aún humano al suplicar tras una puerta real. Después solo aliento |
| **Infectados** | 2–3 actores de criatura | Garganta seca, inspiraciones, chasquidos. «Alguien que olvidó por qué respira». Prohibido rugir |
| **Radio** | Locución neutra o síntesis deliberada | Es un sistema automático: la frialdad es correcta |

Micrófono: membrana grande a 15 cm (susurros a 5 cm, con antipop y un segundo micro binaural); sala muerta.

### Foley
Prioridad: pasos por superficie (10 variaciones), ropa, mano con mano, hierro. Ceniza: mezcla de almidón, tierra seca y papel quemado sobre tela.

## 9. Escucha crítica pendiente

1. Inteligibilidad de `radio_boletin` (STOI medido de la cadena de radio con una frase de control: 0,76, aceptable, no excelente) y de los susurros; «Joe» se fuerza con grafía fonética.
2. Naturalidad de `amb_resp_*`, `inf_*` y `golpe_joe_*`: fuente-filtro, el punto con más riesgo de sonar artificial.
3. Ataques del chelo y la cuerda de FluidR3 en `mus_persecucion` y `mus_calle_peligro`.
4. Graves en altavoces pequeños y en subwoofer (`mus_calle_peligro`, `mus_logo`).
5. En el tutti de `mus_creditos` el motivo queda mezclado con la textura (−7 a +4 dB frente al parcial ajeno más fuerte): valorar subir violines.
6. Uso real de `mus_casa` (−22 LUFS, deliberadamente más baja) junto a diálogos.
