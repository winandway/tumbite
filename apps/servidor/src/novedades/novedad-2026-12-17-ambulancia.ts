import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
export default {
  clave: 'novedad-2026-12-17-ambulancia',
  desde: 'Ambulancias en Driver (17 dic 2026)',
  tituloEs: 'Si tienes una ambulancia, ya puedes subirla',
  cuerpoEs:
    'Ahora puedes registrar tu ambulancia en Agrega tu vehículo: elige Carro, luego Ambulancia, y sube la placa, las fotos, el permiso sanitario y el seguro. Escribe el celular donde quieres que te llamen. Cuando la aprobemos, los clientes de tu zona te llaman directo y acuerdan el precio contigo. No recibes viajes por la app: te llaman al celular.',
  tituloEn: 'If you own an ambulance, you can now list it',
  cuerpoEn:
    'You can now add your ambulance in Add your vehicle: choose Car, then Ambulance, and upload the plate, photos, health permit and insurance. Enter the phone number where you want to be called. Once we approve it, customers in your area call you directly and agree on the price with you. You do not receive rides in the app: they call your phone.',
} satisfies NovedadConductores;
