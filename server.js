const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const { sincronizarSemillasMongo } = require('./src/models/dataStore');
const { requerirAutenticacion } = require('./src/middlewares/authMiddleware');
const asistenciaRoutes = require('./src/routes/asistenciaRoutes');
const qrRoutes = require('./src/routes/qrRoutes');
const authRoutes = require('./src/routes/authRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
    if (req.originalUrl.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
});
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: true, limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// En producción, los módulos de asistencia y QR solo operan con MongoDB disponible.
function requiereMongoEnProduccion() {
    return process.env.NODE_ENV === 'production' || process.env.SIGEB_REQUIRE_MONGO === 'true' || process.env.RENDER === 'true';
}

function exigirBaseDeDatosPersistente(req, res, next) {
    if (requiereMongoEnProduccion() && mongoose.connection.readyState !== 1) {
        return res.status(503).json({
            exito: false,
            codigoError: 'BASE_DATOS_NO_DISPONIBLE',
            mensaje: 'El servicio de registros no está disponible temporalmente. Intente más tarde.'
        });
    }
    next();
}

app.use('/api/auth', authRoutes);
app.use('/api/asistencia', exigirBaseDeDatosPersistente, asistenciaRoutes);
app.use('/api/qr', exigirBaseDeDatosPersistente, qrRoutes);

app.get('/health', (req, res) => {
    const baseDatos = mongoose.connection.readyState === 1;
    const produccion = requiereMongoEnProduccion();
    const disponible = !produccion || baseDatos;
    return res.status(disponible ? 200 : 503).json({
        servicio: 'SIGEB',
        estado: disponible ? 'disponible' : 'degradado',
        baseDatos: baseDatos ? 'conectada' : 'desconectada'
    });
});

app.get('/', requerirAutenticacion(), (req, res) => {
    return res.redirect(req.usuario.rol === 'ASESORA' ? '/historial' : '/asistencia');
});

app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'views', 'login.html')));

app.get('/asistencia', requerirAutenticacion(['BRIGADISTA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'asistencia.html'));
});

// El panel general aún no forma parte de los archivos entregados; se usa el historial administrativo disponible.
app.get('/panel-asesora', requerirAutenticacion(['ASESORA']), (req, res) => res.redirect('/historial'));

app.get('/configuracion-qr', requerirAutenticacion(['ASESORA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'configurar_qr.html'));
});

app.get('/historial', requerirAutenticacion(['ASESORA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'historial.html'));
});

app.get('/mi-historial', requerirAutenticacion(['BRIGADISTA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'historial.html'));
});

// Middleware de manejo de errores 404
app.use((req, res) => {
    res.status(404).send('Página no encontrada en SIGEB.');
});

async function iniciarServidor() {
    if (process.env.MONGO_URI) {
        try {
            await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
            console.log('Conexión establecida con MongoDB.');
            await sincronizarSemillasMongo();
        } catch (error) {
            console.error('No fue posible conectar con MongoDB:', error.message);
            if (requiereMongoEnProduccion()) {
                console.error('SIGEB iniciará en modo restringido: los módulos de asistencia y QR responderán con HTTP 503.');
            }
        }
    } else if (requiereMongoEnProduccion()) {
        console.error('MONGO_URI no está configurada. Los registros quedarán deshabilitados en producción.');
    } else {
        console.warn('Modo local: se utilizará el almacenamiento JSON existente.');
    }

    app.listen(PORT, () => console.log(`Servidor SIGEB activo en el puerto ${PORT}`));
}

iniciarServidor();
