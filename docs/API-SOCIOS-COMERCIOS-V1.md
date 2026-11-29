# API de socios para comercios · v1 (C-QRBOTT-SYNC, 29 nov 2026) — todos los países

La usa el sistema propio de una tienda (hoy QRBott, de Windoce LLC) para mandar su catálogo a Divoox,
leer los pedidos de Divoox y avanzarlos. Divoox expone; el sistema de la tienda llama (el mismo patrón
que QRBott ya usa con Mercatren). Código: `apps/servidor/src/rutas/socios.ts`.

## Conexión y llave

1. El equipo abre Verificaciones → Divoox Merchant → la tienda → pestaña **Conexiones** → **Conectar
   QRBott**. Si el negocio no llenó su tienda, se elige el tipo y la tienda nace «por aprobar» con su
   nombre y su zona.
2. Divoox muestra UNA vez la llave (`dvx_socio_…`). Solo se guarda su huella (SHA-256). Una llave nueva
   revoca la anterior; «Desconectar» la revoca.
3. El dueño la pega en QRBott (Configuración → Conexiones → Divoox). QRBott la guarda como secreto
   del servidor, cifrada, y nunca en el navegador.

Cada llamada lleva la cabecera `x-api-key: dvx_socio_…`. Límite: 120 llamadas por minuto por llave
(429 al pasarlo). Errores: 401 llave mala o revocada; 409 la tienda no admite la operación; 400/422 datos.
Base: `https://divoox.com/datos` (pruebas: `https://staging.tumbite.com/datos`).

## GET /v1/socios/tienda

```json
{
  "store": {
    "id": "…",
    "name": "…",
    "type": "tienda",
    "status": "pendiente",
    "country": "VE",
    "currency": "USD"
  },
  "rate": { "bsPerUsd": 926.3592, "date": "2026-11-27" },
  "pagoMovil": { "configured": true, "bank": "…" }
}
```

## PUT /v1/socios/productos

Hasta 500 productos por llamada. Crea o actualiza por `id` (el id del producto en QRBott, que nunca
cambia): una segunda llamada con el mismo id actualiza, nunca duplica. Un producto malo no frena a los
demás: sale en `detalleErrores` con su posición.

```json
{
  "tiendaId": "id-de-la-tienda-en-qrbott",
  "productos": [
    {
      "id": "uuid",
      "nombre": "Agua potable 20 L",
      "categoria": "Agua",
      "marca": null,
      "descripcion": null,
      "precioUsd": 1.5,
      "precioAntesUsd": null,
      "existencia": -1,
      "codigoBarras": "7590000000017",
      "imagen": "https://…/foto.webp",
      "activo": true,
      "ventaPor": "unidad"
    }
  ]
}
```

- `precioUsd`: precio de venta en dólares (hasta 4 decimales; Divoox lo redondea al centavo). Si la
  tienda vende en bolívares, Divoox lo convierte con la tasa vigente del país.
- `precioAntesUsd`: precio tachado (si es mayor que `precioUsd`, el producto sale en oferta).
- `existencia`: entero; `-1`, `null` o ausente = sin control. `0` deja el producto agotado.
- `ventaPor`: `unidad`, `kilo`, `litro` o `metro`. `imagen`: solo `https://`.
- Respuesta: `{ "creados": 2, "actualizados": 0, "errores": 1, "detalleErrores": [{ "indice": 2, "id": "…", "error": "…" }] }`.

## POST /v1/socios/productos/bajas

`{ "ids": ["uuid", …] }` → los productos se agotan en Divoox (nunca se borran). Respuesta `{ "agotados": 1 }`.

## GET /v1/socios/pedidos?desde=

Los pedidos nuevos desde el cursor `desde` (el `next` de la llamada anterior) y todos los que siguen en
curso. Sin datos del cliente. Leerlo cada 30 a 60 segundos.

```json
{
  "orders": [
    {
      "id": "…",
      "code": "AB12CD34",
      "status": "pagado",
      "total": 150,
      "currency": "USD",
      "items": [
        {
          "productId": "uuid-de-qrbott",
          "divooxProductId": "…",
          "name": "…",
          "quantity": 2,
          "unitPrice": 75
        }
      ],
      "payment": {
        "method": "pago_movil",
        "status": "reportado",
        "reference": "123456",
        "amount": 13900,
        "currency": "VES"
      },
      "createdAt": "2026-11-29 20:00:00",
      "acceptedAt": null,
      "readyAt": null
    }
  ],
  "next": "2026-11-29 20:00:00"
}
```

Estados: `pagado` (nuevo) → `aceptado` → `listo` → `en_camino` → `entregado`, o `cancelado`.
Montos en la unidad menor de `currency` (centavos).

## POST /v1/socios/pedidos/:id/aceptar · /listo · /pago

- `aceptar` `{ "prepMinutes": 15 }` (5 a 120).
- `listo` sin cuerpo.
- `pago` `{ "llego": true }`: el cajero confirma que le llegó el pago móvil del cliente (la misma regla
  que «Me llegó» en Divoox Merchant; con pago directo, la tienda no puede marcar listo antes).
