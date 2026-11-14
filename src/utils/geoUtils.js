// Límites de configuración y de calidad de la lectura GPS
const RADIO_MINIMO_METROS = 20;
const RADIO_MAXIMO_METROS = 2000;
const PRECISION_MAXIMA_METROS = 150;

const COORDENADAS_EJIDO = {
    latitud: 25.7904,
    longitud: -108.9958,
    radioPermitidoMetros: 300
};

function coordenadaValida(valor, minimo, maximo) {
    if (valor === null || valor === undefined || (typeof valor === 'string' && valor.trim() === '')) return false;
    const numero = Number(valor);
    return Number.isFinite(numero) && numero >= minimo && numero <= maximo;
}

function calcularDistanciaHaversine(lat1, lon1, lat2, lon2) {
    if (![lat1, lat2].every(value => coordenadaValida(value, -90, 90)) ||
        ![lon1, lon2].every(value => coordenadaValida(value, -180, 180))) {
        return null;
    }

    const latitude1 = Number(lat1);
    const latitude2 = Number(lat2);
    const longitude1 = Number(lon1);
    const longitude2 = Number(lon2);
    const radioTierra = 6371000;
    const diferenciaLatitud = (latitude2 - latitude1) * Math.PI / 180;
    const diferenciaLongitud = (longitude2 - longitude1) * Math.PI / 180;
    const aCalculada = Math.sin(diferenciaLatitud / 2) ** 2 +
        Math.cos(latitude1 * Math.PI / 180) * Math.cos(latitude2 * Math.PI / 180) *
        Math.sin(diferenciaLongitud / 2) ** 2;
    const a = Math.min(1, Math.max(0, aCalculada));
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(radioTierra * c);
}

function validarUbicacion(latitud, longitud, refLat = COORDENADAS_EJIDO.latitud, refLon = COORDENADAS_EJIDO.longitud, radioMax = COORDENADAS_EJIDO.radioPermitidoMetros) {
    const distancia = calcularDistanciaHaversine(latitud, longitud, refLat, refLon);
    const radio = Number(radioMax);
    const radioValido = Number.isFinite(radio) && radio > 0;
    return {
        valida: distancia !== null && radioValido && distancia <= radio,
        coordenadasValidas: distancia !== null,
        distanciaMetros: distancia,
        radioPermitidoMetros: radioValido ? radio : null
    };
}

module.exports = {
    COORDENADAS_EJIDO,
    RADIO_MINIMO_METROS,
    RADIO_MAXIMO_METROS,
    PRECISION_MAXIMA_METROS,
    coordenadaValida,
    calcularDistanciaHaversine,
    validarUbicacion
};
