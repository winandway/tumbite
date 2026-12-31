// PRUEBA DE TRANSISTOR (rama fase-prueba-transistor): el SDK entra solo en la copia de Android que lo prueba.
const conTransistor = process.env.DIVOOX_MOTOR_PRUEBA === 'transistor';
module.exports = {
  dependencies: {
    'react-native-background-geolocation': {
      platforms: { ios: null, ...(conTransistor ? {} : { android: null }) },
    },
  },
};
