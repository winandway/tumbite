## C-CAJA-SIN-NEGATIVO · el Gerente solo paga con el fondo que tiene (9 dic 2026, orden de Richard vía Gerencia) — Venezuela (todo país donde el Gerente paga de su fondo en bolívares) · servidor, superadmin y panel del Gerente

- **Qué se rompió:** Yuswaldo (Guayana) quedó con el fondo en −14.438,55 Bs. Pagó tres retiros antes de que Divoox le cargara fondo, y el servidor lo dejaba.
- **Causa real:** `pagarRetiroPagoMovil` no miraba el fondo en bolívares, y en `pagarCobro` la cuenta del fondo iba aparte, antes de la sentencia: dos toques a la vez podían pagar dos veces con el mismo fondo.
- **Qué se hizo:**
  - `sqlFondoBsDisponible` (en `fondoBsGerente.ts`) es el MISMO «disponible» de `fondoBsDelGerente`, en SQL, dentro del UPDATE que marca pagado el retiro o el código.
  - Si no alcanza, el retiro sigue «pendiente» y no se resta nada. `avisarFaltaFondo` deja una alerta en `agente_alertas` (tipo `fondo_bajo`, objeto `falta:<id>` o `moneda:<id>`, una por pago y por día) y avisa al Gerente a su celular.
  - La campana del superadmin trae el tipo `caja` (`avisosSuperadmin`, que lleva a /agents).
  - `agentes.aviso_fondo_bs` (en COLUMNAS): «Avisarme cuando el fondo baje de» en bolívares, con su ruta `PUT /admin/agentes/:id/aviso-fondo-bs`. Sin valor se usa el de dólares a la tasa del día.
  - En la caja del superadmin, `deuda` (`deudaDeLaZona` en `cajaGerente.ts`, pieza `DeudaZona.tsx`): lo que Divoox debe en su zona (billeteras más retiros esperando), en dólares y en bolívares, la lista por conductor y «Fondo que le queda», en rojo si no alcanza.
  - Ayuda interna «divoox-agents», párrafos 22 y 23, en ES y EN. La guía inglesa quedó alineada con la española (25 párrafos cada una).
- **Cómo se comprueba (vista en ROJO antes):**
  - `npx vitest run apps/servidor/src/cajaSinNegativo.test.ts` (7 de 8 en rojo con el código de antes);
  - `npx vitest run apps/panel/src/panel/cajaSinNegativo.test.tsx`.
- **Qué NO tocar:**
  - no sacar la comprobación del UPDATE para ponerla «antes»;
  - `sqlFondoBsDisponible` y `fondoBsDelGerente` deben contar igual: si cambia la tolerancia de la captura (`capturaCoincide`), se cambian las dos;
  - el CHECK de `agente_alertas.tipo` no se toca (la tabla existe en producción): por eso la falta de fondo va como `fondo_bajo` con su objeto.
