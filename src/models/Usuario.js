const mongoose = require('mongoose');

const usuarioSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    identificador: { type: String, required: true, trim: true, lowercase: true, unique: true },
    matricula: { type: String, trim: true, uppercase: true },
    nombreCompleto: { type: String, required: true, trim: true },
    correo: { type: String, trim: true, lowercase: true },
    rol: { type: String, enum: ['ASESORA', 'BRIGADISTA'], required: true },
    activo: { type: Boolean, default: true },
    password: { type: String, required: true, select: false },
    carrera: { type: String, default: null },
    cargo: { type: String, default: null },
    creadoPor: { type: String, default: null }
}, { timestamps: true });

usuarioSchema.index({ matricula: 1 }, { unique: true, partialFilterExpression: { matricula: { $type: 'string' } } });
usuarioSchema.index({ correo: 1 }, { unique: true, partialFilterExpression: { correo: { $type: 'string' } } });

module.exports = mongoose.models.Usuario || mongoose.model('Usuario', usuarioSchema);
