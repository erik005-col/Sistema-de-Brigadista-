# Módulo de asistencia y estación QR

## Alcance

Este documento describe la implementación local del flujo de identificación de estación QR y del registro de entrada/salida de SIGEB. La geolocalización ya existente se conserva y se consulta bajo demanda durante el marcaje; no se realiza seguimiento continuo.

## Componentes

- `src/routes/asistenciaRoutes.js`: rutas de asistencia y autorización por rol.
- `src/controllers/asistenciaController.js`: validación HTTP y respuestas.
- `src/services/asistenciaService.js`: reglas de negocio de las jornadas.
- `src/routes/qrRoutes.js`: rutas de consulta, renovación, validación y desactivación del QR.
- `src/controllers/qrController.js`: respuestas del módulo QR.
- `src/services/qrService.js`: generación criptográficamente segura y validación de vigencia.
- `src/models/Asistencia.js`: estructura e índices de jornadas.
- `src/models/CodigoQR.js`: estructura de códigos QR.
- `src/models/dataStore.js`: repositorios MongoDB y almacenamiento local de desarrollo.
- `src/middlewares/authMiddleware.js`: sesiones y control de roles.
- `src/utils/passwordUtils.js`: verificación de hashes scrypt.
- `src/utils/timeZone.js`: fechas y horas de `America/Mazatlan`.
- `src/utils/geoUtils.js`: validación de coordenadas y cálculo Haversine.
- `public/js/asistencia.js`: interacción con cámara y envío de marcajes.
- `public/js/configurar_qr.js`: administración visual del QR.
- `public/css/`: hojas de estilo separadas de HTML y JavaScript.

## Flujo de asistencia

1. El brigadista inicia sesión.
2. El servidor entrega una cookie de sesión `HttpOnly`.
3. El navegador consulta `/api/auth/perfil` y `/api/asistencia/estado/me`.
4. La cámara lee el identificador QR.
5. Solo después de leer el QR, el navegador solicita ubicación para ese registro.
6. El servidor identifica al brigadista desde la sesión; ignora cualquier matrícula enviada por el cliente.
7. El servidor comprueba que el brigadista esté activo, que el QR exista y esté vigente, y que las coordenadas sean válidas y estén dentro del radio autorizado.
8. Si no hay jornada abierta, crea una entrada con hora del servidor y marca temporal UTC.
9. Si existe una jornada abierta, comprueba el tiempo mínimo contra escaneos accidentales y registra la salida de forma condicional.
10. Las horas acumuladas se recalculan a partir de jornadas completas y no discrepantes.

## Estados

- `SIN_JORNADA`: no hay jornada abierta ni jornada completada para la fecha actual.
- `JORNADA_EN_CURSO`: existe una jornada abierta, incluso si inició el día anterior.
- `JORNADA_CONCLUIDA`: existe una jornada completada para la fecha actual.
- `DISCREPANCIA`: estado reservado en el modelo para la revisión administrativa; el registro automático de discrepancias geográficas queda pendiente de la siguiente etapa.

## QR

- El contenido del QR es un identificador aleatorio generado con `crypto.randomBytes(24)`; no incluye nombre, matrícula, contraseña ni datos personales.
- El servidor exige que el código exista en el repositorio y que `vigente` sea `true`.
- Si hay fecha de expiración, debe ser válida y futura.
- La renovación desactiva los códigos anteriores y emite uno nuevo.
- La desactivación invalida el QR activo; posteriormente la asesora puede generar uno nuevo.
- La consulta y administración del QR requieren rol `ASESORA`.
- Los identificadores históricos predecibles conocidos se desactivan durante la sincronización inicial con MongoDB.

## Seguridad

- `POST /api/asistencia/registro` requiere rol `BRIGADISTA`.
- `GET /api/asistencia/estado/me` requiere rol `BRIGADISTA` y obtiene la matrícula de la sesión.
- `GET /api/asistencia/historial` y `GET /api/asistencia/brigadistas` requieren rol `ASESORA`.
- Las rutas de administración QR requieren rol `ASESORA`.
- Las contraseñas de las cuentas se almacenan mediante scrypt con sal aleatoria. El archivo local `data/usuarios.json` está excluido de Git; en Render se puede proporcionar el JSON privado mediante `SIGEB_USERS_JSON`.
- La cookie de sesión es `HttpOnly`, `SameSite=Lax` y `Secure` cuando el entorno es de producción.
- Las respuestas no exponen trazas ni mensajes internos del servidor.
- En Render, `SIGEB_REQUIRE_MONGO=true` impide aceptar registros si MongoDB no está conectado.

## Persistencia y despliegue

Para producción se requiere configurar `MONGO_URI` y `SIGEB_REQUIRE_MONGO=true` en las variables de entorno de Render. No se ha realizado despliegue ni conexión a la base de datos de producción en esta entrega.

Antes de publicar, revisar si existen varias jornadas `ABIERTA` para una misma matrícula en la colección `asistencias`. El índice parcial único `una_jornada_abierta_por_brigadista` requiere que no existan duplicados históricos. La revisión se puede realizar con:

```javascript
db.asistencias.aggregate([
  { $match: { estadoJornada: 'ABIERTA' } },
  { $group: { _id: '$matricula', cantidad: { $sum: 1 }, ids: { $push: '$_id' } } },
  { $match: { cantidad: { $gt: 1 } } }
]);
```

No eliminar ni modificar jornadas históricas automáticamente. Cualquier conciliación requiere revisión y autorización de la asesora.

## Actualización: QR dinámico y operación sostenida

El kiosco `/escaner` solicita tokens firmados de 30 segundos a `GET /api/qr/generar` y renueva el QR cada 20 segundos. Si pierde conexión, oculta el código y muestra que está reconectando. El QR abre `/marcar?qr=...`, solicita GPS al cargar y presenta instrucciones de recuperación.

- Configurar `SIGEB_QR_SECRET` en producción con un secreto aleatorio persistente de al menos 32 caracteres, compartido entre todas las instancias. `.env.example` es una guía; no copiar literalmente su valor de ejemplo.
- El QR temporal usa la ubicación del QR institucional vigente, configurada desde administración. Verificar físicamente las coordenadas y el radio antes de habilitar registros reales.
- La cookie actual dura 24 horas y las sesiones viven en memoria. Para sesiones persistentes de 30 días hace falta un almacén compartido que sobreviva despliegues.
- SIGEB todavía usa MongoDB en producción y JSON solo para desarrollo/demostración. PostgreSQL requiere una migración explícita de cuentas, brigadistas y asistencias, con conciliación de jornadas abiertas y pruebas de equivalencia. Los modelos actuales usan Mongoose y no aceptan una conexión PostgreSQL directamente.
- El registro manual y el cierre nocturno deben guardar autor, motivo y marcas de auditoría. No cerrar jornadas históricas sin dejar una salida incompleta trazable.

## Altas de usuarios

La asesora puede abrir `/usuarios` o usar el botón **Altas de brigadistas** desde Auditoría. Cada alta crea o actualiza el registro de padrón y crea una cuenta `BRIGADISTA`; la matrícula es el identificador para iniciar sesión y la contraseña debe tener 10 caracteres como mínimo. El servidor guarda un hash scrypt, nunca la contraseña en claro.

En desarrollo, las altas se guardan en `data/usuarios.json` y `data/brigadistas.json`. Con MongoDB conectado, se guardan en las colecciones `usuarios` y `brigadistas`. Si la colección `usuarios` está vacía, el arranque importa una sola vez las cuentas iniciales de `SIGEB_USERS_JSON` o del archivo privado local. Para Render debe existir al menos una cuenta `ASESORA` inicial en `SIGEB_USERS_JSON` para que alguien pueda iniciar sesión y utilizar el módulo. La creación desde la página requiere MongoDB conectado cuando `SIGEB_REQUIRE_MONGO=true`.
