const express = require('express');
const path = require('path');
const cors = require('cors');
const mongoose = require('mongoose');

const asistenciaRoutes = require('./src/routes/asistenciaRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

// Conexión a MongoDB Atlas mediante Variable de Entorno
const MONGO_URI = process.env.MONGO_URI;

if (MONGO_URI) {
    mongoose.connect(MONGO_URI)
        .then(() => console.log(' Connectado exitosamente a MongoDB Atlas (Base de datos en la nube)'))
        .catch(err => console.error(' Error de conexión a MongoDB Atlas:', err.message));
} else {
    console.log('ℹ️ No se detectó MONGO_URI. El sistema usará la base de datos JSON local.');
}

// Middlewares globales
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Servir archivos estáticos
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.join(__dirname, 'views')));

// Rutas API
app.use('/api/asistencia', asistenciaRoutes);

// Ruta principal (Escáner de asistencia - Módulo 3.2)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'escaner_qr.html'));
});

// Ruta panel de configuración del QR (Módulo 3.1)
app.get('/configuracion-qr', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'configurar_qr.html'));
});

// Ruta de Historial de Registros
app.get('/historial', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'historial.html'));
});

// Manejo de 404
app.use((req, res) => {
    res.status(404).send('<h2 style="text-align:center; margin-top:50px;">404 - Página no encontrada en SIGEB</h2>');
});

app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`  Sistema SIGEB activo y escuchando en puerto: ${PORT}`);
    console.log(`  Ejido Ricardo Flores Magón - Servicio Social`);
    console.log(`====================================================`);
});
