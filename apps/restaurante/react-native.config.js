// C-MERCHANT-SIN-LIVEKIT (22 dic 2026): Merchant no hace llamadas por la app. Las piezas de LiveKit
// llegan solo porque el paquete compartido del celular las declara, y al enlazarlas el AAB pedía un
// servicio de proyección de pantalla, audio y Bluetooth que Merchant no usa (Google exige pedir solo
// lo necesario y declarar cada servicio en primer plano; Apple, regla 2.5.19). Aquí se apagan en las
// dos plataformas. El candado `merchantSinLivekit.test.mjs` falla si vuelven a enlazarse.
module.exports = {
  dependencies: {
    '@livekit/react-native': { platforms: { android: null, ios: null } },
    '@livekit/react-native-webrtc': { platforms: { android: null, ios: null } },
  },
};
