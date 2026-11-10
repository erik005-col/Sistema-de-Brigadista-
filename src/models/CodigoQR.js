const mongoose = require('mongoose');

const codigoQRSchema = new mongoose.Schema({
    codigo: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    estacion: {
        type: String,
        required: true,
        default: 'Punto de Control Principal - Ejido Ricardo Flores Magón'
    },
    descripcion: {
        type: String,
        default: 'Código QR Oficial de Estación para Registro de Asistencia'
    },
    vigente: {
        type: Boolean,
        default: true
    },
    latitudReferencia: {
        type: Number,
        default: 25.7904
    },
    longitudReferencia: {
        type: Number,
        default: -108.9958
    },
    radioPermitidoMetros: {
        type: Number,
        default: 300
    },
    fechaEmision: {
        type: Date,
        default: Date.now
    },
    fechaExpiracion: {
        type: Date,
        default: null
    }
}, { timestamps: true });

codigoQRSchema.index({ vigente: 1, fechaExpiracion: 1 });
codigoQRSchema.index({ vigente: 1, createdAt: -1 });

module.exports = mongoose.models.CodigoQR || mongoose.model('CodigoQR', codigoQRSchema);
