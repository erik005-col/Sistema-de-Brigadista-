# SIGEB — Sistema Integral de Brigadistas

Plataforma web para el seguimiento de brigadistas del servicio social del Ejido Ricardo Flores Magón, Sinaloa.

## Requisitos

- Node.js 18 o superior.
- npm.
- MongoDB para el entorno de producción.

## Desarrollo local

1. Instalar dependencias: `npm install`.
2. Copiar `.env.example` a `.env`.
3. Para desarrollo local puede dejarse `NODE_ENV=development` y utilizar el almacenamiento JSON existente; para pruebas de integración con MongoDB, configurar `MONGO_URI`.
4. Iniciar: `npm start`.
5. Abrir `http://localhost:3000/login`.

El almacenamiento JSON se conserva únicamente como alternativa de desarrollo. No debe utilizarse como persistencia de producción.

## Producción en Render

Configurar las variables `NODE_ENV=production`, `SIGEB_REQUIRE_MONGO=true` y `MONGO_URI` desde el panel de Render. No subir el archivo `.env` ni credenciales al repositorio. El archivo local `data/usuarios.json` está excluido por `.gitignore`; para Render, configurar `SIGEB_USERS_JSON` con el contenido JSON de las cuentas y hashes scrypt, sin contraseñas en texto plano. Los endpoints de asistencia y QR responden con HTTP 503 cuando MongoDB no está disponible; no se aceptan registros en memoria como sustituto.

No se incluye un despliegue automático ni se ejecutan cambios remotos desde este repositorio de trabajo.

## Pruebas

Ejecutar `npm test`. La batería crea sus propios archivos de datos en una carpeta temporal y no modifica los archivos de datos del proyecto.

## Documentación técnica

- `docs/MODULO_ASISTENCIA_QR.md`: arquitectura, flujo, reglas y consideraciones previas a producción.
- `docs/RESULTADOS_PRUEBAS_ASISTENCIA.md`: escenarios ejecutados y limitaciones conocidas.

## Limpieza del repositorio Git

La copia recibida ya tenía algunos archivos de `node_modules` versionados. Después de respaldar el proyecto y antes del siguiente commit, se recomienda ejecutar una sola vez:

```bash
git rm -r --cached node_modules
```

El comando deja de versionar las dependencias sin borrar la carpeta local. `.gitignore` evita que vuelvan a agregarse. Las dependencias se reconstruyen con `npm ci` a partir de `package-lock.json`.

### Interfaz visual
La interfaz utiliza una identidad visual institucional en azul marino y azul, con navegación lateral, tarjetas y formularios consistentes. El inicio de sesión cuenta con diseño adaptable a móvil y control para mostrar u ocultar la contraseña. El rediseño es visual y conserva los endpoints y controles de acceso existentes.
