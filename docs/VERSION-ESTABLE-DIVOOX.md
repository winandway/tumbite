# Divoox estable 1.0: qué funciona, qué se congela y qué falta

Fecha: 15 de diciembre de 2026. Orden de Richard, por Gerencia.

> «Dejar de tocar ya y buscar una versión estable… ver qué funciona hoy a la perfección… meterle
> candado, no tocar más. Y para tocarlo se tiene que decir que va a tener consecuencias.»

## En una frase

Lo que hoy funciona bien queda con candado: nadie lo puede cambiar sin un papel firmado que diga qué
se cambia, por qué, qué puede romperse y cómo se deshace. Lo que todavía falla se arregla en orden, de
lo que más duele a lo que menos, y cada parte que quede bien se congela también. Cuando todo lo
importante pase tres días seguidos sin fallar en la calle, esa es la versión «Divoox estable 1.0».

## Cómo se midió

- Datos reales de producción de los últimos siete días, solo mirando (nadie escribió nada en la base).
- Verde: funciona hoy y no tuvo fallos propios en la semana.
- Amarillo: funciona, pero tiene un fallo conocido, es nuevo o casi no se usó en la semana.
- Rojo: falla en la calle y le cuesta viajes o conductores a Divoox.

## El inventario, módulo por módulo

### Verde: quedan congelados desde hoy

1. **Billetera y comisiones.** El canario de salud no marca fallos de saldo, comisiones ni cobros en la
   semana. Los errores de dinero del 15 de diciembre fueron de la base saturada, no de la billetera.
2. **Camila y soporte.** Ochenta y siete conversaciones atendidas el 15 de diciembre y cuarenta y tres el 14. Sus únicos fallos fueron por la base saturada.
3. **Panel del superadmin, su armazón** (menú por uso, campana, piezas comunes). Ningún error propio en
   la semana.
4. **La web pública.** La portada respondió también durante la saturación del 15 de diciembre. Las guías
   de Docs quedan libres, porque cada función nueva tiene que llevar su guía.

### Amarillo: funcionan, pero todavía no se congelan

5. **Verificación de conductores (KYC).** El robot aprobó doscientos cuatro conductores en la semana y
   pidió treinta y cinco fotos de nuevo. Se encontró por qué la comparación de caras decía «dudoso» con
   la cédula venezolana; el arreglo ya está hecho y espera su turno para subir.
6. **Registro y acceso.** Mil seiscientas cincuenta y dos cuentas nuevas en la semana. Pero hubo mil
   quinientos cuarenta y un intentos de registro con algún dato mal puesto y mil trescientos sesenta y
   siete intentos de entrar con un correo que no tiene cuenta. Hay que ver qué pantalla confunde a la
   gente.
7. **El viaje de punta a punta.** Trescientos cincuenta y un viajes pedidos y solo sesenta y ocho
   terminados. Ciento setenta y nueve los canceló el cliente antes de que algún conductor aceptara:
   esperó y nadie llegó. Eso viene sobre todo del despacho y de las desconexiones (rojos de abajo).
8. **Avisos y notificaciones.** El canario marca el aviso de pánico por zona con error y los avisos por
   WhatsApp en su tope del día.
9. **Panel de los Gerentes de Zona.** Es nuevo: tiene menos de tres días en la calle.
10. **Comida** y **recargas por pago móvil.** Cero pedidos y cero recargas en la semana. Sin uso no se
    puede decir que están bien; se prueban de punta a punta en el sitio de pruebas.

### Rojo: se arreglan primero

11. **La base de datos se satura.** El 15 de diciembre hubo novecientos ochenta y cinco errores y todos
    fueron la base saturada, sobre todo entre las cinco y media y las seis menos cuarto de la tarde de
    Venezuela. Cuando la base se ahoga, se caen a la vez la app de los conductores, la billetera y Camila.
12. **Los conductores se desconectan solos.** Con la versión actual de Driver, dieciséis de cada cien
    conductores se caen en menos de un día sin haberse desconectado ellos. Ya se sabe por qué: Android
    mata la app y la ubicación no vuelve a arrancar sola.
13. **El despacho y las ofertas.** De quinientas treinta y ocho ofertas en la semana, ciento ochenta y
    tres vencieron sin respuesta: una de cada tres. Veintinueve viajes terminaron sin conductor. En
    Guayana hay treinta y ocho carros aprobados y solo tres conectados, frente a noventa y una motos.

## La lista de estabilización, en orden

Cada punto se cierra con su prueba en rojo, su candado y tres días seguidos sin fallar en la calle.
Cuando cierra, sus archivos entran a la lista de módulos congelados.

1. **La base saturada.** Ya hay arreglo listo para las consultas de los avisos al equipo, que eran las
   más pesadas. Meta: cero errores de «base saturada» en tres días.
2. **Las desconexiones de Driver.** Arreglo en tres partes ya investigado: que la tarea de ubicación
   exista cuando Android revive la app, que la pantalla de inicio no se cuelgue, y la ubicación «todo
   el tiempo», que necesita la declaración ante Google. Meta: menos de cinco de cada cien conductores
   caídos por día.
3. **El despacho y las ofertas**, con Guayana primero. Meta: menos de una de cada cinco ofertas vencida
   y ningún viaje sin conductor cuando hay uno conectado a menos de cinco kilómetros.
4. **El viaje de punta a punta.** Sube solo cuando bajen los tres de arriba. Meta: menos de un tercio de
   los viajes cancelados por esperar.
5. **Verificación de conductores.** Subir el arreglo de la comparación de caras y medir tres días.
6. **Registro y acceso.** Estudiar las pantallas donde más se equivoca la gente y corregirlas.
7. **Avisos.** Arreglar el aviso de pánico por zona y el tope de WhatsApp.
8. **Panel de los Gerentes de Zona.** Tres días sin fallos y se congela.
9. **Comida y recargas.** Prueba completa en el sitio de pruebas; se congelan cuando tengan uso real
   sin fallos.

## La regla de la versión estable

- **Crítico** es lo que usa hoy el piloto de Venezuela: la base, la conexión de los conductores, el
  despacho, el viaje, el registro, la verificación, la billetera, los avisos y Camila.
- **«Divoox estable 1.0»** se declara el día en que todo lo crítico lleva setenta y dos horas seguidas
  en verde en producción, medido con los mismos datos de este inventario.
- Ese día se marca la versión exacta que está en la calle con la etiqueta `divoox-estable-1.0`. Si algo
  sale mal después, se puede volver a ella.
- Desde entonces nada nuevo entra sin pasar por el candado: papel escrito, con sus consecuencias.

## Cómo funciona el candado

- La lista de lo congelado está en `docs/MODULOS-CONGELADOS.json`.
- Si un cambio toca un archivo de esa lista, la verificación de la nube no lo deja pasar a menos que
  traiga su autorización en `docs/autorizaciones/`, con la fecha y el módulo en el nombre.
- La autorización dice: qué se cambia, por qué, el riesgo y las consecuencias, cómo se vuelve atrás, y
  quién lo aprobó (Richard o Gerencia) con sus palabras.
- **Emergencias:** si algo está roto y cuesta dinero o usuarios, el arreglo pasa de una vez marcándolo
  como emergencia. Pero su autorización escrita tiene que llegar en veinticuatro horas; si no llega,
  toda la verificación se pone en rojo y nada más se publica hasta que se escriba.
- Quitar algo de la lista (descongelarlo) también pide su autorización. Agregar algo nuevo no.
- Para medir cuánto va a frenar esto: en la última semana hubo doscientos noventa y seis cambios, y cien
  tocaron alguno de los cuatro módulos que se congelan hoy (Camila en cincuenta y cinco, la billetera en
  treinta, la web en veintiocho y el armazón del panel en nueve; algunos tocaron más de uno). Desde hoy, cada uno de esos
  habría necesitado su papel.

## Para el equipo técnico

- Guion: `scripts/verify/modulosCongelados.mjs`, prueba `scripts/verify/modulosCongelados.test.mjs`
  (veinte casos, rojo comprobado), trabajo `modulos-congelados` en `.github/workflows/verify.yml`, que
  corre también en cambios de solo documentos y entra en `verify-listo` (C-MAIN-SOLO-VERDE).
- Emergencia: `[emergencia: motivo]` en el mensaje del commit; después `Tipo: emergencia` y
  `Commit: <sha>` en la autorización. La deuda se revisa sobre los últimos treinta días de la historia.
- Candado C-MODULOS-CONGELADOS en `CANDADOS.md`.
- Las cifras salen de `errores_servidor`, `operaciones` (tipo `viaje_pasajero`), `ofertas_operacion`,
  `pedidos`, `kyc`, `kyc_auto_decisiones`, `intentos_acceso`, `embudo_cuenta`, `recargas_pago_movil` y
  `camila_gasto` de producción, del 8 al 15 de diciembre,
  solo con SELECT. El registro de errores guarda solo los últimos mil, así que el conteo de errores
  arranca el 15 de diciembre.
