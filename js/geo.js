// Coordenadas de Plaza Vieja, La Habana Vieja (para pruebas)
const PUNTO_VENTA = { lat: 23.1356, lng: -82.3530 };
const RADIO_METROS = 200;

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

let avisoEnviado = false;

function iniciarGeocerca() {
  if (!('geolocation' in navigator)) return;
  if (!('Notification' in window)) return;

  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }

  navigator.geolocation.watchPosition(pos => {
    const dist = haversine(
      pos.coords.latitude, pos.coords.longitude,
      PUNTO_VENTA.lat, PUNTO_VENTA.lng
    );

    console.log('Distancia a Plaza Vieja:', Math.round(dist), 'metros');

    if (dist < RADIO_METROS && !avisoEnviado) {
      avisoEnviado = true;
      if (Notification.permission === 'granted') {
        new Notification('Estás cerca de La Cuevita', {
          body: 'Tenemos productos disponibles. ¡Pásate!',
          icon: './icons/icon-192.png'
        });
      }
    }
    if (dist > RADIO_METROS * 2) avisoEnviado = false;
  }, err => console.warn('Geo error:', err), {
    enableHighAccuracy: false,
    maximumAge: 60000,
    timeout: 30000
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciarGeocerca);
} else {
  iniciarGeocerca();
}
