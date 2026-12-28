# AUSENCIA · Sistema de animación

## Origen
Captura de movimiento de la Carnegie Mellon University (conversión BVH de Bruce Hahne), adaptada al esqueleto propio de 55 huesos en `tools/blender/personajes.py`. **La captura no es propia:** se puede usar en el juego, pero no revender los datos.

| Personaje | Clips |
|---|---|
| Joe | 26 |
| Ray | 16 |
| Tom y cada ausente | 11 |
| Elisabeth | 3 |

## Capas, de abajo arriba
1. **Locomoción** (`src/personajes/`, `Locomocion`): mezcla por velocidad real, de modo que el pie no patine. La zancada marca el sonido del paso.
2. **Acciones** de una vez: coger, martillar, proteger, beber.
3. **Ajuste corporal** (`AjusteCorporal`), cada cuadro sobre el esqueleto: pies al suelo y escalones, mirada con límite de cuello, inclinación al girar, manos con IK (coger la mano, abrazar, golpear la puerta) y respiración.
4. **Cara** (`Figura`): siete morphs, parpadeo y movimiento de labios mientras el personaje habla. **Los labios no siguen fonemas.**

## Sensación de juego
Aceleración y frenado propios, giro del cuerpo con retraso respecto a la cámara, brazo de cámara que se acerca de golpe y se aleja despacio, temblor (se puede reducir) y vibración del mando.

## Límites conocidos
Los dedos usan poses fijas. No hay simulación de tela ni de pelo. No hay transiciones de arranque y parada específicas.
