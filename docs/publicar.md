# Publicar en GitHub Pages

## 1. Crear el repositorio

1. Entra a `github.com` con la cuenta `fredyhb999-dev`.
2. Crea un repositorio llamado `Loteria`.
3. No le pongas README, licencia ni plantilla.
4. Copia la dirección que te muestra GitHub; debe ser como `https://github.com/fredyhb999-dev/Loteria.git`.

## 2. Subir el proyecto

Abre PowerShell en `C:\Users\Fred\Documents\GitHub\Loteria` y ejecuta:

```powershell
git remote add origin https://github.com/fredyhb999-dev/Loteria.git
git push -u origin master
```

Si el remoto ya existe, cambia la dirección con:

```powershell
git remote set-url origin https://github.com/fredyhb999-dev/Loteria.git
git push -u origin master
```

## 3. Activar GitHub Pages

1. En el repositorio, entra a **Settings**.
2. En el menú de la izquierda, abre **Pages**.
3. En **Build and deployment**, elige **Deploy from a branch**.
4. Selecciona la rama **master** y la carpeta **/ (root)**.
5. Oprime **Save** y espera unos minutos.

La dirección final será:

```text
https://fredyhb999-dev.github.io/Loteria/
```

El proyecto ya incluye el archivo `.nojekyll`, así que GitHub no procesa las carpetas como un blog.

## 4. Abrir las pantallas

- **Entrada:** `https://fredyhb999-dev.github.io/Loteria/`
- **Tele:** `https://fredyhb999-dev.github.io/Loteria/tele.html`
- **Mando:** `https://fredyhb999-dev.github.io/Loteria/mando.html`
- **Panel:** `https://fredyhb999-dev.github.io/Loteria/panel.html`

El QR de la tele y del mando usa la dirección desde donde se abra la página. Si abres la tele publicada, el QR apunta a la entrada publicada y los celulares pueden entrar.

## 5. Sonido y rimas

- En la tele, oprime **Activar sonido** una vez; el navegador lo exige.
- Revisa que la laptop tenga la salida de audio en el HDMI o en la bocina que vayas a usar.
- Las rimas viven en `assets/rimas1.json` (sistema) y `assets/rimas2.json` (personal). La versión y la voz se eligen en el panel, en «Rimas y voz». Después de cambiar un archivo, súbelo con `git push`.

## 6. Probar en local con el celular

La suscripción de Firebase y las reglas ya funcionan con el proyecto. Para probar sin publicar:

1. En la laptop, desde la carpeta del proyecto: `python -m http.server 8080`.
2. Busca la IP de la laptop en la red, por ejemplo `192.168.1.50`.
3. Abre en la laptop `http://192.168.1.50:8080/tele.html` y en el celular la misma dirección.

El celular y la laptop deben estar en la misma red. Si el celular no abre la página, permite a Python en el firewall de Windows.

## 7. Si algo deja de conectar

- Revisa que las reglas de Firestore sigan permitiendo `lot_estado`, `lot_ajustes`, `lot_gente`, `lot_ronda`, `lot_tableros`, `lot_apuestas` y `lot_eventos`.
- El archivo `firestore.rules` del proyecto tiene el texto que ya publicaste.
- La app muestra «No hay conexión con la base» cuando Firestore no acepta la conexión.
