# Ruleta de Nombres

Ruleta que se llena con los usernames de los comentarios de videos de YouTube,
filtrados por palabras clave. Es una página estática (HTML + JS): no necesita
servidor ni build, solo publicarla.

## 1. Crear la API Key restringida (Google Cloud)

La key queda visible en la página, así que se restringe para que solo funcione
desde tu sitio.

1. [Google Cloud Console](https://console.cloud.google.com/) → crea o elige un proyecto.
2. **APIs y servicios → Biblioteca** → habilita **YouTube Data API v3**.
3. **APIs y servicios → Credenciales → Crear credenciales → Clave de API**.
4. Edita la key:
   - **Restricciones de aplicación → Sitios web**, agrega:
     - `https://TU-SITIO.netlify.app/*` (el dominio donde la publiques)
     - `http://localhost:8000/*` (para probar en tu compu)
   - **Restricciones de API → Restringir clave → YouTube Data API v3**.
5. Pega la key en `config.js`:
   ```js
   const YOUTUBE_API_KEY = "AIzaSy...";
   ```

La cuota gratis es de 10,000 unidades/día, compartida por todos los que usen
la página. Cada página de 100 comentarios cuesta 1 unidad.

## 2. Publicar gratis (Netlify)

Opción rápida, sin cuenta de Git:

1. Entra a [app.netlify.com/drop](https://app.netlify.com/drop).
2. Arrastra la carpeta del repo (sin `.git`).
3. Te da una URL `https://algo.netlify.app`. Agrégala a las restricciones de la key (paso 1.4).

Para actualizarla, vuelve a arrastrar la carpeta en tu sitio de Netlify → **Deploys**.

También puedes conectar este repo en Netlify o Cloudflare Pages con
**publish directory = `.`** y sin comando de build; cada push publica solo.

## Probar en tu compu

```bash
python3 -m http.server 8000
```

Abre http://localhost:8000. (Evita el puerto 5000 en macOS: lo usa AirPlay.)

## Cómo se usa

- **Fuente de YouTube**, dos modos:
  - **Videos específicos**: una URL o ID por línea.
  - **Últimos del canal**: el canal (`@usuario`, su URL o el ID `UC…`) y si
    quieres sus últimos 3, 5, 8 o 10 videos. Se saltan los que tienen comentarios
    desactivados. Si subiste varios videos cortos seguidos (sobres, shorts),
    usa 8 o 10 para no perder los comentarios del último video largo.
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
