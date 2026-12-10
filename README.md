# YesaNails

## Administración del catálogo

El catálogo se administra con Decap CMS Turbo desde `/admin/`. El acceso requiere una cuenta autorizada para el sitio en Decap Turbo; no se protege con un PIN en el código del navegador.

- Los productos se guardan en `data/products.json`.
- Las fotos que se suben desde el CMS se guardan en `assets/imgs/products/`.
- El precio es opcional; si no se completa, no aparece en la tienda.
- Los cambios se guardan en la rama `main` de GitHub y Vercel despliega la nueva versión.
- El CMS usa el Site ID de Turbo configurado en `admin/config.yml`.

El catálogo anterior usaba `localStorage`, que solo afecta a un navegador y no se comparte con los visitantes. Los productos guardados allí no se migran automáticamente.