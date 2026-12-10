# Yesá Nails

## Panel de administración

El panel privado está disponible en `/admin/`. Usa una cuenta propia del sitio, independiente de GitHub y Decap Turbo. No necesita base de datos:

- Los productos se guardan como `catalog/products.json` en Vercel Blob.
- Las imágenes JPG, PNG y WebP se suben al mismo almacenamiento y se publican desde Blob.
- El catálogo inicial del repositorio se mantiene como respaldo hasta completar la migración desde el panel.
- El precio es opcional; si se deja vacío, no aparece en la tienda.
- La sesión se guarda en una cookie `HttpOnly`, firmada en el servidor y con una duración de ocho horas.

## Configuración en Vercel

1. En el proyecto correcto de Vercel, crea un almacenamiento **Blob** público y conéctalo al proyecto. Vercel proporcionará las credenciales de servidor; no las pongas en el código ni en el navegador.
2. En **Settings → Environment Variables**, agrega:
   - `ADMIN_USERNAME`: el nombre de usuario que se usará para entrar al panel.
   - `ADMIN_PASSWORD`: una contraseña aleatoria y única de al menos 16 caracteres, creada para este panel y compartida con la persona que administrará los productos.
   - `ADMIN_SESSION_SECRET`: un secreto aleatorio de al menos 32 caracteres. Puedes generarlo localmente con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
3. Activa las variables para Production (y Preview si también vas a probar el panel en despliegues de vista previa) y vuelve a desplegar el proyecto.
4. Abre `/admin/`, inicia sesión y selecciona **Migrar catálogo e imágenes** una sola vez. Esto copia los seis productos y sus imágenes iniciales a Blob.

Las credenciales solo existen en las variables privadas de Vercel. No las guardes en Git ni las envíes por este chat. Este diseño ofrece una cuenta administrativa compartida; no identifica por separado a varios editores.

## Desarrollo local

Instala dependencias con `npm install`. Para probar el panel y el catálogo, enlaza el proyecto con Vercel, configura las variables privadas y ejecuta `npx vercel dev`. Un servidor estático simple no ejecuta la API ni permite guardar productos.
