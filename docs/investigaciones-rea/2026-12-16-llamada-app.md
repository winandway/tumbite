# Llamada por la app (internet) entre pasajero y conductor — ficha (16 dic 2026)

Orden: Richard por Gerencia, 16 dic 2026 («abrir la cuenta de LiveKit para la llamada por internet»).
País: Venezuela y sitio de pruebas (por país en Configuración). Estados Unidos sigue con número oculto.
Diagnóstico de origen: `2026-12-16-contacto-conductor-cliente.md` (rama fase-llamada-comida-pais).

## Referencias y evidencia

Evidencia REA guardada: `evidencia-rea-2026-12-16-llamada-app.json.gz` (páginas públicas abiertas como
visitante; inDrive respondió 403 y no se forzó).

- [REA] Ayuda pública de Uber: se toca el ícono de teléfono en el viaje y se elige «Llamada gratuita»;
  la primera vez pide el permiso del micrófono. Las llamadas y los SMS normales van por un número
  anónimo. La llamada por la app no está para todas las personas a la vez (se enciende por partes).
- [REA] Ayuda pública de DoorDash: el repartidor empieza llamando y escribiendo al cliente; algunos
  clientes no reciben SMS; la app muestra un reloj de espera antes de poder dejar el pedido.
- [NV] inDrive: la página pública respondió 403.
- [DOC] LiveKit «Tokens and grants»: el permiso es un JWT HS256 firmado con el secreto del proyecto,
  con la sala, la identidad y lo que puede publicar (solo micrófono aquí).

## Comparación con Divoox

| Pieza                               | Uber                  | Divoox antes                   | Divoox ahora                             |
| ----------------------------------- | --------------------- | ------------------------------ | ---------------------------------------- |
| Llamar dentro del viaje sin número  | Sí (llamada gratuita) | Solo EE. UU. con número oculto | Sí, por internet, en VE y pruebas        |
| Suena en la app del otro            | Sí                    | No                             | Sí: aviso al celular y pantalla entrante |
| Permiso de micrófono la primera vez | Sí                    | No aplica                      | Sí, explicado en los dos idiomas         |
| Encendido por partes                | Sí                    | No                             | Sí: por país en Configuración            |

## Decisión

Una sala de LiveKit por llamada, permiso firmado en el servidor solo para los dos del viaje y solo con
el viaje activo; 45 s de timbre; llamadas cruzadas a la misma sala; registro en `llamadas_viaje`.

## Pruebas de aceptación

`llamadaApp.test.ts` (servidor, 7), `packages/movil/src/llamadaApp.test.ts` (4),
`LlamadaAppConfig.test.tsx` (2) y los candados de tienda del micrófono.
