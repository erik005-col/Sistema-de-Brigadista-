const mongoose = require('mongoose');

const asistenciaSchema = new mongoose.Schema({
    matricula: {
        type: String,
        required: true,
        trim: true,
        index: true
    },
    nombreCompleto: {
        type: String,
        required: true,
        trim: true
    },
    fecha: {
        type: String,
        required: true,
        index: true
    },
    horaEntrada: {
        type: String,
        required: true
    },
    horaSalida: {
        type: String,
        default: null
    },
    horasJornada: {
        type: Number,
        default: 0
    },
    estadoJornada: {
        type: String,
        enum: ['ABIERTA', 'COMPLETADA', 'DISCREPANCIA'],
        default: 'ABIERTA'
    },
    codigoQR: {
        type: String,
        required: true
    },
    ubicacionEntrada: {
        latitud: Number,
        longitud: Number,
        distanciaMetros: Number
    },
    ubicacionSalida: {
        latitud: Number,
        longitud: Number,
        distanciaMetros: Number
    },
    discrepancia: {
        type: Boolean,
        default: false
    },
    motivoDiscrepancia: {
        type: String,
        default: null
    },
    observaciones: {
        type: String,
        default: null
    }
}, { timestamps: true });

// Índice compuesto para búsqueda eficiente de jornada abierta por matrícula y fecha
asistenciaSchema.index({ matricula: 1, fecha: 1, estadoJornada: 1 });

module.exports = mongoose.models.Asistencia || mongoose.model('Asistencia', asistenciaSchema);
