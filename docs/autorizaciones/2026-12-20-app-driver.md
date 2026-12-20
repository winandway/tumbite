# Autorización para tocar un módulo congelado

Módulo: app-driver
Tipo: normal
Autor: sesión de Claude del 20 dic 2026 (rama claude/driver-mapa-espera-20dic)
Ordenó: Richard (quien da las órdenes del proyecto en esa sesión; la sesión no comprobó el nombre)
Cita: a la pregunta «¿Autorizas romper el congelamiento de app-driver para programar el mapa nuevo?» contestó «Autorizo». Y después: «Hay que ponerle los mapas originales de Google, es mejor».
Commit: los de la rama claude/driver-mapa-espera-20dic (C-DRIVER-MAPA-GOOGLE y C-DRIVER-MAPA-A-LA-VISTA)

## Qué se cambia

El mapa principal de Driver (`apps/repartidor/src/piezas/Mapa.tsx`, que se usa en el inicio, la oferta y el viaje) deja de llevar el estilo propio de Divoox y se ve como el mapa de Google tal como viene: con los nombres de los negocios y los edificios en relieve. Son tres archivos nuevos en `apps/repartidor/src/piezas/` y tres líneas en `Mapa.tsx`. Además, conectado y esperando ofertas, la hoja de abajo del inicio queda corta (46 % como mucho) para dejar ver el mapa, con un botón «Ver todo» que la abre entera, y el deslizador de desconectarse sube antes de la lista de servicios (`Inicio.tsx`, `servicios/PanelServicios.tsx` y tres archivos nuevos en `piezas/`; C-DRIVER-MAPA-A-LA-VISTA). No se toca la pieza única de los mapas (`packages/movil`), ni el servidor, ni la base, ni las otras apps.

## Por qué

Los conductores se quejan de que el mapa se ve viejo y de que no logran llegar a recoger al pasajero: sin negocios ni edificios no tienen referencias. Richard mandó la captura de otra app de conductores de Venezuela con el mapa de Google normal y pidió ese estándar.

## Riesgo y consecuencias

Solo cambia cómo se dibuja el mapa en Driver; no toca dinero, ofertas ni viajes. Puede volver el fallo que motivó el paquete 13 del 19 nov (las manzanas en gris oscuro en Android al acercarse) y no está comprobado en un teléfono que el modo oscuro del mapa de Google se aplique. Mostrar puntos de interés y edificios puede gastar algo más de datos. No se probó en esta computadora (Node 22; el proyecto se instala con Node 24): lo verifica la nube.

## Cómo se vuelve atrás

Revertir el commit del cambio, o quitar la línea `{...googleOriginal}` de `Mapa.tsx`: el mapa vuelve al estilo de Divoox. Llega a los conductores con la siguiente versión de la tienda.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
