# Alta y activación de un comercio nuevo (Divoox Merchant): investigación y decisión

**Fecha:** 2026-12-26 · **Rama leída:** `fase-merchant-sin-permiso-fotos-26dic` (HEAD `275ad199e9`, con cambios sin guardar de otra sesión) · **Quién pidió:** Richard (rehacer el alta con el mínimo de pasos).

> **Sin [REA] en esta ficha.** En esta computadora REA no está disponible (no hay servidor MCP `rea`, ni comando `rea`, ni paquete ya descargado). No se descargó nada. Todo es [OBS], [DOC], [INF] o [NV]. No hay paquete `evidencia-rea-*.json`. Falta correr REA sobre nuestra app antes de tocar el código.

## 1. Referencia estudiada

| Referencia                         | Qué se miró                                                                                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| DoorDash Merchant (incluye retail) | Página de registro, centro de aprendizaje, ayuda «dónde voy en el alta», tiendas                                                                    |
| Uber Eats Manager                  | Portada de comercios, preguntas frecuentes, ayuda del alta y del catálogo, términos de EE. UU.                                                      |
| Rappi Aliados (MX, CO)             | Páginas «registra tu restaurante»                                                                                                                   |
| PedidosYa Venezuela                | Página de socios (vista por el buscador; la lectura directa respondió 403 y no se insistió)                                                         |
| Yummy (Venezuela)                  | Artículo de ayuda para aliados                                                                                                                      |
| Instacart                          | Documentación pública de catálogo                                                                                                                   |
| Estudios de Richard                | `Estudio_Delivery_Tumbite.pdf` (pág. de arranque y alta) y `Estudio-plataforma-de-comida-DoorDash-Uber-Eats-Rappi.pdf` (tabla de alta y activación) |
| Lo nuestro                         | Código de `apps/restaurante`, `packages/movil/src/Acceso.tsx`, servidor, y la página pública del sitio de pruebas `/es/restaurants`                 |

Fuentes:

- DD1 https://merchants.doordash.com/en-us/signup
- DD2 https://merchants.doordash.com/en-us/learning-center/get-started-on-doordash
- DD3 https://help.doordash.com/en-us/merchants/article/how-do-i-know-where-i-am-in-the-doordash-onboarding-process
- DD4 https://merchants.doordash.com/en-us/learning-center/setup-your-store
- DD5 https://merchants.doordash.com/en-us/business/retail
- DD6 https://developer.doordash.com/en-US/docs/marketplace/inventory_feed_integration/how_it_works/
- UE1 https://help.uber.com/en/merchants-and-restaurants/article/setting-up-your-restaurant-on-uber-eats-for-merchants?nodeId=a8d35265-e0fb-4f1f-80e3-c9bda184002b
- UE2 https://merchants.ubereats.com/us/en/faq/
- UE3 https://help.uber.com/en/merchants-and-restaurants/article/what-is-catalog-manager-and-how-does-it-work?nodeId=0dbfb68d-3ca3-4e50-8ba0-7e54069982dc
- UE4 https://www.uber.com/legal/uber-eats/terms/en-us
- UE5 https://merchants.ubereats.com/us/en/
- RA1 https://merchants.rappi.com/es-mx/restaurants
- RA2 https://merchants.rappi.com/es-co/unirse-rappi-como-restaurante
- PY1 https://socios.pedidosya.com.ve/es
- YU1 https://ayuda.yummysuperapp.com/es/como-hago-para-que-mi-comercio-sea-aliado-de-yummy-rJT_n0Uwn
- IC1 https://docs.instacart.com/catalog/get_started/onboarding
- LA1 https://orderlift.io/guides/launching-a-restaurant-on-delivery-apps (guía de un tercero)

## 2. Evidencia y sus limitaciones

### P1. Pasos, datos y qué se deja para después

- DoorDash: antes del formulario solo se elige el tipo de negocio; luego «datos básicos» y un especialista acompaña. [OBS] DD1. La guía lista 7 pasos: datos del negocio, cuenta, cómo recibir pedidos, horario y dirección, menú, plan y banco. Pide razón legal, número fiscal, nombre y fecha de nacimiento del dueño, cuenta bancaria, menú y fotos. [DOC] DD2.
- DoorDash deja para después: cambiar el método de recibir pedidos, el plan, y agregar o editar menú, fotos y promociones. [DOC] DD2.
- Para encender: menú creado, banco verificado y forma de recibir pedidos lista. Se puede fijar fecha de apertura. [DOC] DD3.
- Uber Eats: buscar el local por nombre o dirección (rellena datos), contacto y cuenta; después 7 pasos: recibir pedidos, menú, banco, impuestos, documentos, plan y seguridad. [DOC] UE1. La portada muestra una sola casilla: «nombre o dirección del local». [OBS] UE5.
- Rappi MX: 3 pasos (registrar, armar tienda y menú, activarse). Pide documentos bancarios, fiscales e identidad, **al menos 15 productos con foto, nombre, descripción, ingredientes y precio**, logo y portada. [OBS] RA1.
- PedidosYa VE: formulario, documento de identidad o fiscal, comprobante bancario, imagen del menú y contrato; cuestionario de identificación. [DOC] PY1 (por buscador).
- Yummy: el artículo oficial remite a un formulario externo; no se pudo leer el detalle. [DOC] YU1 / [NV].

### P2. Carga del menú y tiempo de activación

- DoorDash: el comercio entrega enlace, PDF o foto, o lo arma en el portal; la página de registro dice que **DoorDash arma el menú** y trae fotos y horario solo. [OBS] DD1. El seguimiento avisa «tu menú está listo para revisar». [DOC] DD3. Activación típica 1 a 5 días. [DOC] DD2.
- Uber Eats: enlace, foto o PDF del menú; cada artículo con nombre y precio. [DOC] UE1. No publica un plazo fijo. [DOC] UE2.
- Rappi: «en 5 días» con todo entregado; registro de unos 30 minutos y opción de asesor por WhatsApp. [OBS] RA1.
- PedidosYa VE: 24 a 72 horas hábiles. [DOC] PY1.
- Estudios de Richard: la carga del menú es la fricción número uno y proponen «alta asistida» (la plataforma sube menú y fotos). [DOC] `Estudio_Delivery_Tumbite.pdf`.

### P3. Qué se explica antes de pedir datos (estructura, no texto)

- DoorDash: (1) cuánto cuesta empezar y que solo se paga con pedidos; (2) sin cargos fijos; (3) prueba con comisión cero; (4) sin contrato largo; (5) un botón. [OBS] DD1.
- Rappi: (1) promesa de rapidez; (2) primer mes sin comisión; (3) formulario o asesor; (4) cuánto tarda; (5) 3 pasos; (6) qué tener a mano. [OBS] RA1.
- Uber Eats: titular, una casilla y un botón. [OBS] UE5.
- Nosotros en la web: comisión, publicidad, sin contratos largos, herramientas, cobro y acompañamiento del Gerente de Zona. [OBS] `staging.tumbite.com/es/restaurants`. **En la app Merchant no se dice nada de eso**: la portada es el logo y «Restaurante» (`apps/restaurante/src/app/index.tsx`, `Portada`). [INF] del código.

### P4. Avance y comercio que no sube el menú

- DoorDash: rastreador de activación en la página de inicio, con cada paso, lo que está trabado y correos cuando el menú está listo. [DOC] DD3. Especialista de alta asignado. [OBS] DD1.
- DoorDash: lista «lo esencial» para el primer pedido (portada, logo, 2 o más fotos, 5 o más descripciones, horario, teléfono). [DOC] DD4.
- Uber Eats: el panel muestra tareas pendientes, datos faltantes y estado de documentos. [DOC] UE1.
- Recordatorios o llamadas al que abandona: ninguna referencia los publica. [NV].

### P5. Contratos y permisos dentro del alta

- Uber Eats: el acuerdo se acepta con un clic, firmando, **o al aceptar el primer pedido**. [DOC] UE4. En el alta hay casilla de certificación de datos fiscales. [DOC] UE1.
- DoorDash: en la primera pantalla solo una línea bajo el botón (consentimiento de mensajes comerciales), sin casilla aparte. [OBS] DD1. Momento del acuerdo de comercio: [NV].
- PedidosYa VE: contrato generado y firmado durante el registro. [DOC] PY1.
- Rappi: aceptar términos al crear la cuenta. [DOC] (resumen del buscador, sin lectura directa del formulario).
- Permiso para leer fotos con un tercero: en iPhone, Apple 5.1.2(i) pide permiso explícito (así quedó en C-PERMISO-IA-COMERCIO). En Android y web la orden de Richard es quitarlo.

### P6. Negocios que no son restaurantes

- DoorDash retail: elegir tipo al inicio; productos con foto, descripción y precio; inventario; conexión con Shopify. La página dice **mínimo 250 productos** y local físico en EE. UU. [DOC] DD5. Catálogo por archivo con código de barras para cadenas. [DOC] DD6.
- Uber Eats: **buscar por nombre o código de barras en un catálogo común**; si aparece, solo se pone precio, disponibilidad y pasillo; si no, se crea. [DOC] UE3.
- Instacart: sin registro autoservicio; catálogo por archivos con un representante. [DOC] IC1.
- Rappi Turbo y Mercado Libre: no se estudiaron a fondo. [NV].

### P7. Promociones de lanzamiento (Starfood)

- DoorDash: comisión 0 % de 7 a 30 días según plan. [DOC] DD2.
- Uber Eats: 30 días sin comisión en ciertos planes desde el primer viaje [DOC] UE4; aparece como «Nuevo» en la portada 2 semanas [DOC] UE2; ofertas **cofinanciadas** por la plataforma con anexo escrito, y el comercio cobra el precio completo por la parte que pone la plataforma [DOC] UE4.
- Rappi: primer mes sin comisión. [OBS] RA1.
- «La plataforma compra combos y regala cupones para posicionar al local»: **no se encontró en ninguna referencia**. [NV]. Lo más cercano es la oferta cofinanciada de Uber y el impulso a locales nuevos (LA1, tercero). Starfood es propio; no es un estándar copiado.
- Ya tenemos el motor: el **cupón de comida** (C-CUPON-COMIDA, `apps/servidor/src/cuponesComida.ts`): Divoox le compra la comida al restaurante, el cupón paga la comida y nunca la carrera. Tope de 20 US$ por cupón y 100 por lote.

### Límites de la evidencia

- Las páginas se leyeron con un lector que resume; no hay capturas guardadas (solo se podía escribir este archivo).
- No se creó ninguna cuenta: las pantallas internas de todos son [NV].
- No se escribió nada en el sitio de pruebas ni se recorrió nuestra app en vivo. Los conteos de pantallas y toques nuestros salen del código [INF], no de una medición.
- El código cambiaba mientras se leía: los números de línea pueden moverse.

## 3. Diagrama técnico (flujos)

```mermaid
flowchart LR
  subgraph DoorDash
    D1[Tipo de negocio OBS] --> D2[Datos básicos OBS] --> D3[Cuenta DOC] --> D4[Menú: enlace, PDF, foto, o lo arman OBS] --> D5[Plan y banco DOC] --> D6[Rastreador de activación DOC] --> D7[En vivo 1 a 5 días DOC]
  end
```

```mermaid
flowchart LR
  subgraph UberEats
    U1[Buscar local por nombre DOC] --> U2[Cuenta DOC] --> U3[Recibir pedidos DOC] --> U4[Menú DOC] --> U5[Banco e impuestos DOC] --> U6[Documentos DOC] --> U7[Plan DOC] --> U8[Pendientes en el panel DOC]
  end
```

```mermaid
flowchart LR
  subgraph Rappi
    R1[0 % el primer mes OBS] --> R2[Formulario o asesor OBS] --> R3[Documentos OBS] --> R4[15 productos, logo y portada OBS] --> R5[Activo en unos 5 días OBS]
  end
  subgraph PedidosYa VE
    P1[Formulario DOC] --> P2[Documento, banco, imagen del menú DOC] --> P3[Contrato DOC] --> P4[24 a 72 h DOC]
  end
```

```mermaid
flowchart TD
  subgraph Merchant hoy - INF del código
    A[Entrar] --> B[Crear cuenta: nombre, correo, celular opcional, clave, casilla de términos]
    B --> C[Revisa tus datos]
    C --> E[Código del celular]
    E --> F[Código del correo]
    F --> G[Alta: tipo, nombre, dirección]
    G --> H[2/5 Carta]
    H --> I[3/5 Portada]
    I --> J[4/5 Horario]
    J --> K[5/5 Encender]
    K --> L{Revisor}
    L -->|completo| M[Encendido]
    L -->|falta| I
    L -->|duda| N[Equipo]
  end
```

```mermaid
flowchart TD
  subgraph Propuesta
    a[Portada: qué ganas, 3 líneas] --> b[Cuenta: nombre, celular, correo, clave]
    b --> c[Un código]
    c --> d[Busca tu negocio: nombre, dirección y tipo]
    d --> e{Tu carta}
    e -->|foto de la carta| f[Revisar y publicar]
    e -->|que me la armen| g[Caso para el equipo]
    e -->|una por una| f
    f --> h[Encender: portada y horario ya puestos]
    g --> i[Lista «Te falta esto para abrir»]
    h --> i
  end
```

## 4. Comparación con Tumbite

| Hallazgo                                      | Tumbite hoy (archivo:línea)                                                                                                     | Veredicto                                                                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Alta corta del negocio                        | `AltaRapida.tsx:72-216`: tipo, nombre, dirección, teléfono opcional                                                             | ✅ más corta que las referencias                                                             |
| Buscar el local por nombre y prellenar (Uber) | `AltaRapida.tsx:182` solo sugiere direcciones                                                                                   | ❌                                                                                           |
| Carta por foto                                | `CargaRapida.tsx` (`leerCarta`, tarjeta «¿Tienes tu carta impresa?»)                                                            | 🟡 está **al final** de la pantalla, debajo del formulario a mano; una sola foto por lectura |
| La plataforma arma el menú (DoorDash)         | El equipo puede desde el panel (C-COMERCIO-SIN-CARTA); la app no lo ofrece                                                      | ❌ el comercio no lo puede pedir                                                             |
| Explicar antes de pedir datos                 | `app/index.tsx` (`Portada`): solo logo                                                                                          | ❌ en la app; ✅ en la web                                                                   |
| Celular y confirmación                        | `Acceso.tsx` (celular opcional para comercio) y `app/index.tsx:47-48` (dos puertas)                                             | 🟡 puede pedir el celular dos veces y manda dos códigos                                      |
| Aceptación                                    | `Acceso.tsx:740` casilla obligatoria (`:438`) y «Revisa tus datos» (`:444`)                                                     | 🟡 una casilla y una pantalla de más                                                         |
| Rastreador de avance                          | `Asistente.tsx:197` barra de 5; `Inicio.tsx:1101` tarjeta genérica; `Inicio.tsx:1015` lista sin portada y sin toques            | 🟡                                                                                           |
| Portada y requisitos                          | `revisorComercios.ts:116` la exige para aprobar; `activacion.ts` no la lista; `Asistente.tsx:279` deja saltarla con «Siguiente» | 🟡 el comercio se entera al final                                                            |
| Encender sin productos                        | «Siguiente» deja pasar con la carta vacía; `encender` la rechaza (`catalogo.ts:990`)                                            | 🟡                                                                                           |
| Recordatorios al que no sube carta            | `comercioSinCarta.ts`: aviso, correo y WhatsApp, 4 veces cada 48 h                                                              | ✅ (mejor que lo publicado por las referencias)                                              |
| Ayuda de una persona                          | Gerente de Zona ve quién no subió carta (C-COMERCIOS-DEL-GERENTE)                                                               | ✅ por dentro; ❌ el comercio no ve a quién llamar                                           |
| Aprobación                                    | `revisorComercios.ts` aprueba solo lo completo                                                                                  | ✅ minutos frente a 1–5 días                                                                 |
| Sin banco ni fiscal para empezar              | `activacion.ts`: cobro recomendado, no obligatorio                                                                              | ✅                                                                                           |
| Tienda: código de barras y Excel              | `Catalogo.tsx` (escáner y «Subir Excel o CSV»)                                                                                  | 🟡 escanear llena el código, no se vio que traiga nombre ni foto [INF]                       |
| Lanzamiento con cupones                       | `cuponesComida.ts` (solo lo crea el equipo); nada en Merchant                                                                   | 🟡 motor listo, sin Starfood                                                                 |
| Sello «Nuevo» y destacado (Uber)              | No se revisó la app del cliente                                                                                                 | [NV]                                                                                         |

### Brechas por orden de impacto, con propuesta

Toques = toques en pantalla, sin contar lo que se teclea. Son estimados [INF].

1. **«Que me la armen» no existe en la app.** En el paso de la carta, segundo botón: «Envíanos la foto y la armamos por ti». Toques: 3 (botón, tomar foto, enviar). Crea un caso para el equipo o el Gerente; el comercio ve «Estamos armando tu carta. Te avisamos para que la revises.» Se publica solo con su «Publicar».
2. **La foto de la carta está escondida.** Primera pantalla del paso: botón grande «Tomar foto de tu carta»; debajo «Elegir de la galería», «Que la armen por mí», «Escribir uno por uno». Permitir varias páginas («Agregar otra página»). Toques: 3 hasta la revisión.
3. **Dos códigos y celular opcional.** Celular obligatorio en el registro y un solo código (celular) para entrar; el correo se confirma antes de «Encender». Toques: 1 pantalla menos. **Choca con la orden del 21 dic (C-COMERCIO-CONTACTOS: celular y correo antes de entrar): lo decide Richard.**
4. **Casilla y «Revisa tus datos».** Cambiar la casilla por una línea bajo el botón: «Al crear tu cuenta aceptas los Términos y la Privacidad.» y crear sin pantalla de revisión (el aviso de correo mal escrito va junto a la casilla). Toques: 2 menos. Antes, visto bueno del auditor de tiendas; el texto legal lo decide Richard.
5. **El bloqueo se descubre al final (portada y carta).** La portada se pone sola con la primera foto de producto («Usamos esta como portada. Cambiarla»). Horario ya guardado por defecto y editable. Encender queda en 1 toque.
6. **No hay una lista única de pendientes.** Tarjeta fija en Inicio: «Te falta esto para abrir (2)», cada renglón tocable lleva a su pantalla; lo hecho con marca; abajo «Hablar con soporte». Misma fuente para app, recordatorios y vista del Gerente. Toques: 1 hasta lo que falta.
7. **La app no dice qué gana el comercio.** En la portada de acceso, tres líneas: «Apareces en Divoox para los clientes de tu zona.» · «Solo pagas comisión cuando vendes.» · «Sube tu carta con una foto y abre hoy.» La comisión en número sale del servidor según la zona, nunca fija. No prometer «hoy» donde el servicio no esté abierto. Toques: 0.
8. **Tres datos que se pueden buscar.** «Busca tu negocio»: elige y se llenan nombre, dirección, punto, teléfono y tipo; «No aparece» abre lo actual. Toques: 3. Requiere medir el costo de la búsqueda de lugares y respetar los topes.
9. **Starfood no existe para el comercio** (detalle abajo).
10. **Tiendas sin catálogo común.** Al escanear, buscar el código en los productos ya cargados por otros comercios y traer nombre y foto; el comercio solo pone precio. Toques: 2 por producto. Solo cuando Tiendas esté abierto (C-MERCHANT-SIN-DORMIDOS).

## 5. Decisión de implementación

**Qué se reutiliza:** `AltaRapida`, `CargaRapida`, `Asistente`, revisor de comercios, recordatorios, cupón de comida. No se reconstruye nada.

**Orden propuesto:**

1. Sin dependencias: brechas 2, 5, 6 y 7.
2. Con pieza de servidor: brechas 1 y 8.
3. Con decisión de Richard: brechas 3, 4 y 9.
4. Cuando abran las tiendas: brecha 10.

**Qué no se copia:** pedir banco, número fiscal o plan para empezar; mínimo de 15 o 250 productos; contrato firmado en el alta.

**Qué no se toca (candados):** C-CARTA-FACIL (solo nombre y precio; nada se publica sin revisión), C-PERMISO-IA-COMERCIO en iPhone, C-ALTA-CON-PUNTO, C-DIRECCION-SUGERENCIAS, C-MERCHANT-SIN-DORMIDOS (nada dormido para Apple), C-SIN-PROMESA-REGALO (leerlo antes de anunciar cupones).

**Riesgo:** Apple tiene historial con Divoox Merchant; el registro se dejó sin pasos por ese caso (`Acceso.tsx`, comentario de C-FORMULARIO-POR-PASOS). Todo cambio del alta pasa por el auditor de tiendas.

### Starfood (propuesta, no es estándar del mercado)

Cómo se le dice al comercio (estructura tomada de P3: qué gana, cuánto pone, qué hace Divoox, qué pasa después):

- Título: «Lanza tu local con Starfood»
- «Divoox te compra entre 10 y 30 combos.»
- «Tú pones el combo a precio de costo, de 3 a 4 dólares.»
- «Regalamos cupones en tu zona y ponemos motos frente a tu local.»
- «El cliente paga solo la carrera.»
- Botón «Quiero Starfood» → elegir o crear el combo (foto y precio) → «Enviar». Toques: 3.
- Estados visibles: «Recibido» → «Fecha confirmada» → «En marcha: N de M combos» → «Resultado: pedidos, clientes nuevos».

Cómo se le dice al cliente: «Combo de <local> por cuenta de Divoox. Pagas solo la carrera.» con «Cupos limitados» y fecha de vencimiento reales.

Antes de construir:

- 👤 Richard: presupuesto, cuándo y cómo se le paga al comercio, moneda y ciudades. Es dinero.
- 👤 Richard: condiciones escritas cortas con el comercio (Uber usa un anexo firmado para ofertas cofinanciadas, UE4). Choca con «nada de firmar»: decide él si basta el botón «Quiero Starfood».
- El pago al restaurante se registra y se prueba de punta a punta antes de anunciarlo.
- El cupón de comida hoy existe en países con pago directo al restaurante.
- Motos paradas frente al local: permisos y pago a conductores, [NV].
- El nombre «Starfood» no se buscó en registros de marca, [NV].

## 6. Pruebas de aceptación

Cada una primero en rojo.

1. En el paso de la carta, a 375 px, «Tomar foto de tu carta» y «Que la armen por mí» se ven sin deslizar.
2. «Que la armen por mí» crea un caso visible para el equipo y el Gerente de esa ciudad; nada se publica sin el toque del comercio.
3. Con un producto con foto y sin portada, el comercio queda con portada y puede encender.
4. «Te falta esto para abrir» muestra exactamente lo que `encender` devuelve en `faltan`; cada renglón abre su pantalla.
5. Del primer toque a «Encender» con carta por foto: medido en teléfono real, con meta de menos de 3 minutos y 15 toques.
6. La portada de acceso muestra las tres líneas en español e inglés, sin nombrar países ni proveedores, y con la comisión del servidor.
7. (Si Richard aprueba) una sola confirmación por código antes de entrar; el correo se exige antes de encender.
8. En Android y web no aparece ningún aviso de permiso antes de leer la foto; en iPhone sigue.
9. Staging con Stripe en modo prueba; guía de Docs en español e inglés con capturas reales; APTO del auditor de tiendas.
10. REA sobre nuestra app (red y almacenamiento del alta) antes y después, con su paquete de evidencia, cuando esté disponible.

## Tarea para la fila (no se anotó en `FILA.md`; el encargo pidió un solo archivo)

`[para: desarrollador]` Rehacer el alta de Merchant según la sección 5, empezando por las brechas 2, 5, 6 y 7: son las que quitan pasos sin depender de nadie.
