const fs = require('fs');
const path = require('path');

// Coordenadas geográficas oficiales del Ejido Ricardo Flores Magón
const EJIDO_LAT = 25.7904;
const EJIDO_LON = -108.9958;
const RADIO_PERMITIDO_METROS = 300;

// Fórmula de Haversine para cálculo de distancia en metros
function calcularDistanciaHaversine(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

exports.registrarAsistencia = (req, res) => {
    const { matricula, tipo, latitud, longitud } = req.body;

    if (!matricula || !tipo || !latitud || !longitud) {
        return res.status(400).json({ 
            valido: false,
            error: 'Información incompleta. Verifique que la lectura de QR y la señal GPS estén activas.' 
        });
    }

    const distancia = calcularDistanciaHaversine(
        parseFloat(latitud),
        parseFloat(longitud),
        EJIDO_LAT,
        EJIDO_LON
    );

    const distanciaEntera = Math.round(distancia);
    const dentroDelRadio = distanciaEntera <= RADIO_PERMITIDO_METROS;

    if (!dentroDelRadio) {
        return res.status(403).json({
            valido: false,
            error: `Registro rechazado: Ubicación fuera del perímetro permitido del Ejido Ricardo Flores Magón. Distancia actual: ${distanciaEntera} metros (Límite: ${RADIO_PERMITIDO_METROS}m).`,
            distancia: distanciaEntera
        });
    }

    const registro = {
        id: Date.now(),
        matricula,
        tipo,
        fecha: new Date().toLocaleString('es-MX', { timeZone: 'America/Hermosillo' }),
        ubicacion: { latitud, longitud },
        distanciaMetros: distanciaEntera,
        estado: 'VALIDADO_GPS'
    };

    const filePath = path.join(__dirname, '../../data/asistencias.json');
    let asistencias = [];
    if (fs.existsSync(filePath)) {
        const rawData = fs.readFileSync(filePath, 'utf-8');
        asistencias = JSON.parse(rawData || '[]');
    }
    asistencias.unshift(registro);
    fs.writeFileSync(filePath, JSON.stringify(asistencias, null, 2));

    return res.status(200).json({
        valido: true,
        mensaje: `Registro de ${tipo} confirmado correctamente para el brigadista ${matricula}.`,
        registro
    });
};

exports.obtenerHistorial = (req, res) => {
    const filePath = path.join(__dirname, '../../data/asistencias.json');
    let asistencias = [];
    if (fs.existsSync(filePath)) {
        const rawData = fs.readFileSync(filePath, 'utf-8');
        asistencias = JSON.parse(rawData || '[]');
    }
    return res.status(200).json(asistencias);
};
