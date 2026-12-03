/* SIGEB - Gestión de Brigadistas (ABC: Altas, Bajas y Cambios) */
'use strict';

let brigadistasLista = [];

function mostrarToastUsuario(mensaje, tipo = 'exito') {
    const contenedor = document.getElementById('toastContenedorUsuarios');
    if (!contenedor) return;
    const colores = { exito: '#059669', error: '#dc2626', info: '#2563eb' };
    const div = document.createElement('div');
    div.style.cssText = `background:#fff;border:1px solid #e3e8ef;border-left:4px solid ${colores[tipo] || colores.info};border-radius:10px;padding:.75rem 1rem;margin-bottom:.5rem;box-shadow:0 4px 16px rgba(11,26,48,.1);font-size:.82rem;display:flex;align-items:center;gap:.6rem;`;
    const span = document.createElement('span');
    span.style.flex = '1';
    span.textContent = mensaje;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = '✕';
    btn.style.cssText = 'background:none;border:none;color:#9db0cb;cursor:pointer;font-size:1rem;padding:0;';
    btn.addEventListener('click', () => div.remove());
    div.append(span, btn);
    contenedor.appendChild(div);
    setTimeout(() => div.remove(), 5000);
}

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
    document.getElementById('formEditarBrigadista')?.addEventListener('submit', guardarEdicion);
    document.getElementById('filtroUsuarios')?.addEventListener('input', renderTablaFiltrada);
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
        brigadistasLista = usuarios.filter(usuario => usuario.rol === 'BRIGADISTA');
        renderTablaFiltrada();
    } catch (error) {
        estado.textContent = error.message || 'Error al consultar cuentas.';
    }
}

function renderTablaFiltrada() {
    const tbody = document.getElementById('listaUsuarios');
    const estado = document.getElementById('estadoListaUsuarios');
    const filtro = (document.getElementById('filtroUsuarios')?.value || '').toLowerCase().trim();
    const lista = filtro
        ? brigadistasLista.filter(u => `${u.nombreCompleto} ${u.matricula || ''} ${u.carrera || ''}`.toLowerCase().includes(filtro))
        : brigadistasLista;

    if (!brigadistasLista.length) {
        estado.textContent = 'Todavía no hay cuentas de brigadistas.';
        tbody.replaceChildren();
        return;
    }
    estado.textContent = `${lista.length} de ${brigadistasLista.length} cuenta${brigadistasLista.length === 1 ? '' : 's'}`;

    const fragmento = document.createDocumentFragment();
    lista.forEach(usuario => {
        const fila = document.createElement('tr');
        const nombre = document.createElement('td');
        const divNombre = document.createElement('div');
        divNombre.className = 'fw-semibold text-dark';
        divNombre.textContent = usuario.nombreCompleto || 'Sin nombre';
        nombre.appendChild(divNombre);
        if (usuario.carrera) {
            const divCar = document.createElement('div');
            divCar.className = 'text-muted';
            divCar.style.fontSize = '.72rem';
            divCar.textContent = usuario.carrera;
            nombre.appendChild(divCar);
        }

        const matricula = document.createElement('td');
        matricula.textContent = usuario.matricula || usuario.identificador || '—';

        const estadoCelda = document.createElement('td');
        const estadoBadge = document.createElement('span');
        estadoBadge.className = usuario.activo ? 'badge-activo' : 'badge-baja';
        estadoBadge.textContent = usuario.activo ? 'Activa' : 'Baja';
        estadoCelda.appendChild(estadoBadge);

        const acciones = document.createElement('td');
        acciones.className = 'text-end text-nowrap';
        const btnEditar = document.createElement('button');
        btnEditar.type = 'button';
        btnEditar.className = 'btn btn-sm btn-sigeb-secundario btn-accion-abc me-1';
        btnEditar.textContent = 'Editar';
        btnEditar.addEventListener('click', () => abrirModalEditar(usuario));

        const btnEstado = document.createElement('button');
        btnEstado.type = 'button';
        btnEstado.className = usuario.activo
            ? 'btn btn-sm btn-outline-danger btn-accion-abc'
            : 'btn btn-sm btn-outline-success btn-accion-abc';
        btnEstado.textContent = usuario.activo ? 'Dar de baja' : 'Reactivar';
        btnEstado.addEventListener('click', () => confirmarCambioEstado(usuario));

        acciones.append(btnEditar, btnEstado);
        fila.append(nombre, matricula, estadoCelda, acciones);
        fragmento.appendChild(fila);
    });
    tbody.replaceChildren(fragmento);
}

function abrirModalEditar(usuario) {
    document.getElementById('editMatricula').value = usuario.matricula || '';
    document.getElementById('editMatriculaVisible').value = usuario.matricula || '';
    document.getElementById('editNombre').value = usuario.nombreCompleto || '';
    document.getElementById('editCarrera').value = usuario.carrera || '';
    document.getElementById('editPassword').value = '';
    const msg = document.getElementById('mensajeEditar');
    msg.textContent = '';
    msg.className = 'alta-status';
    bootstrap.Modal.getOrCreateInstance(document.getElementById('modalEditarBrigadista')).show();
}

async function guardarEdicion(evento) {
    evento.preventDefault();
    const matriculaOriginal = document.getElementById('editMatricula').value.trim();
    const nuevaMatricula = document.getElementById('editMatriculaVisible').value.trim().toUpperCase();
    const nombreCompleto = document.getElementById('editNombre').value.trim();
    const carrera = document.getElementById('editCarrera').value.trim();
    const password = document.getElementById('editPassword').value;
    const btn = document.getElementById('btnGuardarEdicion');
    const msg = document.getElementById('mensajeEditar');

    btn.disabled = true;
    btn.textContent = 'Guardando…';
    msg.textContent = '';

    try {
        const resp = await fetch(`/api/usuarios/brigadistas/${encodeURIComponent(matriculaOriginal)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ matricula: nuevaMatricula, nombreCompleto, carrera, ...(password ? { password } : {}) })
        });
        const datos = await resp.json();
        if (!resp.ok || !datos.exito) throw new Error(datos.mensaje || 'No se pudo actualizar.');
        bootstrap.Modal.getInstance(document.getElementById('modalEditarBrigadista'))?.hide();
        mostrarToastUsuario(datos.mensaje || 'Datos actualizados.', 'exito');
        await cargarUsuarios();
    } catch (err) {
        msg.textContent = err.message;
        msg.className = 'alta-status text-danger';
    } finally {
        btn.disabled = false;
        btn.textContent = 'Guardar cambios';
    }
}

function confirmarCambioEstado(usuario) {
    const modalEl = document.getElementById('modalConfirmarEstado');
    const titulo = document.getElementById('modalEstadoTitulo');
    const mensaje = document.getElementById('modalEstadoMensaje');
    const btnConfirmar = document.getElementById('btnConfirmarCambioEstado');

    const nuevoEstado = !usuario.activo;
    titulo.textContent = nuevoEstado ? 'Reactivar brigadista' : 'Dar de baja brigadista';
    mensaje.textContent = nuevoEstado
        ? `¿Deseas reactivar la cuenta de ${usuario.nombreCompleto} (${usuario.matricula})? Podrá volver a iniciar sesión y registrar asistencia.`
        : `¿Deseas dar de baja a ${usuario.nombreCompleto} (${usuario.matricula})? No podrá iniciar sesión ni registrar asistencia, pero se conservará su historial.`;
    btnConfirmar.className = nuevoEstado ? 'btn btn-sm btn-success' : 'btn btn-sm btn-danger';
    btnConfirmar.textContent = nuevoEstado ? 'Reactivar' : 'Dar de baja';

    const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
    const handler = async () => {
        btnConfirmar.removeEventListener('click', handler);
        btnConfirmar.disabled = true;
        try {
            const resp = await fetch(`/api/usuarios/brigadistas/${encodeURIComponent(usuario.matricula)}/estado`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ activo: nuevoEstado })
            });
            const datos = await resp.json();
            if (!resp.ok || !datos.exito) throw new Error(datos.mensaje || 'Error al cambiar el estado.');
            modal.hide();
            mostrarToastUsuario(datos.mensaje, 'info');
            await cargarUsuarios();
        } catch (err) {
            mostrarToastUsuario(err.message, 'error');
        } finally {
            btnConfirmar.disabled = false;
        }
    };
    btnConfirmar.onclick = handler;
    modal.show();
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
        boton.textContent = 'Registrar alta';
    }
}
