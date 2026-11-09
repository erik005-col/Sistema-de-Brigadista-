const express = require('express');
const cors = require('cors');
const path = require('path');
const mongoose = require('mongoose');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Conexión opcional a MongoDB Atlas
const MONGO_URI = process.env.MONGO_URI;
if (MONGO_URI) {
    mongoose.connect(MONGO_URI)
        .then(() => console.log('✅ Conectado a MongoDB Atlas'))
        .catch(err => console.error('⚠️ Error de conexión a MongoDB, usando archivo local:', err.message));
}

// Rutas de API
const asistenciaRoutes = require('./src/routes/asistenciaRoutes');
app.use('/api/asistencia', asistenciaRoutes);

// Vistas HTML
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'escaner_qr.html'));
});

app.get('/configuracion-qr', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'configurar_qr.html'));
});

app.get('/historial', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'historial.html'));
});

app.listen(PORT, () => {
    console.log(`🚀 Servidor SIGEB ejecutándose en el puerto ${PORT}`);
});
