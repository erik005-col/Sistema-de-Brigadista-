# Resultados de pruebas del módulo de asistencia

## Ejecución

Comando: `npm test`

Entorno: directorio temporal aislado creado por `test/test_asistencia.js`. Las pruebas no escriben en `data/asistencias.json`, `data/brigadistas.json`, `data/codigos_qr.json` ni `data/usuarios.json` del proyecto.

## Resultado de la última ejecución local

**23 de 23 pruebas unitarias aprobadas y 14 de 14 pruebas de integración HTTP aprobadas.**

Casos unitarios cubiertos:

1. Formato de fecha y hora de Sinaloa.
2. Coordenadas dentro del radio.
3. Coordenadas fuera del radio.
4. Coordenadas inválidas.
5. QR registrado y vigente.
6. QR desconocido.
7. QR expirado.
8. Renovación e invalidación del QR anterior.
9. Desactivación del QR.
10. Reactivación mediante generación de un nuevo QR.
11. Matrícula inexistente.
12. Brigadista inactivo.
13. Registro correcto de entrada.
14. Protección ante escaneo inmediato accidental.
15. Registro de salida y recálculo de horas.
16. Rechazo de una segunda jornada completada el mismo día.
17. Rechazo de ubicación fuera del radio.
18. Protección ante dos solicitudes simultáneas en el mismo proceso.
19. El historial personal solo devuelve registros de la matrícula autenticada.
20. Rechazo de API sin sesión.
21. Rechazo de rol no autorizado.
22. Exclusión de campos privados del objeto de sesión.
23. Verificación de hash de contraseña.

## Limitaciones de esta ejecución

- No se probó conexión real a MongoDB Atlas.
- No se probó la cámara física ni permisos GPS de un celular.
- No se probó Render ni se realizó despliegue.
- La prueba de concurrencia cubre solicitudes simultáneas en un mismo proceso Node.js. La protección entre procesos en producción depende del índice único parcial de MongoDB.
- No se validó el historial real de producción ni se modificaron datos remotos.

## Integración HTTP

La segunda batería inicia el servidor en puertos locales temporales y valida login, cookie `HttpOnly`, perfil sin contraseña, consulta de estado, matrícula derivada de sesión, historial personal, separación de roles, renovación del QR, cierre de sesión y bloqueo de registros cuando el entorno está marcado como producción pero MongoDB no está conectado. Resultado: **14/14 aprobadas**.
