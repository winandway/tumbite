# Borrado de cuenta, archivos de soporte y tarifas

El 22 de diciembre de 2026 la verificación de 6ae299fb1a detectó dos tablas sin clasificar. En el mismo lote que elimina mensajes se eliminan antes las referencias de soporte_medios_wa asociadas a la persona. Mantener la coincidencia por cuenta, correo y teléfono y la cascada del esquema. Esto retira referencias de Divoox, sin actuar sobre servicios externos.

Las órdenes de tarifas_especiales conservan importes relativos, fechas e identificadores internos de autorización y cancelación como historial de la operación. El nombre se obtiene de la cuenta anonimizada. Borrar una cuenta no debe modificar tarifas ni eliminar archivos de otra persona.

Revisar con borradoEsquema.test.ts, borrarCuentaAdmin.test.ts y soporteGerente.test.ts. El primer commit de este archivo identifica el cambio mediante `git log --diff-filter=A -- docs/candados/C-BORRADO-MEDIOS-Y-TARIFAS.md`.
