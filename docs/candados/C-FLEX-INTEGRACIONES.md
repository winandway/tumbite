## C-FLEX-INTEGRACIONES · Avisos firmados al sistema de la empresa

- Qué: `flex/integraciones.ts`. Secreto `whsec_dvx_…` mostrado una vez y guardado con AES-GCM (`FLEX_LLAVE_WEBHOOKS`; si falta, derivada del secreto del reloj, marcada `r`; sin ninguna, 503). Firma `t=…,v1=…` (HMAC-SHA256 sobre `"{t}.{cuerpo}"`), dos firmas durante la gracia de rotación. Cola `flex_webhook_entregas` (UNIQUE por destino y evento) tomada con `UPDATE … RETURNING` (dos vueltas no mandan lo mismo); esperas 1, 5, 15, 60, 180, 360, 720 min; 15 fallos seguidos desactivan (auditoría). Despacho tras cada escritura (middleware de `flex/index.ts`) y en el reloj (`flex_integraciones`, hasta 20 vueltas de reparto).
- No tocar: `redirect: 'manual'`, el registro sin cuerpos ni secretos, el 404 a lo ajeno.
- Candado: `flexFase3.test.ts` (firma, reintentos, desactivación, carrera, rotación, aislamiento), la redirección comprobada en rojo con `redirect: 'follow'`.
