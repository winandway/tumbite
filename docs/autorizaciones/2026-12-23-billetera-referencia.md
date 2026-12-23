# Autorización: billetera · fase-referencia-unica-retiros-23dic (commits 25e45521da y 600ddb776b)

Módulo: billetera
Tipo: normal
Autor: sesión «Driver señal» (rama fase-referencia-unica-retiros-23dic)
Ordenó: Gerencia
Cita: «pagarRetiroPagoMovil (retirosPagoMovil.ts) guarda la referencia sin mirar si ese Gerente ya la usó en otro retiro. En la prueba, una sola referencia pagó dos retiros; en producción ya pasó una vez… La comprobación va en la MISMA sentencia que paga… No pongas un índice único.»
Commit: 600ddb776b

## Qué se cambia

Al marcar pagado un retiro, la misma sentencia que paga mira si ese Gerente ya usó esa referencia en otro retiro pagado. Compara la referencia limpia: sin espacios, puntos ni guiones, y sin ceros delante. Si ya la usó, el retiro sigue por pagar y el Gerente lee «Esa referencia ya la usaste en otro retiro. Revisa el número en el comprobante de este pago.».

Si toca «El número es correcto», el retiro se marca pagado con la marca de revisión «referencia_repetida». Así no cuenta como válido en su caja hasta que el equipo lo mire. Repetir el mismo pago porque se perdió la respuesta sigue devolviendo el mismo retiro. No hay índice único y no se tocan los datos que ya existen.

Fuera del módulo congelado, el commit también cambia:

- la ruta, que acepta `confirmarReferencia`;
- el mensaje en inglés;
- la pantalla del Gerente, con el botón;
- la caja del equipo, con la nota;
- la guía de Docs;
- las pruebas y el candado C-REFERENCIA-UNICA-RETIRO.

El segundo commit, 600ddb776b, recoge lo que vio el suplente del dueño. Un pago confirmado con «El número es correcto» igual resta del fondo en bolívares mientras el equipo lo revisa, porque el dinero salió del fondo. Si el equipo dice «No coincide», vuelve. Resta en la sentencia (`sqlFondoBsDisponible`) y en `fondoBsDelGerente`. Los tabuladores pegados en la referencia se guardan como espacios.

La referencia sigue siendo opcional, como hoy. Un retiro sin referencia no se compara con nada.

Lo del módulo congelado (primer commit; el segundo toca fondoBsGerente.ts y retirosPagoMovil.ts, en `git diff 25e45521da 600ddb776b`):

```diff
diff --git a/apps/servidor/src/cajaGerente.ts b/apps/servidor/src/cajaGerente.ts
--- a/apps/servidor/src/cajaGerente.ts
+++ b/apps/servidor/src/cajaGerente.ts
@@ -2,6 +2,7 @@ import {
   type estadoCaptura as EstadoCapturaFn,
   esperadoDelPago,
   estadoCaptura,
+  REVISION_REFERENCIA_REPETIDA,
 } from './retirosPagoMovil';
 import { zonaRealSql } from './cuentaPais';
 import { fondoBsDelGerente } from './fondoBsGerente';
@@ -69,6 +70,8 @@ export type LineaPago = {
   montoCaptura: number | null;
   referencia: string;
   estado: EstadoCaptura;
+  /** C-REFERENCIA-UNICA-RETIRO: en revisión porque ese Gerente ya había usado esa referencia. */
+  referenciaRepetida?: boolean;
   captura: string | null;
 };

@@ -174,6 +177,8 @@ export async function cajaDelGerente(db: D1Database, agenteId: string) {
     montoCaptura: r.monto_captura == null ? null : Number(r.monto_captura),
     referencia: r.referencia,
     estado: estadoCaptura(r),
+    // C-REFERENCIA-UNICA-RETIRO: en revisión porque ese Gerente ya había usado esa referencia.
+    referenciaRepetida: r.revision === REVISION_REFERENCIA_REPETIDA,
     captura: `/datos/admin/retiros-pago-movil/${r.id}/captura`,
   }));
   for (const c of (efectivo?.results ?? []) as {
diff --git a/apps/servidor/src/retirosPagoMovil.ts b/apps/servidor/src/retirosPagoMovil.ts
--- a/apps/servidor/src/retirosPagoMovil.ts
+++ b/apps/servidor/src/retirosPagoMovil.ts
@@ -141,6 +141,21 @@ export function capturaCoincide(esperado: number, enCaptura: number | null) {
   if (enCaptura == null || enCaptura <= 0) return false;
   return Math.abs(enCaptura - esperado) <= Math.max(100, Math.round(esperado * 0.005));
 }
+/**
+ * C-REFERENCIA-UNICA-RETIRO (23 dic 2026, Gerencia): la referencia de un pago, limpia para comparar:
+ * sin espacios, puntos ni guiones, en mayúsculas y sin ceros delante («0012-3456» = «123456»).
+ * `sqlReferenciaLimpia` hace lo mismo en la base, sobre una columna.
+ */
+export const referenciaLimpia = (ref: string) =>
+  ref
+    .toUpperCase()
+    .replace(/[\s.-]/g, '')
+    .replace(/^0+/, '');
+const sqlReferenciaLimpia = (col: string) =>
+  `ltrim(replace(replace(replace(upper(trim(${col})), ' ', ''), '.', ''), '-', ''), '0')`;
+/** Marca de un retiro pagado con una referencia que ese Gerente ya usó: queda en revisión del equipo. */
+export const REVISION_REFERENCIA_REPETIDA = 'referencia_repetida';
+
 /** Cómo cuenta un retiro pagado en la caja del Gerente: válido, en revisión o rechazado por el equipo. */
 export function estadoCaptura(f: {
   monto: number;
@@ -150,6 +165,8 @@ export function estadoCaptura(f: {
 }): 'coincide' | 'revisar' | 'no_coincide' {
   if (f.revision === 'ok') return 'coincide';
   if (f.revision === 'no_coincide') return 'no_coincide';
+  // Pagado con una referencia que ya usó en otro retiro: no cuenta como válido hasta que el equipo lo mire.
+  if (f.revision === REVISION_REFERENCIA_REPETIDA) return 'revisar';
   return capturaCoincide(
     esperadoDelPago(f),
     f.monto_captura == null ? null : Number(f.monto_captura),
@@ -374,12 +391,21 @@ export const prefijoCaptura = (id: string) => `retiro-pm/${id}/`;
  * Marcar pagado: UNA sentencia que solo entra si el retiro sigue por pagar, es de su zona y la
  * captura es de ese retiro y existe. Repetir el toque (respuesta perdida) devuelve el mismo retiro
  * sin mover nada; otro Gerente que lo intente después recibe «ya se pagó».
+ * C-REFERENCIA-UNICA-RETIRO: en esa misma sentencia, una referencia que el Gerente ya usó en otro retiro
+ * pagado no lo marca pagado. Con `confirmarReferencia` («El número es correcto»: dos bancos pueden
+ * repetir un número corto) sí se marca, pero queda en revisión del equipo y no cuenta como válido.
  */
 export async function pagarRetiroPagoMovil(
   env: Env,
   db: D1Database,
   a: Agente,
-  p: { id: string; captura: string; referencia: string; montoCaptura: number },
+  p: {
+    id: string;
+    captura: string;
+    referencia: string;
+    montoCaptura: number;
+    confirmarReferencia?: boolean;
+  },
 ) {
   if (a.estado !== 'activo')
     throw new ErrorDatos('Tu cuenta está suspendida. Habla con Divoox.', undefined, 403);
@@ -403,21 +429,28 @@ export async function pagarRetiroPagoMovil(
   // C-CAJA-SIN-NEGATIVO: en un país donde el Gerente paga de su fondo en bolívares, el retiro solo
   // se marca pagado si ese fondo lo cubre, en la MISMA sentencia (nada de pagos «de su bolsillo»).
   const conFondo = f.pais === 'VE' && enBs != null;
+  const referencia = p.referencia.trim().slice(0, 40);
+  const limpia = referenciaLimpia(referencia);
+  const repetida = `?11 <> '' AND EXISTS (SELECT 1 FROM retiros_pago_movil o
+      WHERE o.agente_id = ?1 AND o.estado = 'pagado' AND o.id <> ?6
+        AND ${sqlReferenciaLimpia('o.referencia')} = ?11)`;
   const r = await db
     .prepare(
       `UPDATE retiros_pago_movil SET estado = 'pagado', agente_id = ?1, captura = ?2, referencia = ?3,
               pago_tasa = ?4, pago_monto_local = ?5, monto_captura = ?8,
+              revision = CASE WHEN ${repetida} THEN '${REVISION_REFERENCIA_REPETIDA}' ELSE revision END,
               pagado_en = ${ahoraSql}, cerrado_en = ${ahoraSql}
         WHERE id = ?6 AND zona_id = ?7 AND estado = 'pendiente'
           AND EXISTS (SELECT 1 FROM agentes g WHERE g.id = ?1 AND g.estado = 'activo')
           AND NOT EXISTS (SELECT 1 FROM usuarios u WHERE u.id = retiros_pago_movil.conductor_id
                             AND ${sqlDeRevision('u', '?9')})
-          AND (?10 = 0 OR ${sqlFondoBsDisponible('?1')} >= ?5)`,
+          AND (?10 = 0 OR ${sqlFondoBsDisponible('?1')} >= ?5)
+          AND (?12 = 1 OR NOT (${repetida}))`,
     )
     .bind(
       a.id,
       clave,
-      p.referencia.trim().slice(0, 40),
+      referencia,
       tasa?.tasa ?? null,
       enBs,
       p.id,
@@ -425,6 +458,8 @@ export async function pagarRetiroPagoMovil(
       p.montoCaptura,
       extra,
       conFondo ? 1 : 0,
+      limpia,
+      p.confirmarReferencia ? 1 : 0,
     )
     .run();
   const ahora = await retiroDeZona(db, a, p.id, extra);
@@ -433,6 +468,23 @@ export async function pagarRetiroPagoMovil(
     if (ahora.estado === 'pagado' && ahora.agente_id === a.id) return aRetiro(ahora);
     if (ahora.estado === 'pagado')
       throw new ErrorDatos('Ese retiro ya se pagó. No transfieras otra vez.', undefined, 409);
+    if (ahora.estado === 'pendiente' && !p.confirmarReferencia && limpia) {
+      const usada = await db
+        .prepare(
+          `SELECT 1 AS si FROM retiros_pago_movil o
+            WHERE o.agente_id = ?1 AND o.estado = 'pagado' AND o.id <> ?2
+              AND ${sqlReferenciaLimpia('o.referencia')} = ?3 LIMIT 1`,
+        )
+        .bind(a.id, p.id, limpia)
+        .first<{ si: number }>();
+      if (usada)
+        throw new ErrorDatos(
+          'Esa referencia ya la usaste en otro retiro. Revisa el número en el comprobante de este pago.',
+          'referencia',
+          409,
+          'referencia_repetida',
+        );
+    }
     if (ahora.estado === 'pendiente' && conFondo && enBs != null) {
       const fondo = await fondoBsDelGerente(db, a.id);
       const falta = enBs - fondo.disponible;
```

## Por qué

El mismo número de referencia podía quedar en dos retiros pagados, y la caja contaba los dos como válidos. En producción, el mismo número de referencia apareció en dos retiros. La prueba lo muestra en ROJO con el código de antes: la segunda referencia igual marcaba pagado el otro retiro.

## Riesgo y consecuencias

No cambia montos ni toca el libro, los disparadores o el esquema. En el fondo en bolívares, el pago confirmado resta igual que un pago que cuadra. El equipo puede devolverlo con «No coincide».

Si saliera mal, pueden pasar dos cosas:

- Un Gerente con una referencia nueva que se parece a otra limpia (por ejemplo «0123» y «123») recibe el aviso. Puede seguir con «El número es correcto», y el retiro queda en revisión.
- Un pago confirmado así no cuenta como válido hasta que el equipo lo mire. Su «en revisión» sube mientras tanto.

Las lecturas suman una consulta solo cuando el pago no entró.

## Cómo se vuelve atrás

Se revierten los commits 600ddb776b y 25e45521da y se publica por el tren. Tarda minutos.

Los retiros que quedaron con la marca de revisión siguen pagados. Con el código de antes, esa marca se ignora: el pago vuelve a contar según su captura, como antes. No hay otros datos que limpiar.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: una referencia ya usada deja de marcar pagado otro retiro sin que el Gerente lo confirme, y lo confirmado queda señalado para el equipo y baja el fondo en bolívares como cualquier pago.
Qué puede romper: un número corto legítimo que se repite queda en revisión hasta que el equipo lo mire, y como la referencia sigue siendo opcional, quien la deje en blanco no pasa por la comprobación.
¿Puede esperar a la 1.0?: No, porque en producción el mismo número de referencia apareció en dos retiros y un conductor puede quedarse sin su dinero.
