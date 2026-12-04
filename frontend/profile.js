
const API_URL = 'http://localhost:3000/api';

const token = localStorage.getItem('token');

let currentUser = null;
let fighterData = null;
let workoutsData = [];
let sparringsData = [];
let fightersData = [];

// Проверка авторизации
if (!token) {
    alert('Сначала войдите в аккаунт');
    window.location.href = 'index.html';
}

// Общая функция запросов к серверу
async function apiRequest(url, options = {}) {
    const response = await fetch(`${API_URL}${url}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(options.headers || {})
        }
    });

    const data = await response.json();

    if (response.status === 401) {
        logout();
        throw new Error('Необходимо войти в аккаунт');
    }

    if (!response.ok) {
        throw new Error(data.message || 'Ошибка запроса');
    }

    return data;
}

// Защита текста при выводе в HTML
function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    })[char]);
}

// Форматирование даты
function formatDate(value) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value).slice(0, 10);
    }

    return date.toLocaleDateString('ru-RU');
}

// Сообщения
function showMessage(elementId, message, success = false) {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.style.color = success ? '#54d68a' : '#ff5429';
}

// --------------------------------------------------
// ЗАГРУЗКА ПОЛЬЗОВАТЕЛЯ
// --------------------------------------------------

async function loadProfile() {
    try {
        currentUser = await apiRequest('/profile');

        document.getElementById('userLogin').textContent =
            currentUser.login;

        document.getElementById('avatar').textContent =
            currentUser.login.charAt(0).toUpperCase();

        document.getElementById('userRole').textContent =
            currentUser.role_name || 'Пользователь';

        document.getElementById('topUser').textContent =
            currentUser.login;

        document.getElementById('roleCard').textContent =
            currentUser.role_name || 'Пользователь';

        document.getElementById('profileLogin').textContent =
            currentUser.login;

        // Доступ к разделам по ролям
        const isManager = currentUser.role_name === 'Менеджер';
        const isAdmin = currentUser.role_name === 'Администратор';

        document.getElementById('fightersMenu').hidden =
            !(isManager || isAdmin);

        document.getElementById('adminMenu').hidden =
            !isAdmin;

        if (isAdmin) {
            document.getElementById('adminContent').textContent =
                'Раздел администратора. Управление пользователями и данными подключим отдельным этапом.';
        }

        // Для бойца загружаем его личные данные
        if (!isManager && !isAdmin) {
            await loadFighterProfile();
            await loadWorkouts();
            await loadSparrings();
        } else {
            // Менеджер и администратор работают со списком бойцов
            await loadFighters();
        }

        updateHome();

    } catch (error) {
        console.error('Ошибка загрузки пользователя:', error);
        alert(error.message || 'Не удалось загрузить профиль');
    }
}

// --------------------------------------------------
// ПРОФИЛЬ БОЙЦА
// --------------------------------------------------

async function loadFighterProfile() {
    try {
        const data = await apiRequest('/fighter/profile');

        fighterData = data.fighter;

        document.getElementById('fullName').textContent =
            fighterData.full_name || 'Не указано';

        document.getElementById('fighterSport').textContent =
            fighterData.sport || 'Не указан';

        document.getElementById('fighterHeight').textContent =
            fighterData.height
                ? fighterData.height + ' см'
                : 'Не указан';

        document.getElementById('fighterWeight').textContent =
            fighterData.weight
                ? fighterData.weight + ' кг'
                : 'Не указан';

        document.getElementById('fighterBirthDate').textContent =
            formatDate(fighterData.birth_date);

        document.getElementById('sport').textContent =
            fighterData.sport || 'Не указан';

    } catch (error) {
        console.error('Ошибка профиля бойца:', error);

        document.getElementById('fullName').textContent =
            'Профиль не найден';
    }
}

// --------------------------------------------------
// ПЕРЕКЛЮЧЕНИЕ ВКЛАДОК
// --------------------------------------------------

const pages = {
    home: 'Главная',
    profile: 'Мой профиль',
    workouts: 'Тренировки',
    sparrings: 'Спарринги',
    fighters: 'Бойцы',
    admin: 'Управление'
};

async function showPage(page, button) {
    if (!pages[page]) return;

    const isManager = currentUser?.role_name === 'Менеджер';
    const isAdmin = currentUser?.role_name === 'Администратор';

    if (page === 'fighters' && !isManager && !isAdmin) return;
    if (page === 'admin' && !isAdmin) return;

    document.querySelectorAll('.page-section').forEach(section => {
        section.hidden = true;
    });

    const selectedPage = document.getElementById(`${page}Page`);

    if (!selectedPage) return;

    selectedPage.hidden = false;

    document.getElementById('pageTitle').textContent =
        pages[page];

    document.querySelectorAll('.menu').forEach(item => {
        item.classList.remove('active');
    });

    if (button) {
        button.classList.add('active');
    }

    // Обновляем информацию при открытии вкладки
    try {
        if (page === 'profile') {
            await loadFighterProfile();
        }

        if (page === 'workouts') {
            await loadWorkoutTypes();
            await loadWorkouts();
        }

        if (page === 'sparrings') {
            await loadSparrings();
        }

        if (page === 'fighters') {
            await loadFighters();
        }

        if (page === 'home') {
            updateHome();
        }
    } catch (error) {
        console.error(error);
    }
}

// --------------------------------------------------
// ГЛАВНАЯ СТРАНИЦА
// --------------------------------------------------

function updateHome() {
    document.getElementById('workoutCount').textContent =
        workoutsData.length;

    document.getElementById('sparringCount').textContent =
        sparringsData.length;
}

// --------------------------------------------------
// ТИПЫ ТРЕНИРОВОК
// --------------------------------------------------

async function loadWorkoutTypes() {
    try {
        const data = await apiRequest('/workout-types');

        const select = document.getElementById('workoutType');
        const selectedValue = select.value;

        select.innerHTML =
            '<option value="">Выберите тип тренировки</option>';

        data.workoutTypes.forEach(type => {
            const option = document.createElement('option');

            option.value = type.id;
            option.textContent = type.name;

            select.appendChild(option);
        });

        if (selectedValue) {
            select.value = selectedValue;
        }

    } catch (error) {
        console.error('Ошибка загрузки типов:', error);
        showMessage('workoutMessage', error.message);
    }
}

// --------------------------------------------------
// ТРЕНИРОВКИ: ЗАГРУЗКА
// --------------------------------------------------

async function loadWorkouts() {
    try {
        const data = await apiRequest('/workouts');

        workoutsData = data.workouts || [];

        renderWorkouts();
        updateHome();

    } catch (error) {
        console.error('Ошибка загрузки тренировок:', error);

        document.getElementById('workoutsList').textContent =
            error.message;
    }
}

// Отображение тренировок
function renderWorkouts() {
    const container = document.getElementById('workoutsList');

    if (workoutsData.length === 0) {
        container.innerHTML =
            '<p class="empty-message">У вас пока нет тренировок.</p>';
        return;
    }

    container.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>ID</th>
                    <th>Тип</th>
                    <th>Дата</th>
                    <th>Время</th>
                    <th>Описание</th>
                    <th>Действия</th>
                </tr>
            </thead>
            <tbody>
                ${workoutsData.map(workout => `
                    <tr>
                        <td>${escapeHTML(workout.id)}</td>
                        <td>${escapeHTML(workout.workout_type || '—')}</td>
                        <td>${escapeHTML(formatDate(workout.workout_date))}</td>
                        <td>${escapeHTML(workout.duration)} мин.</td>
                        <td>${escapeHTML(workout.description || '—')}</td>
                        <td>
                            <button class="action-button"
                                data-action="edit-workout"
                                data-id="${escapeHTML(workout.id)}">
                                Изменить
                            </button>
                            <button class="action-button delete"
                                data-action="delete-workout"
                                data-id="${escapeHTML(workout.id)}">
                                Удалить
                            </button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

// Добавление и изменение тренировки
document.getElementById('workoutForm').addEventListener(
    'submit',
    async function(event) {
        event.preventDefault();

        const id = document.getElementById('workoutId').value;

        const workout = {
            workout_type_id: Number(
                document.getElementById('workoutType').value
            ),
            workout_date: document.getElementById('workoutDate').value,
            duration: Number(
                document.getElementById('workoutDuration').value
            ),
            description:
                document.getElementById('workoutDescription').value.trim()
        };

        try {
            const button = document.getElementById('workoutSubmit');
            button.disabled = true;

            if (id) {
                await apiRequest(`/workouts/${id}`, {
                    method: 'PUT',
                    body: JSON.stringify(workout)
                });

                showMessage('workoutMessage', 'Тренировка изменена!', true);
            } else {
                await apiRequest('/workouts', {
                    method: 'POST',
                    body: JSON.stringify(workout)
                });

                showMessage('workoutMessage', 'Тренировка добавлена!', true);
            }

            resetWorkoutForm();
            await loadWorkouts();

        } catch (error) {
            showMessage('workoutMessage', error.message);
        } finally {
            document.getElementById('workoutSubmit').disabled = false;
        }
    }
);

// Редактирование тренировки
function editWorkout(id) {
    const workout = workoutsData.find(item => item.id == id);

    if (!workout) return;

    document.getElementById('workoutId').value = workout.id;
    document.getElementById('workoutType').value =
        workout.workout_type_id;

    document.getElementById('workoutDate').value =
        String(workout.workout_date).slice(0, 10);

    document.getElementById('workoutDuration').value =
        workout.duration;

    document.getElementById('workoutDescription').value =
        workout.description || '';

    document.getElementById('workoutSubmit').textContent =
        'Сохранить изменения';

    document.getElementById('cancelWorkoutEdit').hidden = false;

    document.getElementById('workoutForm').scrollIntoView({
        behavior: 'smooth'
    });
}

// Удаление тренировки
async function deleteWorkout(id) {
    if (!confirm('Удалить эту тренировку?')) return;

    try {
        await apiRequest(`/workouts/${id}`, {
            method: 'DELETE'
        });

        await loadWorkouts();

        showMessage('workoutMessage', 'Тренировка удалена!', true);

    } catch (error) {
        showMessage('workoutMessage', error.message);
    }
}

// Очистка формы тренировки
function resetWorkoutForm() {
    document.getElementById('workoutForm').reset();

    document.getElementById('workoutId').value = '';

    document.getElementById('workoutSubmit').textContent =
        'Добавить тренировку';

    document.getElementById('cancelWorkoutEdit').hidden = true;
}

document.getElementById('cancelWorkoutEdit').addEventListener(
    'click',
    resetWorkoutForm
);

// --------------------------------------------------
// СПАРРИНГИ: ЗАГРУЗКА
// --------------------------------------------------

async function loadSparrings() {
    try {
        const data = await apiRequest('/sparrings');

        sparringsData = data.sparrings || [];

        renderSparrings();
        updateHome();

    } catch (error) {
        console.error('Ошибка загрузки спаррингов:', error);

        document.getElementById('sparringsList').textContent =
            error.message;
    }
}

// Отображение спаррингов
function renderSparrings() {
    const container = document.getElementById('sparringsList');

    if (sparringsData.length === 0) {
        container.innerHTML =
            '<p class="empty-message">У вас пока нет спаррингов.</p>';
        return;
    }

    container.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>ID</th>
                    <th>Соперник</th>
                    <th>Дата</th>
                    <th>Результат</th>
                    <th>Примечания</th>
                    <th>Действия</th>
                </tr>
            </thead>
            <tbody>
                ${sparringsData.map(sparring => `
                    <tr>
                        <td>${escapeHTML(sparring.id)}</td>
                        <td>${escapeHTML(sparring.opponent_name)}</td>
                        <td>${escapeHTML(formatDate(sparring.sparring_date))}</td>
                        <td>${escapeHTML(sparring.result || '—')}</td>
                        <td>${escapeHTML(sparring.notes || '—')}</td>
                        <td>
                            <button class="action-button"
                                data-action="edit-sparring"
                                data-id="${escapeHTML(sparring.id)}">
                                Изменить
                            </button>
                            <button class="action-button delete"
                                data-action="delete-sparring"
                                data-id="${escapeHTML(sparring.id)}">
                                Удалить
                            </button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

// Добавление и изменение спарринга
document.getElementById('sparringForm').addEventListener(
    'submit',
    async function(event) {
        event.preventDefault();

        const id = document.getElementById('sparringId').value;

        const sparring = {
            opponent_name:
                document.getElementById('opponentName').value.trim(),

            sparring_date:
                document.getElementById('sparringDate').value,

            result:
                document.getElementById('sparringResult').value,

            notes:
                document.getElementById('sparringNotes').value.trim()
        };

        try {
            const button = document.getElementById('sparringSubmit');
            button.disabled = true;

            if (id) {
                await apiRequest(`/sparrings/${id}`, {
                    method: 'PUT',
                    body: JSON.stringify(sparring)
                });

                showMessage('sparringMessage', 'Спарринг изменён!', true);
            } else {
                await apiRequest('/sparrings', {
                    method: 'POST',
                    body: JSON.stringify(sparring)
                });

                showMessage('sparringMessage', 'Спарринг добавлен!', true);
            }

            resetSparringForm();
            await loadSparrings();

        } catch (error) {
            showMessage('sparringMessage', error.message);
        } finally {
            document.getElementById('sparringSubmit').disabled = false;
        }
    }
);

// Редактирование спарринга
function editSparring(id) {
    const sparring = sparringsData.find(item => item.id == id);

    if (!sparring) return;

    document.getElementById('sparringId').value = sparring.id;
    document.getElementById('opponentName').value =
        sparring.opponent_name;

    document.getElementById('sparringDate').value =
        String(sparring.sparring_date).slice(0, 10);

    document.getElementById('sparringResult').value =
        sparring.result || '';

    document.getElementById('sparringNotes').value =
        sparring.notes || '';

    document.getElementById('sparringSubmit').textContent =
        'Сохранить изменения';

    document.getElementById('cancelSparringEdit').hidden = false;

    document.getElementById('sparringForm').scrollIntoView({
        behavior: 'smooth'
    });
}

// Удаление спарринга
async function deleteSparring(id) {
    if (!confirm('Удалить этот спарринг?')) return;

    try {
        await apiRequest(`/sparrings/${id}`, {
            method: 'DELETE'
        });

        await loadSparrings();

        showMessage('sparringMessage', 'Спарринг удалён!', true);

    } catch (error) {
        showMessage('sparringMessage', error.message);
    }
}

// Очистка формы спарринга
function resetSparringForm() {
    document.getElementById('sparringForm').reset();

    document.getElementById('sparringId').value = '';

    document.getElementById('sparringSubmit').textContent =
        'Добавить спарринг';

    document.getElementById('cancelSparringEdit').hidden = true;
}

document.getElementById('cancelSparringEdit').addEventListener(
    'click',
    resetSparringForm
);

// --------------------------------------------------
// СПИСОК БОЙЦОВ
// --------------------------------------------------

async function loadFighters() {
    try {
        const data = await apiRequest('/fighters');

        fightersData = data.fighters || [];

        renderFighters();

    } catch (error) {
        console.error('Ошибка загрузки бойцов:', error);

        document.getElementById('fightersList').textContent =
            error.message;
    }
}

function renderFighters() {
    const container = document.getElementById('fightersList');

    if (fightersData.length === 0) {
        container.innerHTML =
            '<p class="empty-message">Список бойцов пуст.</p>';
        return;
    }

    container.innerHTML = `
        <table class="data-table">
            <thead>
                <tr>
                    <th>ID</th>
                    <th>ФИО</th>
                    <th>Логин</th>
                    <th>Вид спорта</th>
                    <th>Рост</th>
                    <th>Вес</th>
                    <th>Дата рождения</th>
                </tr>
            </thead>
            <tbody>
                ${fightersData.map(fighter => `
                    <tr>
                        <td>${escapeHTML(fighter.id)}</td>
                        <td>${escapeHTML(fighter.full_name)}</td>
                        <td>${escapeHTML(fighter.login)}</td>
                        <td>${escapeHTML(fighter.sport || '—')}</td>
                        <td>${escapeHTML(fighter.height)} см</td>
                        <td>${escapeHTML(fighter.weight ?? '—')} кг</td>
                        <td>${escapeHTML(formatDate(fighter.birth_date))}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

// --------------------------------------------------
// КНОПКИ ТАБЛИЦ
// --------------------------------------------------

document.addEventListener('click', function(event) {
    const button = event.target.closest('[data-action]');

    if (!button) return;

    const id = button.dataset.id;

    switch (button.dataset.action) {
        case 'edit-workout':
            editWorkout(id);
            break;

        case 'delete-workout':
            deleteWorkout(id);
            break;

        case 'edit-sparring':
            editSparring(id);
            break;

        case 'delete-sparring':
            deleteSparring(id);
            break;
    }
});

// --------------------------------------------------
// ВЫХОД
// --------------------------------------------------

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    window.location.href = 'index.html';
}

// --------------------------------------------------
// ЗАПУСК
// --------------------------------------------------

loadProfile();
