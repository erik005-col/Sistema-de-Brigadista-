const express = require('express');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const { sincronizarSemillasMongo } = require('./src/models/dataStore');
const asistenciaRoutes = require('./src/routes/asistenciaRoutes');
const qrRoutes = require('./src/routes/qrRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Conexión a MongoDB Atlas
const MONGO_URI = process.env.MONGO_URI;
if (MONGO_URI) {
    mongoose.connect(MONGO_URI)
        .then(() => {
            console.log('Conexión establecida con MongoDB Atlas');
            sincronizarSemillasMongo();
        })
        .catch(err => {
            console.error('Aviso: Conexión con MongoDB Atlas no disponible, utilizando almacenamiento local resiliente:', err.message);
        });
} else {
    console.log('Modo de ejecución: Almacenamiento local resiliente activo (MONGO_URI no configurado).');
}

// Rutas de API
app.use('/api/asistencia', asistenciaRoutes);
app.use('/api/qr', qrRoutes);

// Vistas del Sistema SIGEB
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'asistencia.html'));
});

app.get('/asistencia', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'asistencia.html'));
});

app.get('/configuracion-qr', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'configurar_qr.html'));
});

app.get('/historial', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'historial.html'));
});

// Middleware de manejo de errores 404
app.use((req, res) => {
    res.status(404).send('Página no encontrada en SIGEB.');
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`Servidor SIGEB activo en el puerto ${PORT}`);
});
