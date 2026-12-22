# Lotería de Año Nuevo

Juego familiar de lotería mexicana con cartas personalizadas, SnowCoins y partidas en vivo desde el celular, el mando y la tele.

## Cómo está armado

- HTML, CSS y JavaScript directos, sin compilación.
- Firebase Firestore del proyecto `navidad-mision`, con colecciones que empiezan con `lot_`.
- Las 40 cartas, los fondos, el reloj y el icono viven en `assets/`.
- Las rimas de las cartas viven en `assets/rimas1.json` (sistema) y `assets/rimas2.json` (personal).

## Estructura

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | Entrada de los invitados. |
| `juego.html` | Celular de cada jugador; el del encargado elige los modos de cada ronda y tiene la guía opcional de la noche. |
| `mando.html` | Control de la partida en el celular del encargado: cartas, QR y administración. |
| `tele.html` | Pantalla grande conectada por HDMI. |
| `panel.html` | Panel de respaldo en la computadora: invitados, encargado, ajustes y controles de respaldo. |
| `assets/nucleo.js` | Conexión con Firestore. |
| `assets/datos.js` | Cartas, modos y reglas base. |
| `assets/base.js` | Arranque y prueba de conexión. |
| `assets/entrada.js`, `panel.js`, `mando.js`, `tele.js`, `juego.js`, `guia.js`, `preparacion.js`, `ganadores.js`, `control.js` | Lógica de cada pantalla, de la ronda, de los premios, de los controles y de la guía del encargado. |
| `assets/rimas1.json`, `assets/rimas2.json` | Rima de cada carta, en dos versiones. |
| `firestore.rules` | Reglas de Firestore del proyecto. |
| `docs/reglas.md` | Reglas completas del juego. |

## Cómo abrirlo

En local, desde esta carpeta:

```powershell
python -m http.server 8080
```

Después abre `http://localhost:8080/` en el navegador.

Para el evento se publica en GitHub Pages. No abras los archivos con doble clic: el JSON de rimas y Firebase necesitan un servidor.

## Verificación

```powershell
powershell -ExecutionPolicy Bypass -File .\verificar.ps1
```

El comando revisa archivos, las 40 cartas, el JSON de rimas, la sintaxis del JavaScript y el HTML. Debe terminar en «Verificación en verde».

## Publicar y probar

- [Cómo publicar en GitHub Pages](docs/publicar.md).
- [Pruebas en celular y computadora](docs/pruebas.md).
- [Rimas de las cartas](docs/rimas.md).

## Reglas

Las reglas completas están en [`docs/reglas.md`](docs/reglas.md).
