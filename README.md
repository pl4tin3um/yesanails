# yesa Nails

## Estructura del proyecto

- `public/`: páginas, estilos, imágenes y scripts estáticos; es el directorio de salida de Vercel.
- `src/`: código fuente que se compila para el navegador.
- `api/`: funciones de Vercel.
- `data/`: datos de respaldo usados por la API.
- `package.json`, `package-lock.json` y `vercel.json`: dependencias y configuración del despliegue.

## Panel de administración

El panel privado está disponible en `/admin/`. Usa una cuenta propia del sitio, independiente de GitHub y Decap Turbo. No necesita base de datos:

- Los productos se guardan como `catalog/products.json` en Vercel Blob.
- La galería guarda sus medios en `catalog/gallery.json` y muestra cinco elementos por página.
- Las imágenes nuevas se convierten a WebP en el navegador; la migración inicial también optimiza las imágenes de productos a WebP.
- Los videos se conservan como MP4 o WebM, hasta 100 MB por archivo. El panel permite subir hasta cinco medios por lote.
- Los archivos se cargan directamente a Blob con permisos temporales; el token de lectura y escritura nunca se envía al navegador.
- El catálogo inicial del repositorio se mantiene como respaldo hasta completar la migración desde el panel.
- El precio es opcional; si se deja vacío, no aparece en la tienda.
- La sesión se guarda en una cookie `HttpOnly`, firmada en el servidor y con una duración de ocho horas.

## Configuración en Vercel

1. En el proyecto correcto de Vercel, crea un almacenamiento **Blob** público y conéctalo al proyecto.
2. En la conexión de Blob, activa **Add a read-write token env var to this connection**. Si ya está conectado, ve a **Storage → Blob → tu almacenamiento → Projects → Update Project Connection** y activa esa opción. Esto agrega `BLOB_READ_WRITE_TOKEN` para que el panel pueda subir videos grandes; el token solo se usa en el servidor. No lo pongas en el código ni en el navegador.
3. En **Settings → Environment Variables**, agrega:
   - `ADMIN_USERNAME`: el nombre de usuario que se usará para entrar al panel.
   - `ADMIN_PASSWORD`: una contraseña única de al menos 8 caracteres, creada para este panel y compartida con la persona que administrará los productos.
   - `ADMIN_SESSION_SECRET`: un secreto aleatorio de al menos 32 caracteres. Puedes generarlo localmente con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
4. Activa las variables para Production (y Preview si también vas a probar el panel en despliegues de vista previa) y vuelve a desplegar el proyecto. El comando de compilación `npm run build` está configurado en `vercel.json`.
5. Abre `/admin/` e inicia sesión. Si el catálogo aún no está inicializado, selecciona **Migrar catálogo e imágenes** una sola vez. Después, usa las pestañas **Productos** y **Galería** para administrar el contenido.

Las credenciales solo existen en las variables privadas de Vercel. No las guardes en Git ni las envíes por este chat. Este diseño ofrece una cuenta administrativa compartida; no identifica por separado a varios editores.

## Desarrollo local

Instala dependencias con `npm install`. `npm run build` compila el panel desde `src/` hacia `public/`. Para probar el panel y el catálogo, enlaza el proyecto con Vercel, configura las variables privadas (incluida `BLOB_READ_WRITE_TOKEN`) y ejecuta `npx vercel dev`. Un servidor estático simple no ejecuta la API ni permite guardar productos.
