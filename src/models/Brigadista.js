const mongoose = require('mongoose');

const brigadistaSchema = new mongoose.Schema({
    matricula: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    nombreCompleto: {
        type: String,
        required: true,
        trim: true
    },
    carrera: {
        type: String,
        default: 'Licenciatura en Ingeniería de Software'
    },
    horasRequeridas: {
        type: Number,
        default: 480
    },
    horasAcumuladas: {
        type: Number,
        default: 0
    },
    estatus: {
        type: String,
        enum: ['ACTIVO', 'INACTIVO', 'CONCLUIDO'],
        default: 'ACTIVO'
    },
    fechaRegistro: {
        type: Date,
        default: Date.now
    }
}, { timestamps: true });

module.exports = mongoose.models.Brigadista || mongoose.model('Brigadista', brigadistaSchema);
