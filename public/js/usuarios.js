document.addEventListener('DOMContentLoaded', async () => {
    const menu = document.getElementById('btnToggleSidebar');
    const sidebar = document.getElementById('sidebarMenu');
    if (menu && sidebar) menu.addEventListener('click', () => sidebar.classList.toggle('abierta'));

    try {
        const respuesta = await fetch('/api/auth/perfil', { cache: 'no-store' });
        if (!respuesta.ok) { window.location.href = '/login'; return; }
        const { usuario } = await respuesta.json();
        if (usuario.rol !== 'ASESORA') { window.location.href = '/asistencia'; return; }
        const nombre = document.getElementById('nombreUsuario');
        const avatar = document.getElementById('avatarUsuario');
        if (nombre) nombre.textContent = usuario.nombreCompleto;
        if (avatar) avatar.textContent = usuario.nombreCompleto.split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
    } catch {
        window.location.href = '/login';
        return;
    }

    document.getElementById('btnActualizarUsuarios')?.addEventListener('click', cargarUsuarios);
    document.getElementById('formAltaBrigadista')?.addEventListener('submit', crearCuenta);
    await cargarUsuarios();
});

async function cargarUsuarios() {
    const tbody = document.getElementById('listaUsuarios');
    const estado = document.getElementById('estadoListaUsuarios');
    estado.textContent = 'Cargando cuentas…';
    tbody.replaceChildren();
    try {
        const respuesta = await fetch('/api/usuarios', { cache: 'no-store' });
        const usuarios = await respuesta.json();
        if (!respuesta.ok) throw new Error(usuarios.mensaje || 'No se pudieron cargar las cuentas.');
        const brigadistas = usuarios.filter(usuario => usuario.rol === 'BRIGADISTA');
        if (!brigadistas.length) { estado.textContent = 'Todavía no hay cuentas de brigadistas.'; return; }
        estado.textContent = `${brigadistas.length} cuenta${brigadistas.length === 1 ? '' : 's'} de brigadista`;
        const fragmento = document.createDocumentFragment();
        brigadistas.forEach(usuario => {
            const fila = document.createElement('tr');
            const nombre = document.createElement('td');
            nombre.textContent = usuario.nombreCompleto || 'Sin nombre';
            const matricula = document.createElement('td');
            matricula.textContent = usuario.matricula || usuario.identificador || '—';
            const estadoCelda = document.createElement('td');
            const estadoBadge = document.createElement('span');
            estadoBadge.className = usuario.activo ? 'badge-activo' : 'badge bg-secondary';
            estadoBadge.textContent = usuario.activo ? 'Activa' : 'Inactiva';
            estadoCelda.appendChild(estadoBadge);
            fila.append(nombre, matricula, estadoCelda);
            fragmento.appendChild(fila);
        });
        tbody.appendChild(fragmento);
    } catch (error) {
        estado.textContent = error.message || 'Error al consultar cuentas.';
    }
}

async function crearCuenta(evento) {
    evento.preventDefault();
    const formulario = evento.currentTarget;
    const boton = document.getElementById('btnCrearUsuario');
    const mensaje = document.getElementById('mensajeAlta');
    const campos = new FormData(formulario);
    const datos = Object.fromEntries(campos.entries());
    boton.disabled = true;
    boton.textContent = 'Guardando…';
    mensaje.textContent = '';
    mensaje.className = 'alta-status';
    try {
        const respuesta = await fetch('/api/usuarios/brigadistas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });
        const resultado = await respuesta.json();
        if (!respuesta.ok || !resultado.exito) throw new Error(resultado.mensaje || 'No se pudo crear la cuenta.');
        mensaje.textContent = `${resultado.mensaje} Usuario: ${resultado.usuario.matricula}`;
        mensaje.classList.add('text-success');
        formulario.reset();
        await cargarUsuarios();
    } catch (error) {
        mensaje.textContent = error.message || 'No se pudo guardar la cuenta.';
        mensaje.classList.add('text-danger');
    } finally {
        boton.disabled = false;
        boton.textContent = 'Crear cuenta';
    }
}
