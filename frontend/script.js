
const API_URL = 'http://localhost:3000';

const loginForm = document.getElementById('loginForm');

if (loginForm) {
    loginForm.addEventListener('submit', async function(event) {
        event.preventDefault();

        const loginInput = document.querySelector('#loginForm input#login');
        const passwordInput = document.querySelector('#loginForm input#password');
        const message = document.getElementById('loginMessage');

        if (!loginInput || !passwordInput) {
            message.textContent = 'Не найдены поля логина или пароля';
            return;
        }

        const login = loginInput.value.trim();
        const password = passwordInput.value;

        message.textContent = 'Проверяем данные...';

        try {
            const response = await fetch(`${API_URL}/api/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ login, password })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || 'Ошибка входа');
            }

            localStorage.setItem('token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));

            window.location.href = 'profile.html';

        } catch (error) {
            console.error('Ошибка входа:', error);
            message.textContent = error.message || 'Ошибка подключения к серверу';
        }
    });
}
