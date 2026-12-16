## C-LLAMADA-METODO: la llamada con número oculto pide el puente con GET y la ruta acepta GET y POST (F9, 18 oct 2026)

- **Qué se rompía:** `llamarConNumeroOculto` creaba la llamada sin `Method`; Twilio pide la dirección con POST por defecto y la ruta solo existía en GET: la llamada habría caído con 404.
- **Qué se hizo:** `Method: 'GET'` en la llamada (`apps/servidor/src/sms.ts`) y la ruta `/datos/twilio/puente` acepta GET y POST.
- **Prueba (en rojo comprobado):** `operacion.test.ts`, «llamada con número oculto». **Falta:** probarla con la cuenta real de Twilio (👤).
