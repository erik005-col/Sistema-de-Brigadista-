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

// Conexión a MongoDB Atlas (opcional con respaldo local)
const MONGO_URI = process.env.MONGO_URI;
if (MONGO_URI) {
    mongoose.connect(MONGO_URI)
        .then(() => console.log('Conexión establecida con MongoDB Atlas'))
        .catch(err => console.error('Error al conectar con MongoDB Atlas:', err.message));
}

// Rutas API
const asistenciaRoutes = require('./src/routes/asistenciaRoutes');
app.use('/api/asistencia', asistenciaRoutes);

// Rutas de Vistas HTML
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
    console.log(`Servidor SIGEB activo en el puerto ${PORT}`);
});
