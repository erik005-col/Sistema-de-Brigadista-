// SIGEB - Cierre de sesión compartido (portal de la asesora y vistas de historial)
document.addEventListener('DOMContentLoaded', () => {
    const boton = document.getElementById('btnCerrarSesionSidebar');
    if (!boton) return;
    boton.addEventListener('click', async (e) => {
        e.preventDefault();
        try { await fetch('/api/auth/logout', { method: 'POST' }); } catch (err) {}
        localStorage.removeItem('sigeb_usuario');
        window.location.href = '/login';
    });
});
