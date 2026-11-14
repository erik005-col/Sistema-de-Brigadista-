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
    fechaHoraEntrada: {
        type: Date,
        required: true,
        index: true
    },
    horaSalida: {
        type: String,
        default: null
    },
    fechaHoraSalida: {
        type: Date,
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
        distanciaMetros: Number,
        precisionMetros: Number
    },
    ubicacionSalida: {
        latitud: Number,
        longitud: Number,
        distanciaMetros: Number,
        precisionMetros: Number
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

// Solo puede existir una jornada abierta por brigadista, incluso si cruza la medianoche.
asistenciaSchema.index(
    { matricula: 1 },
    { unique: true, partialFilterExpression: { estadoJornada: 'ABIERTA' }, name: 'una_jornada_abierta_por_brigadista' }
);
asistenciaSchema.index({ matricula: 1, fecha: -1, estadoJornada: 1 });

module.exports = mongoose.models.Asistencia || mongoose.model('Asistencia', asistenciaSchema);
