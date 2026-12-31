# Ruleta de Nombres

Ruleta que se llena con los usernames de los comentarios de videos de YouTube,
filtrados por palabras clave. Es una página estática (HTML + JS): no necesita
servidor ni build.

Está publicada con GitHub Pages en **https://cacosted.github.io/ruleta-de-nombres/**:
cada push a `main` la vuelve a publicar sola en menos de un minuto.

## 1. Crear la API Key restringida (Google Cloud)

La key queda visible en la página, así que se restringe para que solo funcione
desde tu sitio.

1. [Google Cloud Console](https://console.cloud.google.com/) → crea o elige un proyecto.
2. **APIs y servicios → Biblioteca** → habilita **YouTube Data API v3**.
3. **APIs y servicios → Credenciales → Crear credenciales → Clave de API**.
4. Edita la key:
   - **Restricciones de aplicación → Sitios web**, agrega:
     - `https://cacosted.github.io/ruleta-de-nombres/*` (la página publicada)
     - `http://localhost:8000/*` (para probar en tu compu)
   - **Restricciones de API → Restringir clave → YouTube Data API v3**.
5. Pega la key en `config.js`:
   ```js
   const YOUTUBE_API_KEY = "AIzaSy...";
   ```

La key está en el proyecto de Google Cloud "My Project 80971" y se llama
"ruleta de nombres".

La restricción lleva la ruta `/ruleta-de-nombres/` para que la key no sirva en
el resto de `cacosted.github.io`. Por eso `youtube.js` pide a YouTube con
`referrerPolicy: "no-referrer-when-downgrade"`: sin eso, el navegador solo manda
`https://cacosted.github.io/` y Google responde 403.

La cuota gratis es de 10,000 unidades/día, compartida por todos los que usen
la página. Cada página de 100 comentarios cuesta 1 unidad.

## 2. Publicar (GitHub Pages)

Ya está activado en **Settings → Pages** (rama `main`, carpeta `/`). Para
publicar un cambio basta con hacer push a `main`.

## Probar en tu compu

```bash
python3 -m http.server 8000
```

Abre http://localhost:8000. (Evita el puerto 5000 en macOS: lo usa AirPlay.)

## Cómo se usa

- **Fuente de YouTube**, tres modos:
  - **Por enlace**: una URL o ID por línea.
  - **Últimos del canal**: el canal (`@usuario`, su URL o el ID `UC…`) y si
    quieres sus últimos 3, 5, 8 o 10 videos. Los shorts no cuentan (los directos
    sí) y se saltan los videos con comentarios desactivados.
  - **Elegir a mano**: una galería con las miniaturas de los últimos 200 videos
    del canal (sin shorts). Click para seleccionar; al pasar el mouse salen el
    título, la fecha y los comentarios. Con una búsqueda puesta, **Seleccionar**
    y **Deseleccionar** solo tocan los videos que se ven.
- **Palabras clave** separadas por coma. Los valores iniciales salen de
  `config.js`; lo que guardes en la página queda en tu navegador.
- **↻ Actualizar desde YouTube**: trae los comentarios, filtra por palabra
  completa y agrega los usernames únicos.
- **Click en la ruleta** → ganador con confetti → **Remover y seguir** / **Mantener y seguir**.
- **Mostrar el comentario del ganador** (casilla en el panel de nombres): el modal
  del ganador enseña el comentario por el que entró, con la palabra clave resaltada.
  Los nombres puestos a mano no tienen comentario, así que solo sale el nombre.
- **Nombres fijos (📌)**: lo que escribes en "Nombre fijo a mano" se queda aunque
  no salga en los comentarios y aunque uses **Vaciar**. El 📌 de cada nombre lo
  fija o lo suelta (también sirve para fijar uno que vino de YouTube).
  **✕** o **Remover y seguir** lo sacan solo de esta ronda; vuelve con
  **Restaurar quitados**. Para borrar un fijo, quítale el 📌.
- El encabezado muestra el nombre y el ícono del canal del primer video. El
  subtítulo se edita con click directo.
- **🎥 Modo grabación**: oculta los paneles y centra la ruleta y el ganador
  para grabar pantalla. Esc para salir.

La lista mostrada = `(nombres de YouTube ∪ fijos) − quitados`.
Refrescar reemplaza los nombres de YouTube, pero no toca los fijos ni regresa los quitados.
Todo se guarda en el navegador de quien usa la página.
