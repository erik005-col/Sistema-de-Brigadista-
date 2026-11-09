const asistenciaModel = require('../models/asistenciaModel');
const mongoose = require('mongoose');

// Esquema de MongoDB usando Mongoose (para cuando configures la base de datos en Render)
const asistenciaSchema = new mongoose.Schema({
    brigadistaId: { type: String, required: true },
    tipoRegistro: { type: String, required: true },
    coordenadas: {
        latitude: { type: Number, required: true },
        longitude: { type: Number, required: true }
    },
    distanciaMetros: { type: Number, required: true },
    fechaHora: { type: String, default: () => new Date().toLocaleString("es-MX", { timeZone: "America/Hermosillo" }) }
});

const AsistenciaDB = mongoose.models.Asistencia || mongoose.model('Asistencia', asistenciaSchema);

// Coordenadas de referencia en el Ejido Ricardo Flores Magón
const CENTRO_LAT = 25.000000;
const CENTRO_LON = -109.000000;
const RADIO_PERMITIDO_METROS = 300; // Tolerancia geográfica en metros

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
    const R = 6371e3;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return Math.round(R * c);
}

exports.registrarAsistencia = async (req, res) => {
    const { brigadistaId, tipoRegistro, latitude, longitude } = req.body;

    if (!brigadistaId || !tipoRegistro || latitude === undefined || longitude === undefined) {
        return res.status(400).json({
            exito: false,
            mensaje: "Datos incompletos. Se requiere ID de brigadista y coordenadas GPS."
        });
    }

    const distancia = calcularDistanciaMetros(latitude, longitude, CENTRO_LAT, CENTRO_LON);

    if (distancia > RADIO_PERMITIDO_METROS) {
        return res.status(403).json({
            exito: false,
            mensaje: `Te encuentras a ${distancia}m del Ejido Ricardo Flores Magón. Debes estar a menos de ${RADIO_PERMITIDO_METROS}m para validar tu asistencia.`
        });
    }

    const registroDatos = {
        id: Date.now(),
        brigadistaId,
        tipoRegistro,
        coordenadas: { latitude, longitude },
        distanciaMetros: distancia,
        fechaHora: new Date().toLocaleString("es-MX", { timeZone: "America/Hermosillo" })
    };

    try {
        // Si hay conexión activa con MongoDB, guardar en la nube; si no, guardar en JSON local
        if (mongoose.connection.readyState === 1) {
            const nuevaAsistencia = new AsistenciaDB(registroDatos);
            await nuevaAsistencia.save();
        } else {
            asistenciaModel.guardarRegistro(registroDatos);
        }

        return res.status(200).json({
            exito: true,
            mensaje: `${tipoRegistro} registrada correctamente a las ${registroDatos.fechaHora}.`,
            distanciaMetros: distancia
        });
    } catch (error) {
        console.error("Error al registrar asistencia:", error);
        return res.status(500).json({
            exito: false,
            mensaje: "Error interno al guardar la asistencia."
        });
    }
};

exports.obtenerHistorial = async (req, res) => {
    try {
        if (mongoose.connection.readyState === 1) {
            const datosDB = await AsistenciaDB.find().sort({ _id: -1 });
            return res.json({ exito: true, total: datosDB.length, datos: datosDB });
        } else {
            const asistencias = asistenciaModel.obtenerTodos();
            return res.json({ exito: true, total: asistencias.length, datos: asistencias });
        }
    } catch (error) {
        return res.status(500).json({ exito: false, mensaje: "Error al recuperar el historial." });
    }
};
