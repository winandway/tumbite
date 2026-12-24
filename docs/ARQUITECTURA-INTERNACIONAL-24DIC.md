# Arquitectura internacional: estado al 24 de diciembre de 2026

Venezuela en sus 25 bases territoriales, el servidor Global y la apertura de Colombia.
Rama: `fase-arquitectura-internacional-24dic` (cortada de main, empujada a GitHub).
País: Venezuela (mudanza), Global y Colombia (ensayos). Nada de esto está en producción.

**Cómo leer este documento.** Cada resultado dice dónde se comprobó:

- **[LOCAL]** prueba en esta computadora, con bases de prueba en memoria y datos sintéticos.
- **[REMOTO]** prueba contra un servicio desplegado (vista previa o Worker de ensayo).
- **[PRODUCCIÓN, SOLO LECTURA]** lectura de la base central real; nunca se escribió.

Una base **creada** no es una base **migrada**. Hoy las 25 bases de estado existen y están vacías
de usuarios reales: ninguna cuenta real se ha mudado.

## 1. Lo recuperado

Estas ramas solo existían en una computadora y ya están dentro de la rama (y en GitHub):

| Rama                                 | Qué trae                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------- |
| `codex/expansion-tres-22dic`         | Inventario ampliado, ensayo de Venezuela, Global y Colombia, conciliación de Carabobo |
| `codex/carabobo-bloqueo-copia-22dic` | Protección contra copias incompletas                                                  |
| `codex/tarifa-celdas-ve-23dic`       | Tarifas en las bases de estado                                                        |

Siguen aparte, en GitHub, sin fusionar: `codex/f13-global-21dic` (ensayos de carga F13, 21 commits)
y `codex/salud-global-colombia-22dic`. No se tocaron: son de otra sesión.

## 2. Inventario (Fase 1)

- **[PRODUCCIÓN, SOLO LECTURA]** La central tiene 541 tablas, 512 índices, 157 disparadores y 4
  vistas. Los nombres de las tablas coinciden exactamente con el esquema de la rama (cero
  diferencias). Son cinco más que las 536 del inventario del 22: `archivos_por_borrar`,
  `contactos_seguimiento_zona`, `revision_gerencia`, `verificacion_segunda_mirada`, `version_usuario`.
- **[REMOTO]** Salud pública: producción y el sitio de pruebas responden 200; los Workers de ensayo
  de Global y de Colombia responden 204 en su ruta de salud y 403 en todo lo demás (cerrados).
- **Bloqueado:** el inventario interno de las cuentas de Cloudflare de Global y de Colombia, y los
  identificadores físicos de las 25 bases en YaDominios. La sesión de Cloudflare de esta computadora
  venció y no hay credencial de lectura guardada para esas cuentas. Con eso también quedan sin
  medir las cuotas y los costos reales de esas cuentas.

## 3. Capacidad (Fase 2)

- **F13.1 [REMOTO], 21 dic:** 300 conductores durante cinco minutos sobre una sola base de vista
  previa. Aprobado: 27.316 peticiones, cero errores, p50 154 ms, p95 664 ms, p99 931 ms.
- **F13.2 [REMOTO], 23 dic:** 500 conductores sobre una sola base. **No se completó.** Tres
  intentos: uno falló al dar de alta; los otros dos se pararon solos a los 33 y 44 segundos por
  respuestas 503 (0,36 % y 0,09 % de las peticiones; p95 743 y 821 ms; p99 1.080 y 946 ms).
- **Conclusión:** una base sostiene 300 conductores a la vez y no sostiene 500. Es justo el motivo
  de repartir Venezuela en 25 bases. Falta el ensayo de 500 repartido en varias bases; el remoto
  necesita credencial de despliegue en la cuenta de ensayos.

## 4. Mudanza de Venezuela (Fase 3)

### 4.1 Clasificación de las 541 tablas

| Destino                                               | Tablas | Regla                                           |
| ----------------------------------------------------- | ------ | ----------------------------------------------- |
| Globales (catálogo que manda la central y se replica) | 46     | `TABLAS_GLOBALES`                               |
| Propias de cada base (no se mudan)                    | 30     | `NO_SE_MUDAN`                                   |
| Del estado, por zona o por su dueño                   | 427    | `zona_id` o referencia a cuenta, pedido, viaje… |
| Viajan enteras como reflejo                           | 4      | `VIAJAN_ENTERAS`                                |
| Se quedan a propósito en la central                   | 34     | `QUEDAN_EN_LA_CENTRAL`, con su motivo           |

Candado C-TODA-TABLA-CON-DESTINO: una tabla nueva sin destino decidido pone la prueba en rojo.

### 4.2 Arreglos hechos esta noche (todos con prueba vista en rojo) **[LOCAL]**

1. **C-CORTE-SIN-ESCRITORES.** Durante el corte de un estado, una cuenta de ese estado que todavía
   entraba por la central podía escribir en la central mientras se copiaba: ese cambio se perdía.
   Ahora la entrada responde 503 con código `estado_en_corte` y «intenta en un minuto» a toda
   escritura de ese estado mientras dura el corte. El guion pone y quita el corte solo.
2. **C-CONFIG-LLEGA-AL-ESTADO.** Ocho tablas de configuración que el equipo edita en la central no
   llegaban a los estados (tarifa de madrugada, política de cancelación, premios por puntos y
   otras). En un estado se habría cobrado la madrugada a precio de día.
3. **C-TODA-TABLA-CON-DESTINO.** Lo oculto por moderación, los correos frenados por rebote, las
   fotos con ubicación y los reportes de contenido ahora llegan al estado; las hijas de casos,
   encuestas, mediciones y postulaciones viajan con su madre.

### 4.3 Conciliación de Carabobo **[PRODUCCIÓN, SOLO LECTURA]**, 24 dic 22:28 UTC

Guion repetible: `scripts/celdas/conciliar-carabobo.mjs` (no guarda ni muestra identidades).

| Medida                                   | Cuentas                         |
| ---------------------------------------- | ------------------------------- |
| Residentes declarados en Carabobo        | 1.823                           |
| Cuentas con zona de Carabobo             | 1.932                           |
| Coinciden por las dos vías               | 1.807                           |
| Con zona y sin residencia declarada      | 125 (121 son cuentas de prueba) |
| Residentes sin zona                      | 16                              |
| Excepciones reales (sin marca de prueba) | 20 (el 22 eran 18)              |

Las 20 excepciones: 16 son clientes residentes sin zona asignada (15 con sesión abierta, ninguno
conductor, ninguno con una operación abierta) y 4 son cuentas con zona de Carabobo sin residencia
declarada (una es conductor). **No se asignó residencia a nadie.** El verificador sigue en
«retener»: Carabobo no se muda hasta que Richard decida esos 20 casos.

Lo que haría el motor con ellos, por diseño: muda por zona, así que las 4 con zona viajarían con
Carabobo y las 16 sin zona se quedarían en la central y pasarían a su estado en su primer pedido
(modo visitante). Esto es lectura del código; falta una prueba que lo demuestre.

### 4.4 Ensayos sintéticos **[LOCAL]**

- Ida y vuelta de Carabobo con interrupción, copia repetida, respaldo y restauración: pasa.
- Lo mismo para los 25 territorios por su región oficial: pasa.
- Ensayo ampliado sobre el esquema vigente: respaldo de 540 tablas, pasa.
- Conjunto de mudanza, celdas, réplica y territorios: 12 archivos, 96 pruebas, todas pasan.

### 4.5 Pendiente antes de un corte real

Estas tablas se quedan en la central, pero alguna ruta atendida en un estado todavía las lee o las
escribe en su propia base. Hay que apuntar ese código a la central antes de encender un estado real:

- `anuncios_estado` y `anuncios_alcance`: el tope de anuncios se contaría por estado, no nacional.
- `correo_cuentas` y `correos_aplazados`: el cupo de correo se contaría por estado.
- `auditoria_admin`: dos piezas la usan como marca de «ya hecho» desde cualquier base.
- `saldo_cargas_masivas` y `tandas_verificar_celular`: lanzadas en la central no alcanzan a las
  cuentas ya mudadas.
- `casos_dinero` y `revision_gerencia`: bandejas del equipo; comprobar que solo se abren en la central.
- `medidor_bases`: mediría todas las bases desde cada estado.
- La aprobación de una encuesta de tabulador por el Gerente escribe en un catálogo global desde su
  estado; la réplica lo borraría. El enlace público de votación entra sin sesión por la central.
- La clave de configuración de usos del modo destino por país no está en la lista global.
- El reloj de la central sigue corriendo durante un corte: el corte real se hace fuera de la hora
  de cobros y copias. Falta comprobar en las tres apps que el aviso `estado_en_corte` se muestra bien.

### 4.6 Procedimiento por estado (repetible para los 25)

Guion: `scripts/celdas/mudar-estado.mjs`, contra la ruta interna de mudanza. Requiere autorización
expresa de Richard para cada estado real.

1. **Antes:** conciliación del estado en «aprobado», respaldo de la central del día, fuera de la
   hora de cobros.
2. **Ensayo** (`ensayo`): plan, copia y verificación sin encender nada. Sin diferencias, saldos
   iguales y sin dinero ajeno.
3. **Encender** (`encender`): pone el corte, copia lo último, verifica, cambia el directorio y las
   sesiones.
4. **Observación:** el estado atiende desde su base; la central conserva su copia. Se vigila la
   salud, los errores y el dinero.
5. **Terminar** (`terminar`): retira de la central lo mudado y quita el corte.
6. **Reversión** (`vuelta`): devuelve todo a la central con la misma verificación. `liberar` quita
   un corte que quedó puesto por una interrupción.

## 5. Global y pasaporte (Fase 4) — por completar en este documento

## 6. Colombia y Santa Marta (Fase 5) — por completar en este documento

## 7. Lo que solo Richard puede dar

- Acceso de lectura a las cuentas de Cloudflare de Global y de Colombia y a los identificadores de
  las 25 bases (destraba inventario interno, cuotas, costos y los ensayos remotos).
- Decisión sobre las 20 excepciones de Carabobo.
- Autorización para llevar esta rama a main, para el primer corte real y para abrir Colombia.
