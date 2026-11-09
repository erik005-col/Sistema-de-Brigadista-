const fs = require('fs');
const path = require('path');

// Coordenadas fijas del Ejido Ricardo Flores Magón
const EJIDO_LAT = 25.7904;
const EJIDO_LON = -108.9958;
const RADIO_PERMITIDO_METROS = 300;

// Fórmula de Haversine para calcular la distancia entre dos puntos GPS
function calcularDistanciaHaversine(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Radio de la Tierra en metros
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
        return res.status(400).json({ error: 'Faltan datos obligatorios para el registro.' });
    }

    const distancia = calcularDistanciaHaversine(
        parseFloat(latitud),
        parseFloat(longitud),
        EJIDO_LAT,
        EJIDO_LON
    );

    const dentroDelRadio = distancia <= RADIO_PERMITIDO_METROS;

    if (!dentroDelRadio) {
        return res.status(403).json({
            error: `Acceso denegado: Te encuentras a ${Math.round(distancia)}m del Ejido Ricardo Flores Magón. Debes estar dentro del radio de ${RADIO_PERMITIDO_METROS}m.`,
            distancia: Math.round(distancia)
        });
    }

    const registro = {
        id: Date.now(),
        matricula,
        tipo,
        fecha: new Date().toLocaleString('es-MX', { timeZone: 'America/Hermosillo' }),
        ubicacion: { latitud, longitud },
        distanciaMetros: Math.round(distancia),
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
        mensaje: `¡Registro de ${tipo} exitoso!`,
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
