const API_URL = 'http://localhost:3000';

const token = localStorage.getItem('token');

if (!token) {
    alert('Сначала войдите в аккаунт');
    window.location.href = 'index.html';
}

// Получение информации о пользователе
async function loadProfile() {
    try {
        const response = await fetch(`${API_URL}/api/profile`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        const user = data.user;

        document.getElementById('userLogin').textContent = user.login;
        document.getElementById('avatar').textContent =
            user.login.charAt(0).toUpperCase();

        document.getElementById('userRole').textContent =
            user.role_name || 'Пользователь';

        document.getElementById('topUser').textContent = user.login;
        document.getElementById('roleCard').textContent =
            user.role_name || 'Пользователь';

        // Получаем данные бойца
        loadFighterProfile();

    } catch (error) {
        console.error(error);
        alert('Не удалось загрузить профиль пользователя');
    }
}

// Получение данных бойца из PostgreSQL
async function loadFighterProfile() {
    try {
        const response = await fetch(
            `${API_URL}/api/fighter/profile`,
            {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message);
        }

        const fighter = data.fighter;

        document.getElementById('fullName').textContent =
            fighter.full_name || 'Не указано';

        document.getElementById('fighterSport').textContent =
            fighter.sport || 'Не указан';

        document.getElementById('fighterHeight').textContent =
            fighter.height ? fighter.height + ' см' : 'Не указан';
            
            document.getElementById('fighterWeight').textContent =
    fighter.weight ? fighter.weight + ' кг' : 'Не указан';

        document.getElementById('fighterBirthDate').textContent =
            fighter.birth_date
                ? fighter.birth_date.toString().slice(0, 10)
                : 'Не указана';

        document.getElementById('sport').textContent =
            fighter.sport || 'Не указан';

    } catch (error) {
        console.error(error);
        document.getElementById('fullName').textContent =
            'Профиль бойца не найден';
    }
}

// Переключение разделов
function showPage(page, button) {
    document.getElementById('pageTitle').textContent =
        button.textContent.trim();

    document.querySelectorAll('.menu').forEach(item => {
        item.classList.remove('active');
    });

    button.classList.add('active');

    const modal = document.getElementById('profileModal');

    modal.style.display = page === 'profile' ? 'flex' : 'none';
}

// Выход из аккаунта
function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    window.location.href = 'index.html';
}

loadProfile();