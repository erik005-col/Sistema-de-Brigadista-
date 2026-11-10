# Registro de cambios de SIGEB

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `server.js` | Seguridad HTTP, protección de vistas, separación por roles, health check y bloqueo de registros de producción sin MongoDB. |
| `src/controllers/authController.js` | Inicio/cierre de sesión, perfil seguro y lectura privada de cuentas. |
| `src/middlewares/authMiddleware.js` | Tokens aleatorios, sesiones con expiración y autorización por rol. |
| `src/controllers/asistenciaController.js` | La matrícula procede de la sesión; respuestas y errores controlados. |
| `src/services/asistenciaService.js` | Reglas de entrada/salida, tiempo mínimo, jornada abierta entre fechas y recálculo de horas. |
| `src/models/dataStore.js` | Repositorios, búsqueda de jornada abierta, cierre condicional, historial personal y horas calculadas. |
| `src/models/Asistencia.js` | Marcas temporales UTC e índice parcial para una jornada abierta por brigadista. |
| `src/services/qrService.js` | Identificadores aleatorios, validación de vigencia y renovación/desactivación. |
| `src/controllers/qrController.js` | Endpoints administrativos QR con respuestas seguras. |
| `src/models/CodigoQR.js` | Índices de consulta y vigencia. |
| `src/utils/timeZone.js` | Formato `America/Mazatlan` y duración con cruce de medianoche. |
| `src/utils/geoUtils.js` | Validación estricta de coordenadas y distancia geográfica. |
| `src/routes/authRoutes.js` | Protección del perfil de sesión. |
| `src/routes/asistenciaRoutes.js` | Autorización por rol y ruta de historial propio. |
| `src/routes/qrRoutes.js` | Acceso administrativo a QR. |
| `public/js/login.js` | Se deja de guardar el token en localStorage. |
| `public/js/asistencia.js` | Estado desde la sesión, ubicación solo al marcar y renderizado seguro de resultados. |
| `public/js/configurar_qr.js` | Perfil administrativo, renovación, desactivación y QR sin sesión expuesta. |
| `public/js/historial.js` | Historial personal/administrativo y renderizado seguro con `textContent`. |
| `public/css/asistencia.css`, `public/css/historial.css` | Estilos externos para los nuevos estados y filtros. |
| `views/asistencia.html`, `views/configurar_qr.html`, `views/historial.html` | Ajustes de navegación y eliminación de estilos/scripts inline. |
| `data/codigos_qr.json` | Sustitución del identificador predecible por un identificador aleatorio. |
| `data/usuarios.json` | Contraseñas convertidas a hash scrypt; archivo privado excluido de Git. |
| `package.json`, `package-lock.json` | Dependencias depuradas y requisito Node.js 18+. |
| `test/test_asistencia.js` | Pruebas unitarias aisladas. |

## Archivos nuevos

- `.env.example`
- `.gitignore`
- `README.md`
- `docs/MODULO_ASISTENCIA_QR.md`
- `docs/RESULTADOS_PRUEBAS_ASISTENCIA.md`
- `docs/REGISTRO_CAMBIOS.md`
- `src/utils/passwordUtils.js`
- `src/utils/passwordUtils.js`
- `test/test_integracion_http.js`

## Funcionalidades que permanecen pendientes

- Prueba física de cámara y geolocalización en teléfonos reales.
- Validación visual en navegadores y dispositivos diferentes.
- Registro formal de discrepancias geográficas para revisión de la asesora.
- Conexión y verificación contra la instancia real de MongoDB Atlas.
- Revisión de duplicados históricos antes de crear el índice parcial en producción.
- Verificación del servicio desplegado en Render; no se publicó esta versión.

## Rediseño visual de SIGEB
- Se renovó el inicio de sesión con una composición institucional de dos paneles, identidad visual azul marino, formulario accesible y adaptación para dispositivos móviles.
- Se agregó la opción para mostrar u ocultar la contraseña sin alterar el flujo de autenticación.
- Se actualizaron los estilos globales de navegación, tarjetas, encabezados, botones y formularios para unificar la apariencia de los módulos.
- No se modificaron las reglas de autorización, sesiones, QR ni registro de asistencia.
