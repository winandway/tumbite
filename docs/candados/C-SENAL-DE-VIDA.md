## C-SENAL-DE-VIDA · Dos horas separadas: la última posición real y la última señal de vida (28 dic 2026, Gerencia por orden de Richard) — todos los países · servidor

- **Qué es:** el servidor guarda dos horas distintas de cada conductor. `repartidores.ubicacion_en` es la hora de su última posición REAL. `repartidores.senal_en` (columna nueva) es la hora de su última señal de vida: «sigo vivo, sin lectura nueva del GPS».
- **De dónde llega la señal:** del latido del servicio nativo de Driver (C-RASTREO-NATIVO). Cuando el GPS no le entrega una lectura fresca, manda a `/datos/repartidor/ubicacion` su última posición, con su edad verdadera y la marca `latido`. Las apps anteriores no mandan esa marca y para ellas nada cambia.
- **Tres reglas, cada una con su prueba:**
  - **Una posición vieja nunca refresca la hora de posición.** El latido solo toca `senal_en`: ni la posición ni su hora. La misma lectura vieja sin la marca no deja nada, como siempre.
  - **El latido no suma escrituras.** Pasa por el mismo piso del conductor libre y quieto (`REFRESCO_LIBRE_S`, 90 segundos), contando lo último que se supo de él por posición o por señal. Una hora de latidos cada minuto deja 30 escrituras, no 60. El latido de alguien desconectado no escribe nada.
  - **Vivo y quieto cuenta como ubicado hasta 5 minutos para el despacho.** Con señal de vida dentro de la ventana de ubicación fresca y posición de hasta 5 minutos, el reparto lo trata como fresco (`sqlUbicadoAhora`). Pasado eso entra detrás, por cercanía, como quien tiene la app en el fondo. Es el estándar de las apps abiertas del rubro.
- **Dónde vive:** `apps/servidor/src/senalDeVida.ts`; el latido entra por `recibirUbicacion` (`rutas/operacion.ts`); el reparto lo usa en las dos consultas de candidatos de `operaciones.ts`.
- **Migración:** `senal_en` está en `schema.sql`, en `COLUMNAS` de `esquema.ts` y en `esquemaColumnas.ts`. Las bases que ya existen la reciben solas al arrancar.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/senalDeVida.test.ts apps/servidor/src/despachoPorRondas.test.ts apps/servidor/src/esquemaCompleto.test.ts`
- **Vistas en rojo el 28 dic 2026, una por una:** tratar el latido como posición nueva; escribir la señal en cada latido; dar por vivo a un desconectado; que el despacho ignore la señal; que un vivo con posición de cualquier edad cuente como ubicado; quitar la columna de `COLUMNAS`.
- **Sin medir:** nada de esto corrió contra el sitio de pruebas ni en producción. Ningún teléfono manda todavía el latido (el motor nativo sale apagado en la tienda).
- **Qué NO tocar:**
  - No escribir `ubicacion_en` desde el latido ni desde ninguna lectura vieja.
  - No quitar el piso de 90 segundos ni escribir la señal sin mirar la ficha.
  - No usar `senal_en` para decidir si alguien está «conectado» ni para el mapa del cliente: hoy solo cuenta para el orden del reparto. Dejar de ofrecer a los 5 minutos sin señal y desconectar solo es otro paso, que espera orden de Gerencia.
