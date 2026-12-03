// SIGEB - Lógica del Módulo de Autenticación
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('formLogin');
    if (form) {
        form.addEventListener('submit', procesarLogin);
    }

    const password = document.getElementById('inputPassword');
    const togglePassword = document.getElementById('btnMostrarPassword');
    if (password && togglePassword) {
        togglePassword.addEventListener('click', () => {
            const mostrar = password.type === 'password';
            password.type = mostrar ? 'text' : 'password';
            togglePassword.setAttribute('aria-label', mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña');
            togglePassword.setAttribute('aria-pressed', String(mostrar));
        });
    }
});

async function procesarLogin(e) {
    e.preventDefault();
    const usuario = document.getElementById('inputUsuario').value.trim();
    const password = document.getElementById('inputPassword').value.trim();
    const btnSubmit = document.getElementById('btnSubmit');
    const alerta = document.getElementById('alertaLogin');

    if (!usuario || !password) {
        alerta.className = 'alert alert-warning py-2 small text-center mb-3';
        alerta.textContent = 'Completa tu usuario y contraseña para continuar.';
        return;
    }

    btnSubmit.disabled = true;
    btnSubmit.textContent = 'Verificando...';
    alerta.className = 'd-none';

    try {
        const respuesta = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ usuario, password })
        });

        const datos = await respuesta.json();

        if (datos.exito) {
            alerta.className = 'alert alert-success py-2 small text-center mb-3';
            alerta.textContent = 'Acceso concedido. Redirigiendo a su panel...';

            const params = new URLSearchParams(window.location.search);
            const nextUrl = params.get('next');
            const destinoSeguro = nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//')
                ? nextUrl
                : datos.redireccion;

            setTimeout(() => {
                window.location.href = destinoSeguro;
            }, 500);
        } else {
            alerta.className = 'alert alert-danger py-2 small text-center mb-3';
            alerta.textContent = datos.mensaje || 'Error al iniciar sesión.';
            btnSubmit.disabled = false;
            btnSubmit.textContent = 'Entrar al sistema';
        }
    } catch (err) {
        alerta.className = 'alert alert-danger py-2 small text-center mb-3';
        alerta.textContent = 'Error de conexión con el servidor.';
        btnSubmit.disabled = false;
        btnSubmit.textContent = 'Entrar al sistema';
    }
}
