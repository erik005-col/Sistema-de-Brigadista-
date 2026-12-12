
'use strict';

const mongoose = require('mongoose');

const faltaSchema = new mongoose.Schema({
    matricula: {
        type: String,
        required: true,
        trim: true,
        uppercase: true,
        index: true
    },
    fecha: {
        type: String,
        required: true,
        match: /^\d{4}-\d{2}-\d{2}$/
    },
    tipo: {
        type: String,
        required: true,
        enum: ['JUSTIFICADA', 'NO_JUSTIFICADA', 'PERMISO', 'RETARDO']
    },
    motivo: {
        type: String,
        trim: true,
        maxlength: 250,
        default: null
    },
    registradoPor: {
        type: String,
        required: true,
        trim: true
    },
    fechaRegistro: {
        type: Date,
        default: Date.now
    },
    justificacion: {
        type: String,
        trim: true,
        maxlength: 300,
        default: null
    },
    estadoJustificacion: {
        type: String,
        enum: ['SIN_SOLICITUD', 'EN_REVISION', 'APROBADA', 'RECHAZADA'],
        default: 'SIN_SOLICITUD'
    },
    fechaJustificacion: {
        type: Date,
        default: null
    },
    observacionRevision: {
        type: String,
        trim: true,
        maxlength: 300,
        default: null
    },
    revisadoPor: {
        type: String,
        default: null
    },
    fechaRevision: {
        type: Date,
        default: null
    },
    evidenciaUrl: {
        type: String,
        default: null
    },
    evidenciaNombre: {
        type: String,
        default: null
    }
}, {
    timestamps: true
});

// Evita registrar dos veces el mismo tipo de falta
// para una misma matrícula y fecha.
faltaSchema.index(
    { matricula: 1, fecha: 1, tipo: 1 },
    { unique: true }
);

module.exports = mongoose.models.Falta ||
    mongoose.model('Falta', faltaSchema);
