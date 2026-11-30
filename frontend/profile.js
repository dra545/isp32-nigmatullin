
const API_URL = 'http://localhost:3000';

const token = localStorage.getItem('token');
const savedUser = JSON.parse(localStorage.getItem('user') || 'null');

if (!token || !savedUser) {
    window.location.href = 'index.html';
}

async function loadProfile() {
    try {
        const response = await fetch(API_URL + '/api/profile', {
            headers: {
                'Authorization': 'Bearer ' + token
            }
        });

        if (!response.ok) {
            logout();
            return;
        }

        const data = await response.json();
        const user = data.user;

        const login = user.login;
        const role = user.role || 'Пользователь';

        document.getElementById('userLogin').textContent = login;
        document.getElementById('userRole').textContent = role;
        document.getElementById('topUser').textContent = login;
        document.getElementById('avatar').textContent =
            login.charAt(0).toUpperCase();

        document.getElementById('roleCard').textContent = role;

        // Настройка меню по роли
        const roleLower = role.toLowerCase();

        const isManager =
            roleLower.includes('менеджер') ||
            roleLower.includes('manager');

        const isAdmin =
            roleLower.includes('администратор') ||
            roleLower.includes('admin');

        document.getElementById('fightersMenu')
            .style.display = isManager || isAdmin
            ? 'block'
            : 'none';

        document.getElementById('adminMenu')
            .style.display = isAdmin
            ? 'block'
            : 'none';

    } catch (error) {
        console.error(error);
        alert('Не удалось загрузить профиль. Проверь сервер.');
    }
}

function showPage(page, button) {
    document.querySelectorAll('.menu').forEach(item => {
        item.classList.remove('active');
    });

    button.classList.add('active');

    const title = document.getElementById('pageTitle');
    const content = document.getElementById('content');

    const pages = {
        home: 'Главная',
        profile: 'Мой профиль',
        workouts: 'Тренировки',
        sparrings: 'Спарринги',
        fighters: 'Бойцы',
        admin: 'Управление'
    };

    title.textContent = pages[page];

    if (page === 'home') {
    content.innerHTML = `
        <div class="welcome">
            <p>ТВОЙ СПОРТИВНЫЙ ПУТЬ</p>
            <h2>Стань сильнее.<br>
            <span>Работай каждый день.</span></h2>
            <p>Добро пожаловать в FighterHub.</p>
        </div>
    `;
}

else if (page === 'profile') {
    content.innerHTML = `
        <div class="profile-heading">
            <p>ЛИЧНАЯ ИНФОРМАЦИЯ</p>
            <h2>Профиль бойца</h2>
        </div>

        <div class="profile-info">
            <div class="profile-item">
                <span>ФИО</span>
                <strong id="fullName">Загрузка...</strong>
            </div>

            <div class="profile-item">
                <span>Вид спорта</span>
                <strong id="fighterSport">Загрузка...</strong>
            </div>

            <div class="profile-item">
                <span>Рост</span>
                <strong id="fighterHeight">—</strong>
            </div>

            <div class="profile-item">
                <span>Дата рождения</span>
                <strong id="fighterBirthDate">—</strong>
            </div>

            <div class="profile-item">
                <span>Вес</span>
                <strong id="fighterWeight">Пока не указан</strong>
            </div>
        </div>
    `;
}

else {
    content.innerHTML = `
        <div class="info-block">
            <h2>${pages[page].toUpperCase()}</h2>
            <p>Этот раздел мы подключим на следующих этапах.</p>
        </div>
    `;
}
}

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'index.html';
}

loadProfile();
