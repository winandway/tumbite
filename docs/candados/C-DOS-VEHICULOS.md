## C-DOS-VEHICULOS · Moto y carro con el mismo protagonismo en la ficha (1 dic 2026, Richard con el primer carro aprobado en San Félix: «hay que darle protagonismo a los dos tipos de vehículos») — todos los países

- **Qué se hizo.**
  - Junto a «Puede trabajar», la ficha de Verificaciones muestra un ícono de moto y uno de carro (`VehiculosFicha`).
  - El vehículo activo con el que trabaja va en verde. El otro va en gris, y al tocarlo dice qué le falta para ese vehículo: registrarlo, enviarlo, que el equipo lo revise, volver a enviarlo, elegirlo como activo en Driver, o su licencia (subirla, o que el equipo la revise).
  - El servidor lo calcula en `vehiculosDeFicha`, en `kycSimple.ts`, con tres lecturas chicas.
  - Cada papel dice de qué vehículo es: «Licencia de moto», «Licencia de conducir (carro)», «Foto de la moto» o «Foto del carro», «Placa de la moto» o «Placa del carro».
  - Se revisó todo el panel buscando textos genéricos que decían «moto»:
    - «Todavía no tiene un vehículo activo»;
    - «Vehículo activo» cuando hace Carro o los dos servicios;
    - «ningún vehículo» en la introducción de la configuración de viajes;
    - «tarifa de viajes»;
    - «el vehículo con su placa» en el modo piloto.
- **Candado.**
  - `kycSimple.test.ts`, «moto y carro en la ficha…».
  - `KycSimple.test.tsx`, «moto activa en verde…» y «cada papel dice de qué vehículo es…».
  - Las tres se comprobaron en rojo sin el cambio.
  - La referencia visual de la ficha de verificación va en el mismo cambio.
- **Qué NO tocar.** No vuelvas a llamar «licencia de conducir» a la de moto, ni «moto» a lo que es de cualquier vehículo. El formulario «Registrar conductor» del panel sigue siendo solo de moto: no pregunta el tipo.
