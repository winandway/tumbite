# Casos de Gerentes

Lo que pide un Gerente se resuelve de raíz con su herramienta en el panel. Cada caso dice qué pidió, quién, qué se hizo y para quién quedó encendido. Lo más nuevo va arriba.

## 26 dic 2026 · Saber si a un conductor de verdad le suenan las ofertas · todas las gerencias

- **Qué pidió:** poder mandarle a una persona una carrera de prueba y que, al aceptarla, se le diga que era una prueba.
- **Quién:** Richard, 26 dic 2026, por los conductores conectados a los que se les vencen las ofertas.
- **¿Le puede pasar a otro Gerente?** Sí, a toda ciudad.
- **Qué se hizo:** botón «Mandar carrera de prueba» con su resultado en el seguimiento de conductores del panel del Gerente, en «Cuentas trabadas» y en la ficha del conductor (C-CARRERA-DE-PRUEBA).
- **Para quién queda encendido:** para el equipo, al entrar a main. Para los Gerentes nace cerrado: se enciende por persona o por ciudad en «Permisos de gerentes» con «Mandar una carrera de prueba a un conductor de su ciudad».

## 26 dic 2026 · Cupones de los combos que el Gerente le compra a un comercio · todas las gerencias

- **Qué pidió:** Richard, por las gerencias: el Gerente acuerda un combo con un negocio, compra varios y necesita sacar él mismo los cupones con el combo y el precio correctos, sin depender de Gerencia.
- **Quién:** Richard, 26 dic 2026, para la prueba de comida con cupones.
- **¿Le puede pasar a otro Gerente?** Sí, a toda ciudad que quiera mover la comida de sus comercios.
- **Qué se hizo:** «Cupones de comida» en la pestaña «Comercios» del panel del Gerente (C-CUPON-COMIDA-GERENTE): anota la compra con la captura del pago y saca un tique por combo para WhatsApp o para imprimir. El tique dice el combo, que la comida ya está pagada y que la carrera se le paga al conductor. Divoox no mueve dinero: solo lo deja anotado. Lleva topes por lote y por día.
- **Para quién queda encendido:** nace cerrado. Se enciende por Gerente o por ciudad desde «Permisos de gerentes» con «Regalar cupones de comida de un comercio», junto con «Ver los comercios de su ciudad».

## 26 dic 2026 · Recibo de cada carga, «Abono» y «Fiado» con su deuda · todas las zonas

- **Qué pidió:** que cada carga de saldo deje un recibo para mandarlo por WhatsApp, y poder cargar saldo como «Abono» o como «Fiado», llevando la cuenta de lo que debe cada persona hasta que pague, adjuntando el pago.
- **Quién:** Richard, caso C-6 de Gerencia. La billetera estaba congelada y él la autorizó el 26 de diciembre en el chat de control.
- **¿Le puede pasar a otro Gerente?** Sí, a todo el que cargue saldo desde el panel de operaciones.
- **Qué se hizo:** toda carga deja su recibo con número, que se manda por WhatsApp o se abre en PDF. Los motivos son una lista fija con «Abono» (saldo que Divoox entrega, sin deuda) y «Fiado» (saldo a crédito). Lo fiado se ve en rojo en la lista y en «Quién debe fiado»; el pago se anota con su captura, baja la deuda y deja su recibo. Lo mal anotado se anula con motivo. El buscador encuentra por nombre, celular o placa. Candado C-FIADO-RECIBO; guía en la ayuda interna «?» de «Saldo de conductores».
- **Para quién queda encendido:** para el equipo con permiso de dinero del panel de operaciones, en todos los países, al entrar a main. El Gerente de Zona no ve ni registra fiados.

## 25 dic 2026 · Al cargar saldo no se veía a quién · todas las zonas

- **Qué pidió:** al tocar «Cargar» en «Saldo de conductores» parecía que no pasaba nada, y no había buscador para encontrar a un conductor entre 224. Además pidió un recibo de cada carga y los motivos «Abono» y «Fiado» con la cuenta de lo que debe cada persona.
- **Quién:** Richard, con grabación de pantalla, caso C-6 de Gerencia.
- **¿Le puede pasar a otro Gerente?** Sí, a todo el que cargue saldo desde el panel de operaciones.
- **Qué se hizo:** el formulario queda a la vista con el nombre del elegido, su fila queda marcada y hay buscador por nombre. Candado C-CARGA-A-LA-VISTA. El recibo, «Abono», «Fiado» y buscar por celular o placa van en el caso de arriba (26 dic). El diseño completo está en `docs/disenos/recibo-abono-fiado-c6/` y el estudio en `docs/investigaciones-rea/2026-12-25-recibo-abono-fiado-saldo-conductores.md`.
- **Para quién queda encendido:** para todo el equipo del panel de operaciones, al entrar a main.

## 25 dic 2026 · Comercios aprobados que no suben su carta · todas las gerencias

- **Qué pidió:** Richard, por las gerencias: los restaurantes se registran, se les aprueba la cuenta y se quedan ahí, sin un solo plato. El Gerente no tenía cómo saber cuáles eran para ir a ayudarlos.
- **Quién:** Richard, 25 dic 2026, al preparar la prueba de comida con cupones.
- **¿Le puede pasar a otro Gerente?** Sí, a toda ciudad con comercios.
- **Qué se hizo:** la pestaña «Comercios» en el panel del Gerente (C-COMERCIOS-DEL-GERENTE): los comercios de sus ciudades y en qué va cada uno, con los aprobados sin carta arriba, los días que llevan así y los recordatorios enviados.
- **Para quién queda encendido:** nace cerrada, como todo permiso. Se enciende por Gerente o por ciudad desde «Permisos de gerentes» con «Ver los comercios de su ciudad».

## 25 dic 2026 · Retiro con la cédula mal escrita · Valencia, Venezuela

- **Qué pidió:** un conductor pidió su retiro por pago móvil con una cifra de más en la cédula. La gerencia no podía corregirlo ni devolverlo.
- **Quién:** la gerencia de Valencia, por Gerencia.
- **¿Le puede pasar a otro Gerente?** Sí, a todo el que paga retiros.
- **Qué se hizo:** «Corregir datos» y «Devolver al conductor» en cada retiro por pagar, con PIN y registro de quién lo hizo. El conductor también corrige el suyo desde su billetera. Si los datos cambian con la lista abierta, no deja marcarlo pagado con los viejos. El Gerente recibe un aviso cuando lo hace su Gerente de Operaciones. Candado C-RETIRO-CORREGIR-DATOS.
- **Para quién queda encendido:** para todas las gerencias que pagan retiros (hoy Venezuela), al entrar a main. La parte del conductor llega con la próxima versión de Driver.
