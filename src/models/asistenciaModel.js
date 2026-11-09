// Modelo de almacenamiento y registros de asistencia en memoria / JSON
const fs = require('fs');
const path = require('path');

const dataPath = path.join(__dirname, '../../data/asistencias.json');

// Inicializar archivo de datos si no existe
if (!fs.existsSync(dataPath)) {
    fs.writeFileSync(dataPath, JSON.stringify([]), 'utf-8');
}

exports.guardarRegistro = (nuevoRegistro) => {
    try {
        const dataRaw = fs.readFileSync(dataPath, 'utf-8');
        const asistencias = JSON.parse(dataRaw || '[]');
        asistencias.push(nuevoRegistro);
        fs.writeFileSync(dataPath, JSON.stringify(asistencias, null, 2), 'utf-8');
        return true;
    } catch (error) {
        console.error("Error al guardar asistencia:", error);
        return false;
    }
};

exports.obtenerTodos = () => {
    try {
        const dataRaw = fs.readFileSync(dataPath, 'utf-8');
        return JSON.parse(dataRaw || '[]');
    } catch (error) {
        return [];
    }
};
