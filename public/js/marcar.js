(() => {
  const estado = document.getElementById('estado');
  const login = document.getElementById('login');
  const qr = new URLSearchParams(location.search).get('qr');
  const mostrar = (texto, clase = '') => { estado.textContent = texto; estado.className = clase; };
  if (!qr) { mostrar('El enlace no contiene un código de registro. Escanea nuevamente la pantalla.', 'error'); return; }
  mostrar('Verificando sesión…');
  fetch('/api/auth/perfil', { cache: 'no-store' }).then(async perfil => {
    if (perfil.status === 401) {
      mostrar('Inicia sesión para registrar tu asistencia.');
      login.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
      login.hidden = false;
      return null;
    }
    if (!perfil.ok) throw new Error('No fue posible verificar tu sesión. Comprueba tu conexión e inténtalo de nuevo.');
    const datosPerfil = await perfil.json();
    if (datosPerfil.usuario?.rol !== 'BRIGADISTA') throw new Error('Esta cuenta no tiene permiso para registrar asistencia.');
    if (!navigator.geolocation || !window.isSecureContext) throw new Error('Este navegador no puede compartir ubicación. Abre el enlace en un sitio seguro (HTTPS).');
    mostrar('Obteniendo tu ubicación… Permite el acceso cuando el navegador lo solicite.');
    navigator.geolocation.getCurrentPosition(async pos => {
      try {
        const respuesta = await fetch('/api/asistencia/registro', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({codigoQr:qr,latitud:pos.coords.latitude,longitud:pos.coords.longitude,precision:pos.coords.accuracy}) });
        const r = await respuesta.json();
        if (!respuesta.ok || !r.valido) {
          if (r.codigoError === 'QR_INVALIDO') throw new Error('El código cambió. Escanea nuevamente la pantalla.');
          if (r.codigoError === 'UBICACION_FUERA_DE_RANGO') throw new Error(`Estás demasiado lejos del punto de registro (distancia detectada: ${r.distancia} metros).`);
          throw new Error(r.error || 'No fue posible registrar tu asistencia. Inténtalo nuevamente.');
        }
        const tipo = r.tipo === 'ENTRADA' ? 'ENTRADA' : 'SALIDA';
        mostrar(`${tipo} REGISTRADA · ${r.registro.nombreCompleto} · ${tipo === 'ENTRADA' ? r.registro.horaEntrada : r.registro.horaSalida}`, 'ok');
        document.body.classList.add('registro-confirmado');
        const irPanel = document.getElementById('irPanel');
        if (irPanel) irPanel.hidden = false;
        if (navigator.vibrate) navigator.vibrate(200);
      } catch (e) { mostrar(e.message || 'No fue posible registrar tu asistencia.', 'error'); }
    }, err => {
      if (err.code === 1) mostrar('Activa la ubicación en el candado de la barra de direcciones y recarga la página.', 'error');
      else if (err.code === 3) mostrar('No pudimos obtener la ubicación a tiempo. Acércate a una ventana y recarga la página.', 'error');
      else mostrar('No pudimos obtener tu ubicación. Activa el GPS y recarga la página.', 'error');
    }, { enableHighAccuracy:true, timeout:8000, maximumAge:0 });
  }).catch(e => mostrar(e.message, 'error'));
})();
