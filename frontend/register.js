
const API_URL = 'http://localhost:3000/api';

// Элементы страницы
const registerForm = document.getElementById('registerForm');
const registerMessage = document.getElementById('registerMessage');
const registerButton = document.getElementById('registerButton');
const sportsSelect = document.getElementById('sports_id');

// Показ сообщения
function showMessage(message, success = false) {
    registerMessage.textContent = message;
    registerMessage.style.color = success ? '#22c55e' : '#ef4444';
}

// Загрузка видов спорта
async function loadSports() {
    try {
        sportsSelect.innerHTML =
            '<option value="">Загрузка...</option>';

        const response = await fetch(`${API_URL}/sports`);

        if (!response.ok) {
            throw new Error(`Ошибка сервера: ${response.status}`);
        }

        const data = await response.json();

        if (!data.sports || !Array.isArray(data.sports)) {
            throw new Error('Сервер вернул неправильный формат данных');
        }

        sportsSelect.innerHTML =
            '<option value="">Выберите вид спорта</option>';

        if (data.sports.length === 0) {
            sportsSelect.innerHTML =
                '<option value="">Виды спорта отсутствуют</option>';
            return;
        }

        data.sports.forEach(sport => {
            const option = document.createElement('option');

            option.value = sport.id;
            option.textContent = sport.name;

            sportsSelect.appendChild(option);
        });

    } catch (error) {
        console.error('Ошибка загрузки видов спорта:', error);

        sportsSelect.innerHTML =
            '<option value="">Ошибка загрузки видов спорта</option>';

        showMessage('Не удалось загрузить виды спорта. Проверь сервер.');
    }
}

// Регистрация пользователя
registerForm.addEventListener('submit', async function(event) {
    event.preventDefault();

    showMessage('');

    const full_name = document.getElementById('full_name').value.trim();
    const login = document.getElementById('regLogin').value.trim();
    const password = document.getElementById('regPassword').value;
    const sports_id = sportsSelect.value;
    const height = document.getElementById('height').value;
    const weight = document.getElementById('weight').value;
    const birth_date = document.getElementById('birth_date').value;

    // Проверка заполнения
    if (
        !full_name ||
        !login ||
        !password ||
        !sports_id ||
        !height ||
        !weight ||
        !birth_date
    ) {
        showMessage('Заполните все поля!');
        return;
    }

    if (password.length < 8) {
        showMessage('Пароль должен содержать минимум 8 символов');
        return;
    }

    const userData = {
        full_name,
        login,
        password,
        sports_id: Number(sports_id),
        height: Number(height),
        weight: Number(weight),
        birth_date
    };

    try {
        registerButton.disabled = true;
        registerButton.textContent = 'Регистрация...';

        const response = await fetch(`${API_URL}/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(userData)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Ошибка регистрации');
        }

        showMessage('Регистрация прошла успешно! Сейчас вы вернётесь ко входу.', true);

        registerForm.reset();

        setTimeout(() => {
            window.location.href = 'index.html';
        }, 1500);

    } catch (error) {
        console.error('Ошибка регистрации:', error);
        showMessage(error.message || 'Не удалось зарегистрироваться');

    } finally {
        registerButton.disabled = false;
        registerButton.textContent = 'Зарегистрироваться';
    }
});

// Запускаем загрузку видов спорта
document.addEventListener('DOMContentLoaded', loadSports);
