# Kengan Ashura: Annihilation Arena (HTML5 Canvas + ES6 Modules)

Prototipo de juego de peleas 2D inspirado en *Kengan Ashura* con arquitectura **100% data-driven**, preparado para escalar a **más de 30 luchadores** sin tocar la lógica del motor.

## Cómo ejecutarlo localmente

Como el proyecto usa **ES6 Modules** y `fetch()` sobre `/roster/`, debes servirlo mediante HTTP local:

```bash
python -m http.server 8000
```

Luego abre en tu navegador: `http://localhost:8000`

## Controles

| Acción | Jugador 1 | Jugador 2 |
| --- | --- | --- |
| Mover / Saltar / Agachar | `W A S D` | `Flechas` |
| Bloqueo | Mantener dirección atrás | Mantener dirección atrás |
| Dash adelante / atrás | `Doble toque` o `Shift Izq` | `Doble toque` o `Shift Der` |
| Ataque Débil (`light`) | `F` | `J` |
| Ataque Fuerte (`heavy`) | `G` | `K` |
| Ataque Especial (`special`) | `H` | `L` |
| Agarre (`throw`) | `E` | `O` |
| Súper (`super`) | `R` | `U` |
| Estado Especial (`Transform / Armor / Overdrive / Stance`) | `T` | `I` |

## Arquitectura modular

- `src/entities/Fighter.js`: Clase genérica sin ningún personaje hardcodeado. Lee estadísticas, hurtboxes, ataques, estados especiales, posturas y mapas de sprites desde su JSON.
- `src/config/archetypes.js`: Registro de los 5 arquetipos base (`Balanced`, `Heavyweight`, `Rushdown`, `Grappler`, `Stance`) con estadísticas por defecto, modificadores y perfil de IA.
- `src/data/RosterLoader.js` y `src/data/FighterSchema.js`: Carga paralela y normalización automática desde `roster/index.json`.
- `src/graphics/SpriteProcessor.js` y `src/graphics/SpriteAnimator.js`: Limpieza automática de fondo croma verde (`#00FF00`) en un `<canvas>` temporal con *feathering* y reducción de halo verde (*despill*). También incluye un modo **Sprites Demo Chroma (#00FF00)** activable en el encabezado para probar la limpieza en vivo.
- `src/systems/CombatSystem.js` y `src/systems/SpecialStateSystem.js`: Gestión genérica de pushboxes, hitboxes, bloqueo, agarres, *counter-attacks*, *Super Armor*, *multi-hit*, *hit-cancels*, transformaciones y cambios de postura.

## Cómo añadir un nuevo luchador (escalable a 30+)

1. Crea un archivo `roster/nuevo_luchador.json` siguiendo la estructura de `ohma.json`, `wakatsuki.json` o `rei.json`.
2. Añade `"nuevo_luchador.json"` al arreglo `"fighters"` dentro de `roster/index.json`.
3. Recarga la página: aparecerá automáticamente en la rejilla con filtros por arquetipo y búsqueda.

## Usar una hoja de sprites con croma verde (`#00FF00`)

En el bloque `render.sprite` del JSON del luchador:

```json
"render": {
  "mode": "auto",
  "sprite": {
    "sheet": "./assets/sprites/mi_luchador.png",
    "chromaKey": "#00FF00",
    "chromaTolerance": 75,
    "chromaFeather": 24,
    "despill": true,
    "scale": 1.75,
    "anchor": { "x": 0.5, "y": 1 },
    "frames": {
      "idle": { "x": 0, "y": 0, "width": 96, "height": 96, "count": 2, "fps": 6, "loop": true }
    }
  }
}
```

Si `sheet` es `null`, `Fighter` renderiza las cajas de color estilizadas (o el spritesheet demo `#00FF00` si activas la casilla en la barra superior).
