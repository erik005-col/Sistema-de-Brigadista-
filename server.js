const express = require('express');
const path = require('path');
const mongoose = require('mongoose');
const dotenv = require('dotenv');

dotenv.config();

const { sincronizarSemillasMongo } = require('./src/models/dataStore');
const asistenciaRoutes = require('./src/routes/asistenciaRoutes');
const qrRoutes = require('./src/routes/qrRoutes');
const authRoutes = require('./src/routes/authRoutes');
const usuariosRoutes = require('./src/routes/usuariosRoutes');
const faltasRoutes = require('./src/routes/faltasRoutes');
const documentosRoutes = require('./src/routes/documentosRoutes');
const { requerirAutenticacion } = require('./src/middlewares/authMiddleware');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);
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

// En modo demostración/vista previa no bloqueamos las rutas API si falta Mongo
function exigirBaseDeDatosPersistente(req, res, next) {
    // Cerrar sesión solo borra la cookie del navegador y sigue siendo posible sin MongoDB.
    if (req.baseUrl === '/api/auth' && req.path === '/logout') return next();
    if (process.env.SIGEB_REQUIRE_MONGO === 'true' && mongoose.connection.readyState !== 1) {
        return res.status(503).json({
            exito: false,
            codigoError: 'BASE_DATOS_NO_DISPONIBLE',
            mensaje: 'El servicio de registros no está disponible temporalmente.'
        });
    }
    next();
}

app.use('/api/auth', exigirBaseDeDatosPersistente, authRoutes);
app.use('/api/usuarios', exigirBaseDeDatosPersistente, usuariosRoutes);
app.use('/api/asistencia', exigirBaseDeDatosPersistente, asistenciaRoutes);
app.use('/api/qr', exigirBaseDeDatosPersistente, qrRoutes);
app.use('/api/faltas', exigirBaseDeDatosPersistente, faltasRoutes);
app.use('/api/documentos', exigirBaseDeDatosPersistente, documentosRoutes);

app.get('/health', (req, res) => {
    const baseDatosConectada = mongoose.connection.readyState === 1;
    const requiereBaseDatos = process.env.SIGEB_REQUIRE_MONGO === 'true';
    const saludable = !requiereBaseDatos || baseDatosConectada;
    return res.status(saludable ? 200 : 503).json({
        servicio: 'SIGEB',
        estado: baseDatosConectada ? 'operativo' : 'modo_demostracion',
        baseDatos: baseDatosConectada ? 'conectada' : 'desconectada'
    });
});

// --- RUTAS DE VISTAS PROTEGIDAS POR ROL ---

app.get('/', (req, res) => res.redirect('/login'));

app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'views', 'login.html')));

app.get('/perfil', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'perfil.html'));
});

app.get('/asistencia', requerirAutenticacion(['BRIGADISTA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'asistencia.html'));
});

app.get('/configuracion-qr', requerirAutenticacion(['ASESORA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'configurar_qr.html'));
});

app.get('/punto-control', requerirAutenticacion(['ASESORA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'configurar_qr.html'));
});

app.get('/historial', requerirAutenticacion(['ASESORA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'historial.html'));
});

app.get('/usuarios', requerirAutenticacion(['ASESORA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'usuarios.html'));
});

app.get('/panel-admin', requerirAutenticacion(['ASESORA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'panel_admin.html'));
});

app.get('/faltas', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'faltas.html'));
});

app.get('/documentos', requerirAutenticacion(['ASESORA', 'BRIGADISTA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'documentos.html'));
});

app.get('/mi-historial', requerirAutenticacion(['BRIGADISTA']), (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'historial.html'));
});

app.get('/escaner', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'escaner_qr.html'));
});

app.get('/marcar', (req, res) => {
    res.sendFile(path.join(__dirname, 'views', 'marcar.html'));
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
            console.warn('MongoDB no disponible, continuando en modo lectura/demostración local.');
        }
    } else {
        console.warn('Modo demostración: utilizando datos estáticos JSON locales.');
    }

    app.listen(PORT, () => console.log(`Servidor SIGEB activo en el puerto ${PORT}`));
}

iniciarServidor();
