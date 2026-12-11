# Rimas de las cartas

Las rimas viven en `assets/rimas.json`. Cada carta tiene una entrada por su número:

```json
"01": { "referencia": "El Cables", "rima": "" }
```

- **`referencia`** es solo para que tú sepas qué carta es; la app no la muestra.
- **`rima`** es lo que dice la tele. Escribe una o dos líneas.
- Si `rima` está vacía, la carta se muestra y la tele no dice nada.

## Cómo se escucha

La tele lee la rima después de voltear la carta. Antes hay que oprimir **Activar sonido** una vez.

- Si el mando pasa a otra carta, la rima anterior se corta.
- Si hay un ganador, primero va la fanfarria.
- La voz es la del navegador en español; si la laptop tiene varias voces, se usa la de español de México.

## Después de llenarlas

1. Guarda `assets/rimas.json`.
2. Sube el cambio con `git push`.
3. Recarga la tele publicada.
