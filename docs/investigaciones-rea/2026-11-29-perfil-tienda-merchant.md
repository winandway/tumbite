# Perfil de tienda en el panel (Divoox Merchant) — 29 nov 2026 — todos los países

Pedido de Richard (caso Villa Recarga, Puerto Ordaz): la ficha del negocio en Verificaciones → Divoox
Merchant solo tenía fotos y la lista «Para aceptar esta tienda». Debe ser un perfil de tienda serio.

## Referencias y evidencia

- [DOC] Uber Eats Manager · Menu Maker: la pestaña «Overview» es el centro del menú, con categorías,
  artículos, precios, fotos e íconos de agotado; los precios se editan en la misma fila; «View Store»
  muestra la tienda como la ve el cliente. Las fotos pasan por revisión antes de publicarse.
  Fuentes: merchants.ubereats.com (Menu Maker), eng.uber.com «Introducing Menu Maker», guía PDF de
  Menu Maker en tb-static.uber.com.
- [DOC] DoorDash Merchant Portal: el «Menu Manager» de los restaurantes marca cada artículo agotado por
  un tiempo; el «Inventory Manager» de los comercios (convenience, grocery, alcohol, retail) muestra
  cada SKU con precio y estado Activo/Inactivo, con carga en lote por archivo; si la tienda tiene una
  integración con su punto de venta, el inventario lo manda la integración y no se edita a mano.
  Fuentes: help.doordash.com (Inventory Manager, Item availability, POS integration).
- [OBS] Las dos plataformas separan la tienda en secciones fijas (Overview/Resumen, Menu/Productos,
  Orders/Pedidos, Documents o Store info) con la identidad de la tienda arriba.
- [INF] La pestaña de documentos de la tienda es la verificación de Divoox (fotos del dueño y del local).

## Diagrama

```
Verificaciones → Divoox Merchant → negocio
  └─ Perfil de la tienda
       ├─ Cabecera: logo · nombre · tipo · zona · dueño · insignias (tienda, verificación, abierta)
       ├─ Contadores: productos · disponibles · agotados · sin foto · pedidos hoy · pedidos 30 días
       └─ Pestañas
            ├─ Resumen: datos de la tienda + pasos para aceptarla + zona + dueño
            ├─ Productos: buscador · categorías · estado · foto · USD y Bs · existencia · estado
            ├─ Pedidos: código · fecha · artículos · total · estado (sin datos del cliente)
            └─ Documentos: cada foto con Aprobar / Pedir de nuevo
```

## Comparación con Divoox

| Pieza                  | Antes                                 | Ahora                                              |
| ---------------------- | ------------------------------------- | -------------------------------------------------- |
| Identidad de la tienda | Solo el nombre de la cuenta           | Cabecera con logo, tipo, zona, dueño y estado      |
| Productos              | No se veían desde el panel del equipo | Pestaña con buscador, categorías, estado, USD y Bs |
| Pedidos                | No se veían desde la ficha            | Pestaña con los pedidos recientes                  |
| Documentos             | La ficha entera                       | Su pestaña propia                                  |

## Decisión

Se reutiliza la ficha de verificación (`FichaNegocioKyc`) partida en dos vistas (resumen y
documentos) y se suma el perfil (`PerfilTienda`) con tres rutas de solo lectura en el servidor
(`/datos/admin/kyc/negocio/:id/perfil|productos|pedidos`). Una tienda lee su catálogo de productos;
un restaurante, sus platos, con la misma forma. En Venezuela el precio sale en dólares y en
bolívares con la tasa vigente (nunca inventada); sin tasa del día, la columna en bolívares dice «—».

## Pruebas de aceptación

- `apps/servidor/src/rutas/perfilTienda.test.ts`: cabecera y contadores reales, USD y Bs con la tasa,
  filtros por categoría, estado y búsqueda, platos de un restaurante, sin tienda responde vacío,
  cliente recibe 403, pedidos sin datos del cliente.
- `apps/panel/src/panel/PerfilTienda.test.tsx`: cabecera, contadores, cuatro pestañas, tabla de
  productos con USD y Bs, filtros que llegan al servidor y estado vacío que explica cómo se cargan.
