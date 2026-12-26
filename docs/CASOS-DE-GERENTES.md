# Casos de Gerentes

Lo que pide un Gerente se resuelve de raíz con su herramienta en el panel. Cada caso dice qué pidió, quién, qué se hizo y para quién quedó encendido. Lo más nuevo va arriba.

## 25 dic 2026 · Al cargar saldo no se veía a quién · todas las zonas

- **Qué pidió:** al tocar «Cargar» en «Saldo de conductores» parecía que no pasaba nada, y no había buscador para encontrar a un conductor entre 224. Además pidió un recibo de cada carga y los motivos «Abono» y «Fiado» con la cuenta de lo que debe cada persona.
- **Quién:** Richard, con grabación de pantalla, caso C-6 de Gerencia.
- **¿Le puede pasar a otro Gerente?** Sí, a todo el que cargue saldo desde el panel de operaciones.
- **Qué se hizo:** el formulario queda a la vista con el nombre del elegido, su fila queda marcada y hay buscador por nombre. Candado C-CARGA-A-LA-VISTA. El recibo, «Abono», «Fiado» y buscar por celular o placa tocan la billetera, que está congelada: el tesorero contestó que pueden esperar a la 1.0 y esperan la autorización de Richard. El diseño completo está en `docs/disenos/recibo-abono-fiado-c6/` y el estudio en `docs/investigaciones-rea/2026-12-25-recibo-abono-fiado-saldo-conductores.md`.
- **Para quién queda encendido:** para todo el equipo del panel de operaciones, al entrar a main.

## 25 dic 2026 · Retiro con la cédula mal escrita · Valencia, Venezuela

- **Qué pidió:** un conductor pidió su retiro por pago móvil con una cifra de más en la cédula. La gerencia no podía corregirlo ni devolverlo.
- **Quién:** la gerencia de Valencia, por Gerencia.
- **¿Le puede pasar a otro Gerente?** Sí, a todo el que paga retiros.
- **Qué se hizo:** «Corregir datos» y «Devolver al conductor» en cada retiro por pagar, con PIN y registro de quién lo hizo. El conductor también corrige el suyo desde su billetera. Si los datos cambian con la lista abierta, no deja marcarlo pagado con los viejos. El Gerente recibe un aviso cuando lo hace su Gerente de Operaciones. Candado C-RETIRO-CORREGIR-DATOS.
- **Para quién queda encendido:** para todas las gerencias que pagan retiros (hoy Venezuela), al entrar a main. La parte del conductor llega con la próxima versión de Driver.
