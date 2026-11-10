// Utilidad para cálculo de distancia geográfica y verificación de radio permitido
const COORDENADAS_EJIDO = {
    latitud: 25.7904,
    longitud: -108.9958,
    radioPermitidoMetros: 300
};

function calcularDistanciaHaversine(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Radio de la Tierra en metros
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
              
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c);
}

function validarUbicacion(latitud, longitud, refLat = COORDENADAS_EJIDO.latitud, refLon = COORDENADAS_EJIDO.longitud, radioMax = COORDENADAS_EJIDO.radioPermitidoMetros) {
    const distancia = calcularDistanciaHaversine(
        parseFloat(latitud),
        parseFloat(longitud),
        parseFloat(refLat),
        parseFloat(refLon)
    );
    return {
        valida: distancia <= radioMax,
        distanciaMetros: distancia,
        radioPermitidoMetros: radioMax
    };
}

module.exports = {
    COORDENADAS_EJIDO,
    calcularDistanciaHaversine,
    validarUbicacion
};
