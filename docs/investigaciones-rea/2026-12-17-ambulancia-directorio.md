# Ficha REA · Alquiler de ambulancia privada (directorio de dueños)

Fecha: 17 dic 2026. Orden de Richard por Gerencia: «meterle un sistema de alquiler de ambulancia, que el que tenga una, pues que la suba y ya». Un dueño de El Vigía ya aceptó: «una aplicación que me llame y ahí establecemos los precios».

## Evidencia y límites

- [REA] `evidencia-rea-ambulancias-2026-12-17.json.gz` (sha256 del JSON sin comprimir: `b46658ed79109987aaedabc7b1539afb100ba6ab0c73d924b2e1e6c91b79e4a3`). Inspección pasiva (`inspect_web_page`) como visitante de tres páginas públicas: Empresite Colombia («Ambulancias», listado por actividad), Priority Ambulance (EE. UU., servicios) y Regional Directory (EE. UU., directorio por estado). La de Empresite salió con secciones filtradas por política de REA: solo cuenta lo que se vio en el título y la URL.
- [DOC] Búsqueda pública: no existe un directorio dominante de ambulancias privadas en Venezuela; los listados de la región (Empresite, Páginas Amarillas) son fichas de empresa con teléfono y dirección. En EE. UU., listas de permisos de condado (San Diego, Pinellas) y Med Transport Finder.
- [NV] Reglas internas de Rappi y de otras apps: no se verificaron. No se usaron cuentas, ni apps de terceros, ni tráfico ajeno.

## Hallazgos

1. [REA] Los directorios son listas por zona (estado, municipio) y cada ficha enseña nombre, teléfono y dirección. El camino principal es LLAMAR; casi ninguno cotiza en línea.
2. [REA] Priority Ambulance enseña el teléfono en la cabecera de cada página y separa «Emergency 911» del resto de servicios (traslado entre centros, silla de ruedas, eventos). La emergencia se manda siempre al 911.
3. [DOC] El precio de una ambulancia privada se acuerda con el prestador (por distancia, tipo de unidad, atención en ruta). Los condados exigen permiso al prestador.
4. [INF] Quien necesita una ambulancia está angustiado: pocas pantallas, el botón de llamar arriba, y sin registros largos.

## Comparación con Tumbite

| Estándar                    | Hoy                 | Decisión                                                                                          |
| --------------------------- | ------------------- | ------------------------------------------------------------------------------------------------- |
| Lista por zona con teléfono | No existe           | Servicio «Ambulancia», solo donde hay una aprobada                                                |
| Botón de llamar             | No existe           | «Llamar» abre el marcador con el número del dueño                                                 |
| Aviso de 911                | No existe           | Línea fija: «En emergencias graves llama también al 911/171»                                      |
| Permiso del prestador       | Papeles de vehículo | Permiso sanitario y seguro obligatorios; entra en «Documentos por revisar»; nunca se aprueba solo |
| Precio                      | —                   | Se acuerda entre las dos partes. Divoox no cobra ni muestra tarifas                               |

## Decisión de arquitectura

- Vehículo tipo carro con carrocería `ambulancia` (sin tipo nuevo en la base). Un vehículo de ambulancia NUNCA es el vehículo activo para repartos ni viajes.
- Servicio `ambulancia` del catálogo, interruptor por zona en «Países y servicios». Se muestra al cliente solo con al menos una ambulancia aprobada y disponible en la zona (C-SOLO-LO-TERMINADO).
- Solicitud: guarda ubicación y celular del cliente, y avisa al dueño. Registro para el superadmin.

## Pruebas de aceptación

Ver C-AMBULANCIA en `docs/candados/C-AMBULANCIA.md`.
