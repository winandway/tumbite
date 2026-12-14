/** Recursos gráficos del diseño aprobado de Divoox Driver (14 oct 2026). */
import logo from '../../assets/driver/logo.png';
// C-ACCESO-CON-CABECERA: el logo de letras blancas para la franja azul petróleo de «Entrar».
import logoOscuro from '../../assets/driver/logo-oscuro.png';
import mascota from '../../assets/driver/mascota.webp';
import campana from '../../assets/driver/icono-campana.png';
import navInicio from '../../assets/driver/nav-inicio.png';
import navPedidos from '../../assets/driver/nav-pedidos.png';
import navGanancias from '../../assets/driver/nav-ganancias.png';
import navCuenta from '../../assets/driver/nav-cuenta.png';
import comida from '../../assets/driver/servicio-comida.webp';
import moto from '../../assets/driver/servicio-moto.png';
import iconoMapa from '../../assets/driver/icono-mapa.png';
import iconoLlamar from '../../assets/driver/icono-llamar.png';
import iconoMensaje from '../../assets/driver/icono-mensaje.png';
// C-SERVICIOS-CONECTADOS: la flota de la marca (los mismos dibujos de la web) para «Mi vehículo».
import flotaMoto from '../../assets/driver/flota-moto.webp';
import flotaCarro from '../../assets/driver/flota-carro.webp';
// C-MOTOCARRO: la de tres ruedas cerrada, con techo (scripts/marca/generar-motocarro.mjs).
import flotaMotocarro from '../../assets/driver/flota-motocarro.webp';
// C-MOTOCARGA: la moto de tres ruedas con cajón de carga (scripts/marca/generar-motocarga.mjs).
import flotaMotocarga from '../../assets/driver/flota-motocarga.webp';
// C-FOTO-CON-CAMISA: la foto de ejemplo de «Así te verán tus pasajeros» (persona que no existe).
import fotoPerfilEjemplo from '../../assets/driver/foto-perfil-ejemplo.webp';

export const IMG = {
  logo,
  logoOscuro,
  mascota,
  campana,
  navInicio,
  navPedidos,
  navGanancias,
  navCuenta,
  comida,
  moto,
  iconoMapa,
  iconoLlamar,
  iconoMensaje,
  flotaMoto,
  flotaCarro,
  flotaMotocarro,
  fotoPerfilEjemplo,
  flotaMotocarga,
} as const;
