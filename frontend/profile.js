
const API_URL = 'http://localhost:3000/api';

const token = localStorage.getItem('token');

let currentUser = null;
let fighterData = null;
let workoutsData = [];
let sparringsData = [];
let fightersData = [];

let adminUsersData = [];
let adminRolesData = [];

let workoutFilters = {
    q: '',
    type: '',
    dateFrom: '',
    dateTo: '',
    sort: 'date_desc'
};

let sparringFilters = {
    q: '',
    result: '',
    dateFrom: '',
    dateTo: '',
    sort: 'date_desc'
};

let fighterFilters = {
    q: '',
    sport: '',
    sort: 'name_asc'
};

let adminFilters = {
    q: '',
    role_id: '',
    sort: 'id',
    order: 'asc'
};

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

// --------------------------------------------------
// ОБЩИЕ ФУНКЦИИ ФИЛЬТРАЦИИ
// --------------------------------------------------

function getDateOnly(value) {
    return value ? String(value).slice(0, 10) : '';
}

function isDateInRange(value, dateFrom, dateTo) {
    const date = getDateOnly(value);

    if (dateFrom && (!date || date < dateFrom)) return false;
    if (dateTo && (!date || date > dateTo)) return false;

    return true;
}

function sortRecords(records, field, direction = 'asc') {
    return [...records].sort((a, b) => {
        let first = a[field] ?? '';
        let second = b[field] ?? '';

        if (typeof first === 'number' && typeof second === 'number') {
            return direction === 'asc'
                ? first - second
                : second - first;
        }

        first = String(first).toLowerCase();
        second = String(second).toLowerCase();

        const result = first.localeCompare(second, 'ru', {
            numeric: true
        });

        return direction === 'asc' ? result : -result;
    });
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

         document.getElementById('requestsMenu').hidden = false;  

        document.getElementById('adminMenu').hidden =
            !isAdmin;

     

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
    reports: 'Отчёты',
    fighters: 'Бойцы',
    requests: 'Запросы бойцов',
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

        if (page === 'reports') {
    renderReports();
}

if (page === 'requests') {
    await loadRequests();
}

        if (page === 'admin') {
    await loadAdminUsers();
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

function renderWorkouts() {
    const container = document.getElementById('workoutsList');

    const types = [...new Set(
        workoutsData.map(item => item.workout_type).filter(Boolean)
    )];

    container.innerHTML = `
        <div class="search-panel">
            <h3>Поиск и фильтры тренировок</h3>

            <input
                type="text"
                id="workoutSearch"
                placeholder="Поиск по описанию или типу"
                value="${escapeHTML(workoutFilters.q)}"
            >

            <select id="workoutTypeFilter">
                <option value="">Все типы тренировок</option>
                ${types.map(type => `
                    <option value="${escapeHTML(type)}"
                        ${workoutFilters.type === type ? 'selected' : ''}>
                        ${escapeHTML(type)}
                    </option>
                `).join('')}
            </select>

            <label>Дата с</label>
            <input type="date" id="workoutDateFrom"
                value="${escapeHTML(workoutFilters.dateFrom)}">

            <label>Дата по</label>
            <input type="date" id="workoutDateTo"
                value="${escapeHTML(workoutFilters.dateTo)}">

            <select id="workoutSort">
                <option value="date_desc">Сначала новые</option>
                <option value="date_asc">Сначала старые</option>
                <option value="duration_desc">По длительности (убыв.)</option>
                <option value="duration_asc">По длительности (возр.)</option>
                <option value="type_asc">По типу</option>
            </select>

            <button type="button" class="action-button"
                id="resetWorkoutFilters">
                Сбросить фильтры
            </button>
        </div>

        <div id="workoutsTable"></div>
    `;

    const update = () => {
        workoutFilters.q = document.getElementById('workoutSearch').value.trim();
        workoutFilters.type = document.getElementById('workoutTypeFilter').value;
        workoutFilters.dateFrom = document.getElementById('workoutDateFrom').value;
        workoutFilters.dateTo = document.getElementById('workoutDateTo').value;
        workoutFilters.sort = document.getElementById('workoutSort').value;

        renderWorkoutsTable();
    };

    ['workoutSearch', 'workoutTypeFilter', 'workoutDateFrom',
     'workoutDateTo', 'workoutSort'].forEach(id => {
        document.getElementById(id).addEventListener(
            id === 'workoutSearch' ? 'input' : 'change',
            update
        );
    });

    document.getElementById('resetWorkoutFilters').addEventListener('click', () => {
        workoutFilters = {
            q: '',
            type: '',
            dateFrom: '',
            dateTo: '',
            sort: 'date_desc'
        };

        renderWorkouts();
    });

    renderWorkoutsTable();
}

function renderWorkoutsTable() {
    const container = document.getElementById('workoutsTable');

    const q = workoutFilters.q.toLowerCase();

    let filtered = workoutsData.filter(item => {
        const searchText = [
            item.workout_type,
            item.description
        ].join(' ').toLowerCase();

        return (
            (!q || searchText.includes(q)) &&
            (!workoutFilters.type ||
                item.workout_type === workoutFilters.type) &&
            isDateInRange(
                item.workout_date,
                workoutFilters.dateFrom,
                workoutFilters.dateTo
            )
        );
    });

    switch (workoutFilters.sort) {
        case 'date_asc':
            filtered = sortRecords(filtered, 'workout_date', 'asc');
            break;
        case 'duration_desc':
            filtered = sortRecords(filtered, 'duration', 'desc');
            break;
        case 'duration_asc':
            filtered = sortRecords(filtered, 'duration', 'asc');
            break;
        case 'type_asc':
            filtered = sortRecords(filtered, 'workout_type', 'asc');
            break;
        default:
            filtered = sortRecords(filtered, 'workout_date', 'desc');
    }

    if (!filtered.length) {
        container.innerHTML = '<p class="empty-message">Тренировки не найдены.</p>';
        return;
    }

    container.innerHTML = `
        <p>Найдено тренировок: ${filtered.length}</p>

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
                ${filtered.map(workout => `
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

function renderSparrings() {
    const container = document.getElementById('sparringsList');

    container.innerHTML = `
        <div class="search-panel">
            <h3>Поиск и фильтры спаррингов</h3>

            <input
                type="text"
                id="sparringSearch"
                placeholder="Поиск по сопернику или примечаниям"
                value="${escapeHTML(sparringFilters.q)}"
            >

            <select id="sparringResultFilter">
                <option value="">Все результаты</option>
                <option value="Победа">Победа</option>
                <option value="Поражение">Поражение</option>
                <option value="Ничья">Ничья</option>
            </select>

            <label>Дата с</label>
            <input type="date" id="sparringDateFrom"
                value="${escapeHTML(sparringFilters.dateFrom)}">

            <label>Дата по</label>
            <input type="date" id="sparringDateTo"
                value="${escapeHTML(sparringFilters.dateTo)}">

            <select id="sparringSort">
                <option value="date_desc">Сначала новые</option>
                <option value="date_asc">Сначала старые</option>
                <option value="opponent_asc">По имени соперника</option>
            </select>

            <button type="button" class="action-button"
                id="resetSparringFilters">
                Сбросить фильтры
            </button>
        </div>

        <div id="sparringsTable"></div>
    `;

    document.getElementById('sparringResultFilter').value =
        sparringFilters.result;

    const update = () => {
        sparringFilters.q =
            document.getElementById('sparringSearch').value.trim();

        sparringFilters.result =
            document.getElementById('sparringResultFilter').value;

        sparringFilters.dateFrom =
            document.getElementById('sparringDateFrom').value;

        sparringFilters.dateTo =
            document.getElementById('sparringDateTo').value;

        sparringFilters.sort =
            document.getElementById('sparringSort').value;

        renderSparringsTable();
    };

    ['sparringSearch', 'sparringResultFilter', 'sparringDateFrom',
     'sparringDateTo', 'sparringSort'].forEach(id => {
        document.getElementById(id).addEventListener(
            id === 'sparringSearch' ? 'input' : 'change',
            update
        );
    });

    document.getElementById('resetSparringFilters').addEventListener('click', () => {
        sparringFilters = {
            q: '',
            result: '',
            dateFrom: '',
            dateTo: '',
            sort: 'date_desc'
        };

        renderSparrings();
    });

    renderSparringsTable();
}

function renderSparringsTable() {
    const container = document.getElementById('sparringsTable');

    const q = sparringFilters.q.toLowerCase();

    let filtered = sparringsData.filter(item => {
        const searchText = [
            item.opponent_name,
            item.notes
        ].join(' ').toLowerCase();

        return (
            (!q || searchText.includes(q)) &&
            (!sparringFilters.result ||
                item.result === sparringFilters.result) &&
            isDateInRange(
                item.sparring_date,
                sparringFilters.dateFrom,
                sparringFilters.dateTo
            )
        );
    });

    switch (sparringFilters.sort) {
        case 'date_asc':
            filtered = sortRecords(filtered, 'sparring_date', 'asc');
            break;
        case 'opponent_asc':
            filtered = sortRecords(filtered, 'opponent_name', 'asc');
            break;
        default:
            filtered = sortRecords(filtered, 'sparring_date', 'desc');
    }

    if (!filtered.length) {
        container.innerHTML = '<p class="empty-message">Спарринги не найдены.</p>';
        return;
    }

    container.innerHTML = `
        <p>Найдено спаррингов: ${filtered.length}</p>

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
                ${filtered.map(sparring => `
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

    const sports = [...new Set(
        fightersData.map(item => item.sport).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, 'ru'));

    container.innerHTML = `
        <div class="search-panel">
            <h3>Поиск и фильтры бойцов</h3>

            <input
                type="text"
                id="fighterSearch"
                placeholder="Поиск по ФИО или логину"
                value="${escapeHTML(fighterFilters.q)}"
            >

            <select id="fighterSportFilter">
                <option value="">Все виды спорта</option>
                ${sports.map(sport => `
                    <option value="${escapeHTML(sport)}"
                        ${fighterFilters.sport === sport ? 'selected' : ''}>
                        ${escapeHTML(sport)}
                    </option>
                `).join('')}
            </select>

            <select id="fighterSort">
                <option value="name_asc">По ФИО</option>
                <option value="name_desc">По ФИО (обратно)</option>
                <option value="sport_asc">По виду спорта</option>
                <option value="weight_desc">По весу (убыв.)</option>
                <option value="height_desc">По росту (убыв.)</option>
            </select>

            <button type="button" class="action-button"
                id="resetFighterFilters">
                Сбросить фильтры
            </button>
        </div>

        <div id="fightersTable"></div>
    `;

    const update = () => {
        fighterFilters.q =
            document.getElementById('fighterSearch').value.trim();

        fighterFilters.sport =
            document.getElementById('fighterSportFilter').value;

        fighterFilters.sort =
            document.getElementById('fighterSort').value;

        renderFightersTable();
    };

    ['fighterSearch', 'fighterSportFilter', 'fighterSort'].forEach(id => {
        document.getElementById(id).addEventListener(
            id === 'fighterSearch' ? 'input' : 'change',
            update
        );
    });

    document.getElementById('resetFighterFilters').addEventListener('click', () => {
        fighterFilters = {
            q: '',
            sport: '',
            sort: 'name_asc'
        };

        renderFighters();
    });

    renderFightersTable();
}

function renderFightersTable() {
    const container = document.getElementById('fightersTable');

    const q = fighterFilters.q.toLowerCase();

    let filtered = fightersData.filter(fighter => {
        const searchText = [
            fighter.full_name,
            fighter.login
        ].join(' ').toLowerCase();

        return (
            (!q || searchText.includes(q)) &&
            (!fighterFilters.sport ||
                fighter.sport === fighterFilters.sport)
        );
    });

    switch (fighterFilters.sort) {
        case 'name_desc':
            filtered = sortRecords(filtered, 'full_name', 'desc');
            break;
        case 'sport_asc':
            filtered = sortRecords(filtered, 'sport', 'asc');
            break;
        case 'weight_desc':
            filtered = sortRecords(filtered, 'weight', 'desc');
            break;
        case 'height_desc':
            filtered = sortRecords(filtered, 'height', 'desc');
            break;
        default:
            filtered = sortRecords(filtered, 'full_name', 'asc');
    }

    if (!filtered.length) {
        container.innerHTML = '<p class="empty-message">Бойцы не найдены.</p>';
        return;
    }

    container.innerHTML = `
        <p>Найдено бойцов: ${filtered.length}</p>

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
                    <th>Действия</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(fighter => `
                    <tr>
                        <td>${escapeHTML(fighter.id)}</td>
                        <td>${escapeHTML(fighter.full_name)}</td>
                        <td>${escapeHTML(fighter.login)}</td>
                        <td>${escapeHTML(fighter.sport || '—')}</td>
                        <td>${escapeHTML(fighter.height ?? '—')} см</td>
                        <td>${escapeHTML(fighter.weight ?? '—')} кг</td>
                        <td>${escapeHTML(formatDate(fighter.birth_date))}</td>
                        <td>
                            <button class="action-button"
                                data-action="view-fighter"
                                data-id="${escapeHTML(fighter.id)}">
                                Открыть профиль
                            </button>
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}


// --------------------------------------------------
// ПРОСМОТР ПРОФИЛЯ БОЙЦА МЕНЕДЖЕРОМ
// --------------------------------------------------

async function viewFighter(id) {
    try {
        const data = await apiRequest(`/fighters/${id}`);

        const fighter = data.fighter;
        const workouts = data.workouts || [];
        const sparrings = data.sparrings || [];

        // Удаляем предыдущее окно, если оно есть
        document.getElementById('fighterModal')?.remove();

        const modal = document.createElement('div');
        modal.id = 'fighterModal';

        modal.style.cssText = `
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.85);
            z-index: 9999;
            overflow-y: auto;
            padding: 30px 15px;
        `;

        modal.innerHTML = `
            <div style="
                max-width: 1000px;
                margin: 20px auto;
                padding: 30px;
                background: #1b1d20;
                color: white;
                border-radius: 12px;
            ">

                <div style="
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 15px;
                    margin-bottom: 25px;
                ">
                    <h2>Профиль бойца</h2>

                    <button class="action-button"
                        data-action="close-fighter-modal">
                        Закрыть
                    </button>
                </div>

                <h3 style="margin-bottom: 15px;">
                    ${escapeHTML(fighter.full_name || 'Не указано')}
                </h3>

                <div style="
                    display: grid;
                    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
                    gap: 15px;
                    margin-bottom: 30px;
                ">
                    <div>
                        <strong>Логин:</strong><br>
                        ${escapeHTML(fighter.login || '—')}
                    </div>

                    <div>
                        <strong>Вид спорта:</strong><br>
                        ${escapeHTML(fighter.sport || '—')}
                    </div>

                    <div>
                        <strong>Рост:</strong><br>
                        ${escapeHTML(fighter.height ?? '—')} см
                    </div>

                    <div>
                        <strong>Вес:</strong><br>
                        ${escapeHTML(fighter.weight ?? '—')} кг
                    </div>

                    <div>
                        <strong>Дата рождения:</strong><br>
                        ${escapeHTML(formatDate(fighter.birth_date))}
                    </div>
                </div>

                <h3 style="margin-bottom: 15px;">Тренировки</h3>

                ${workouts.length ? `
                    <div style="overflow-x: auto; margin-bottom: 30px;">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Тип</th>
                                    <th>Дата</th>
                                    <th>Длительность</th>
                                    <th>Описание</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${workouts.map(item => `
                                    <tr>
                                        <td>${escapeHTML(item.id)}</td>
                                        <td>${escapeHTML(item.workout_type || '—')}</td>
                                        <td>${escapeHTML(formatDate(item.workout_date))}</td>
                                        <td>${escapeHTML(item.duration ?? '—')} мин.</td>
                                        <td>${escapeHTML(item.description || '—')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                ` : '<p>Тренировок пока нет.</p>'}

                <h3 style="margin-bottom: 15px;">Спарринги</h3>

                ${sparrings.length ? `
                    <div style="overflow-x: auto;">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Соперник</th>
                                    <th>Дата</th>
                                    <th>Результат</th>
                                    <th>Примечания</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${sparrings.map(item => `
                                    <tr>
                                        <td>${escapeHTML(item.id)}</td>
                                        <td>${escapeHTML(item.opponent_name || '—')}</td>
                                        <td>${escapeHTML(formatDate(item.sparring_date))}</td>
                                        <td>${escapeHTML(item.result || '—')}</td>
                                        <td>${escapeHTML(item.notes || '—')}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                ` : '<p>Спаррингов пока нет.</p>'}

            </div>
        `;

        document.body.appendChild(modal);

    } catch (error) {
        console.error('Ошибка открытия профиля бойца:', error);
        alert(error.message || 'Не удалось открыть профиль бойца');
    }
}


// --------------------------------------------------
// КНОПКИ ТАБЛИЦ
// --------------------------------------------------

document.addEventListener('click', function(event) {
    const button = event.target.closest('[data-action]');

    if (!button) return;

    const id = button.dataset.id;

    switch (button.dataset.action) {

        case 'manager-accept':
    managerRequestAction(id, 'accept');
    break;

case 'manager-reject':
    managerRequestAction(id, 'reject');
    break;

case 'manager-forward':
    managerRequestAction(id, 'forward');
    break;

case 'admin-finish':
    adminFinishRequest(id);
    break;

        case 'save-user-role':
    changeUserRole(id);
    break;

case 'reset-admin-filters':
    resetAdminFilters();
    break;

case 'reload-admin':
    loadAdminUsers();
    break;

        case 'view-fighter':
        viewFighter(id);
        break;

        case 'close-fighter-modal':
        document.getElementById('fighterModal')?.remove();
        break;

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
 // ЗАПРОСЫ БОЙЦОВ
 // --------------------------------------------------

let requestsData = [];
let requestSuccessMessage = '';


// Загрузка запросов в зависимости от роли
async function loadRequests() {
    const container = document.getElementById('requestsContent');

    if (!container) {
        console.error('Не найден элемент requestsContent в profile.html');
        return;
    }

    try {
        const isManager = currentUser?.role_name === 'Менеджер';
        const isAdmin = currentUser?.role_name === 'Администратор';

        let data;

        if (isManager) {
            data = await apiRequest('/manager/requests');
        } else if (isAdmin) {
            data = await apiRequest('/admin/requests');
        } else {
            data = await apiRequest('/requests/my');
        }

        requestsData = data.requests || [];

        renderRequests();

    } catch (error) {
        console.error('Ошибка загрузки запросов:', error);

        container.innerHTML = `
            <p class="error-message">
                ${escapeHTML(error.message)}
            </p>

            <button class="action-button"
                onclick="loadRequests()">
                Повторить загрузку
            </button>
        `;
    }
}


// Отображение запросов
function renderRequests() {
    const container = document.getElementById('requestsContent');

    if (!container) return;

    const isManager = currentUser?.role_name === 'Менеджер';
    const isAdmin = currentUser?.role_name === 'Администратор';
    const isFighter = !isManager && !isAdmin;

    let fighterForm = '';

    // Форма отправки запроса для бойца
    if (isFighter) {
        fighterForm = `
            <div class="info-block" style="margin-bottom:25px;">
                <h3>Отправить новый запрос</h3>

                <form id="newRequestForm">

                    <label for="newRequestType">
                        Тип запроса
                    </label>

                    <select id="newRequestType" required>
                        <option value="">Выберите тип</option>
                        <option value="Изменение данных">
                            Изменение данных
                        </option>
                        <option value="Вопрос менеджеру">
                            Вопрос менеджеру
                        </option>
                        <option value="Проблема с профилем">
                            Проблема с профилем
                        </option>
                        <option value="Другое">
                            Другое
                        </option>
                    </select>

                    <label for="newRequestDescription">
                        Описание
                    </label>

                    <textarea
                        id="newRequestDescription"
                        placeholder="Опишите ваш запрос..."
                        required
                        maxlength="2000"
                        rows="5"
                    ></textarea>

                    <button
                        type="submit"
                        class="action-button"
                        id="sendRequestButton">
                        Отправить запрос
                    </button>

                    <p id="newRequestMessage"></p>
                </form>
            </div>
        `;
    }

    // Формирование таблицы
    const requestsTable = requestsData.length ? `
        <p>Всего запросов: ${requestsData.length}</p>

        <div style="overflow-x:auto; margin-top:20px;">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>ID</th>
                        ${!isFighter ? '<th>Боец</th>' : ''}
                        <th>Тип запроса</th>
                        <th>Описание</th>
                        <th>Дата</th>
                        <th>Статус</th>
                        <th>Комментарий менеджера</th>
                        <th>Ответ администратора</th>
                        ${!isFighter ? '<th>Действия</th>' : ''}
                    </tr>
                </thead>

                <tbody>
                    ${requestsData.map(request => {
                        const fighterName =
                            request.fighter_name ||
                            request.full_name ||
                            request.login ||
                            'Боец';

                        let actions = '';

                        // Действия менеджера
                        if (
                            isManager &&
                            request.status === 'Новый'
                        ) {
                            actions = `
                                <button
                                    class="action-button"
                                    data-action="manager-accept"
                                    data-id="${escapeHTML(request.id)}">
                                    Принять
                                </button>

                                <button
                                    class="action-button delete"
                                    data-action="manager-reject"
                                    data-id="${escapeHTML(request.id)}">
                                    Отклонить
                                </button>
                            `;
                        }

                        if (
                            isManager &&
                            request.status === 'Принят менеджером'
                        ) {
                            actions = `
                                <button
                                    class="action-button"
                                    data-action="manager-forward"
                                    data-id="${escapeHTML(request.id)}">
                                    Передать администратору
                                </button>
                            `;
                        }

                        // Действия администратора
                        if (
                            isAdmin &&
                            request.status === 'Передан администратору'
                        ) {
                            actions = `
                                <button
                                    class="action-button"
                                    data-action="admin-finish"
                                    data-id="${escapeHTML(request.id)}">
                                    Завершить запрос
                                </button>
                            `;
                        }

                        return `
                            <tr>
                                <td>${escapeHTML(request.id)}</td>

                                ${!isFighter ? `
                                    <td>${escapeHTML(fighterName)}</td>
                                ` : ''}

                                <td>
                                    ${escapeHTML(request.request_type)}
                                </td>

                                <td>
                                    ${escapeHTML(request.description)}
                                </td>

                                <td>
                                    ${escapeHTML(formatDate(request.created_at))}
                                </td>

                                <td>
                                    ${escapeHTML(request.status)}
                                </td>

                                <td>
                                    ${escapeHTML(request.manager_comment || '—')}
                                </td>

                                <td>
                                    ${escapeHTML(request.admin_comment || '—')}
                                </td>

                                ${!isFighter ? `
                                    <td>${actions || '—'}</td>
                                ` : ''}
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    ` : `
        <p class="empty-message">
            ${isFighter
                ? 'Вы пока не отправляли запросов.'
                : 'Новых запросов пока нет.'}
        </p>
    `;

    container.innerHTML = `
        ${fighterForm}

        ${requestSuccessMessage ? `
            <p style="color:#54d68a; margin-bottom:15px;">
                ${escapeHTML(requestSuccessMessage)}
            </p>
        ` : ''}

        <h3>История запросов</h3>

        <button
            class="action-button"
            onclick="loadRequests()">
            Обновить список
        </button>

        ${requestsTable}
    `;

    requestSuccessMessage = '';

    // Обработка отправки нового запроса
    const form = document.getElementById('newRequestForm');

    if (form) {
        form.addEventListener('submit', async function(event) {
            event.preventDefault();

            const typeInput =
                document.getElementById('newRequestType');

            const descriptionInput =
                document.getElementById('newRequestDescription');

            const button =
                document.getElementById('sendRequestButton');

            const request_type = typeInput.value;

            const description = descriptionInput.value.trim();

            if (!request_type || !description) {
                showMessage(
                    'newRequestMessage',
                    'Заполните все поля.'
                );
                return;
            }

            button.disabled = true;

            try {
                await apiRequest('/requests', {
                    method: 'POST',
                    body: JSON.stringify({
                        request_type,
                        description
                    })
                });

                requestSuccessMessage =
                    'Запрос успешно отправлен менеджеру!';

                await loadRequests();

            } catch (error) {
                showMessage(
                    'newRequestMessage',
                    error.message
                );
            } finally {
                const currentButton =
                    document.getElementById('sendRequestButton');

                if (currentButton) {
                    currentButton.disabled = false;
                }
            }
        });
    }
}


// Выполнение действий менеджера
async function managerRequestAction(id, action) {
    let comment = '';

    if (action === 'reject') {
        comment = prompt(
            'Укажите причину отклонения запроса:'
        );

        if (comment === null) return;

        if (!comment.trim()) {
            alert('Укажите причину отклонения.');
            return;
        }
    }

    if (action === 'accept') {
        comment = prompt(
            'Комментарий менеджера (необязательно):'
        );

        if (comment === null) return;
    }

    if (action === 'forward') {
        comment = prompt(
            'Комментарий для администратора (необязательно):'
        );

        if (comment === null) return;
    }

    try {
        await apiRequest(`/manager/requests/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({
                action,
                comment: comment.trim()
            })
        });

        alert('Действие успешно выполнено.');

        await loadRequests();

    } catch (error) {
        alert(error.message);
    }
}


// Завершение запроса администратором
async function adminFinishRequest(id) {
    const adminComment = prompt(
        'Введите итоговый ответ для бойца:'
    );

    if (adminComment === null) return;

    if (!adminComment.trim()) {
        alert('Необходимо указать итоговый ответ.');
        return;
    }

    try {
        await apiRequest(`/admin/requests/${id}`, {
            method: 'PATCH',
            body: JSON.stringify({
                admin_comment: adminComment.trim()
            })
        });

        alert('Запрос завершён.');

        await loadRequests();

    } catch (error) {
        alert(error.message);
    }
}





// --------------------------------------------------
// ПАНЕЛЬ АДМИНИСТРАТОРА
// --------------------------------------------------

async function loadAdminUsers() {
    const container = document.getElementById('adminContent');

    container.innerHTML = '<p>Загрузка пользователей...</p>';

    try {
        const params = new URLSearchParams();

        if (adminFilters.q) {
            params.set('q', adminFilters.q);
        }

        if (adminFilters.role_id) {
            params.set('role_id', adminFilters.role_id);
        }

        params.set('sort', adminFilters.sort);
        params.set('order', adminFilters.order);

        const data = await apiRequest(
            `/admin/users?${params.toString()}`
        );

        adminUsersData = data.users || [];
        adminRolesData = data.roles || [];

        renderAdminPanel(data.stats || {});

    } catch (error) {
        console.error('Ошибка панели администратора:', error);

        container.innerHTML = `
            <p class="error-message">
                ${escapeHTML(error.message)}
            </p>
            <button class="action-button"
                data-action="reload-admin">
                Повторить загрузку
            </button>
        `;
    }
}


// Отображение панели
function renderAdminPanel(stats) {
    const container = document.getElementById('adminContent');

    container.innerHTML = `
        <div class="cards">
            <div class="card">
                <p>ВСЕГО ПОЛЬЗОВАТЕЛЕЙ</p>
                <h2>${escapeHTML(stats.total ?? 0)}</h2>
            </div>

            <div class="card">
                <p>БОЙЦЫ</p>
                <h2>${escapeHTML(stats.fighters ?? 0)}</h2>
            </div>

            <div class="card">
                <p>МЕНЕДЖЕРЫ</p>
                <h2>${escapeHTML(stats.managers ?? 0)}</h2>
            </div>

            <div class="card">
                <p>АДМИНИСТРАТОРЫ</p>
                <h2>${escapeHTML(stats.administrators ?? 0)}</h2>
            </div>
        </div>

        <h3 style="margin: 25px 0 15px;">
            Управление пользователями
        </h3>

        <form id="adminSearchForm"
            style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:20px;">

            <input
                type="text"
                id="adminSearch"
                placeholder="Поиск по логину или ФИО"
                value="${escapeHTML(adminFilters.q)}"
            >

            <select id="adminRoleFilter">
                <option value="">Все роли</option>

                ${adminRolesData.map(role => `
                    <option
                        value="${escapeHTML(role.id)}"
                        ${String(adminFilters.role_id) === String(role.id) ? 'selected' : ''}>
                        ${escapeHTML(role.name)}
                    </option>
                `).join('')}
            </select>

            <select id="adminSort">
                <option value="id" ${adminFilters.sort === 'id' ? 'selected' : ''}>Сортировка: ID</option>
                <option value="login" ${adminFilters.sort === 'login' ? 'selected' : ''}>Сортировка: логин</option>
                <option value="full_name" ${adminFilters.sort === 'full_name' ? 'selected' : ''}>Сортировка: ФИО</option>
                <option value="role" ${adminFilters.sort === 'role' ? 'selected' : ''}>Сортировка: роль</option>
                <option value="sport" ${adminFilters.sort === 'sport' ? 'selected' : ''}>Сортировка: спорт</option>
            </select>

            <select id="adminOrder">
                <option value="asc" ${adminFilters.order === 'asc' ? 'selected' : ''}>По возрастанию</option>
                <option value="desc" ${adminFilters.order === 'desc' ? 'selected' : ''}>По убыванию</option>
            </select>

            <button type="submit" class="action-button">
                Применить
            </button>

            <button type="button"
                class="action-button"
                data-action="reset-admin-filters">
                Сбросить
            </button>
        </form>

        <p id="adminMessage"></p>

        <div style="overflow-x:auto;">
            <table class="data-table">
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>Логин</th>
                        <th>ФИО</th>
                        <th>Вид спорта</th>
                        <th>Роль</th>
                        <th>Изменить роль</th>
                    </tr>
                </thead>

                <tbody>
                    ${adminUsersData.length ? adminUsersData.map(user => `
                        <tr>
                            <td>${escapeHTML(user.id)}</td>
                            <td>${escapeHTML(user.login)}</td>
                            <td>${escapeHTML(user.full_name || '—')}</td>
                            <td>${escapeHTML(user.sport || '—')}</td>
                            <td>${escapeHTML(user.role_name)}</td>

                            <td>
                                <select
                                    id="adminRole-${escapeHTML(user.id)}"
                                    ${Number(user.id) === Number(currentUser?.id) ? 'disabled' : ''}>
                                    ${adminRolesData.map(role => `
                                        <option
                                            value="${escapeHTML(role.id)}"
                                            ${Number(user.role_id) === Number(role.id) ? 'selected' : ''}>
                                            ${escapeHTML(role.name)}
                                        </option>
                                    `).join('')}
                                </select>

                                <button
                                    class="action-button"
                                    data-action="save-user-role"
                                    data-id="${escapeHTML(user.id)}"
                                    ${Number(user.id) === Number(currentUser?.id) ? 'disabled' : ''}>
                                    Сохранить
                                </button>
                            </td>
                        </tr>
                    `).join('') : `
                        <tr>
                            <td colspan="6">Пользователи не найдены</td>
                        </tr>
                    `}
                </tbody>
            </table>
        </div>
    `;

    // Обработка поиска, фильтрации и сортировки
    document.getElementById('adminSearchForm')
        .addEventListener('submit', async function(event) {
            event.preventDefault();

            adminFilters.q =
                document.getElementById('adminSearch').value.trim();

            adminFilters.role_id =
                document.getElementById('adminRoleFilter').value;

            adminFilters.sort =
                document.getElementById('adminSort').value;

            adminFilters.order =
                document.getElementById('adminOrder').value;

            await loadAdminUsers();
        });
}


// Изменение роли пользователя
async function changeUserRole(id) {
    const select = document.getElementById(`adminRole-${id}`);

    if (!select) return;

    const role_id = Number(select.value);

    if (!Number.isInteger(role_id) || role_id <= 0) {
        showMessage('adminMessage', 'Выберите корректную роль');
        return;
    }

    if (!confirm('Вы действительно хотите изменить роль пользователя?')) {
        return;
    }

    try {
        await apiRequest(`/admin/users/${id}/role`, {
            method: 'PUT',
            body: JSON.stringify({ role_id })
        });

        await loadAdminUsers();

        showMessage('adminMessage', 'Роль пользователя успешно изменена!', true);

    } catch (error) {
        showMessage('adminMessage', error.message);
    }
}


// Сброс поиска и фильтров
function resetAdminFilters() {
    adminFilters = {
        q: '',
        role_id: '',
        sort: 'id',
        order: 'asc'
    };

    loadAdminUsers();
}




// --------------------------------------------------
// ОТЧЁТЫ И ЭКСПОРТ
// --------------------------------------------------

function renderReports() {
    const container = document.getElementById('reportsContent');

    const isManager = currentUser?.role_name === 'Менеджер';
    const isAdmin = currentUser?.role_name === 'Администратор';

    if (isManager || isAdmin) {
        container.innerHTML = `
            <div class="report-card">
                <h3>Отчёт по бойцам</h3>
                <p>Список спортсменов, их виды спорта, рост и вес.</p>

                <div class="report-actions">
                    <button class="action-button"
                        onclick="exportExcel()">
                        Скачать Excel
                    </button>

                    <button class="action-button"
                        onclick="exportPDF()">
                        Сохранить PDF
                    </button>
                </div>

                <p class="report-count">
                    Бойцов в базе: ${fightersData.length}
                </p>
            </div>
        `;

    } else {
        container.innerHTML = `
            <div class="report-card">
                <h3>Мой спортивный отчёт</h3>
                <p>Личные данные, тренировки и результаты спаррингов.</p>

                <div class="report-actions">
                    <button class="action-button"
                        onclick="exportExcel()">
                        Скачать Excel
                    </button>

                    <button class="action-button"
                        onclick="exportPDF()">
                        Сохранить PDF
                    </button>
                </div>

                <div class="report-stats">
                    <div class="card">
                        <p>ТРЕНИРОВКИ</p>
                        <h2>${workoutsData.length}</h2>
                    </div>

                    <div class="card">
                        <p>СПАРРИНГИ</p>
                        <h2>${sparringsData.length}</h2>
                    </div>
                </div>
            </div>
        `;
    }
}


// Экспорт Excel
function exportExcel() {
    if (typeof XLSX === 'undefined') {
        alert('Не удалось загрузить библиотеку Excel. Проверьте подключение к интернету.');
        return;
    }

    const workbook = XLSX.utils.book_new();

    const isManager = currentUser?.role_name === 'Менеджер';
    const isAdmin = currentUser?.role_name === 'Администратор';

    if (isManager || isAdmin) {

        const rows = fightersData.map(fighter => ({
            'ID': fighter.id,
            'ФИО': fighter.full_name,
            'Логин': fighter.login,
            'Вид спорта': fighter.sport,
            'Рост (см)': fighter.height,
            'Вес (кг)': fighter.weight,
            'Дата рождения': getDateOnly(fighter.birth_date)
        }));

        const sheet = XLSX.utils.json_to_sheet(rows);

        XLSX.utils.book_append_sheet(
            workbook,
            sheet,
            'Бойцы'
        );

    } else {

        const profileRows = [{
            'Логин': currentUser.login,
            'ФИО': fighterData?.full_name,
            'Вид спорта': fighterData?.sport,
            'Рост (см)': fighterData?.height,
            'Вес (кг)': fighterData?.weight,
            'Дата рождения': getDateOnly(fighterData?.birth_date)
        }];

        const profileSheet =
            XLSX.utils.json_to_sheet(profileRows);

        XLSX.utils.book_append_sheet(
            workbook,
            profileSheet,
            'Профиль'
        );

        const workoutRows = workoutsData.map(item => ({
            'ID': item.id,
            'Тип тренировки': item.workout_type,
            'Дата': getDateOnly(item.workout_date),
            'Продолжительность (мин)': item.duration,
            'Описание': item.description
        }));

        const workoutSheet =
            XLSX.utils.json_to_sheet(workoutRows);

        XLSX.utils.book_append_sheet(
            workbook,
            workoutSheet,
            'Тренировки'
        );

        const sparringRows = sparringsData.map(item => ({
            'ID': item.id,
            'Соперник': item.opponent_name,
            'Дата': getDateOnly(item.sparring_date),
            'Результат': item.result,
            'Примечания': item.notes
        }));

        const sparringSheet =
            XLSX.utils.json_to_sheet(sparringRows);

        XLSX.utils.book_append_sheet(
            workbook,
            sparringSheet,
            'Спарринги'
        );
    }

    XLSX.writeFile(
        workbook,
        'FighterHub_Отчёт.xlsx'
    );
}


// Создание таблицы для PDF
function createPDFTable(headers, rows) {
    return `
        <table>
            <thead>
                <tr>
                    ${headers.map(header =>
                        `<th>${escapeHTML(header)}</th>`
                    ).join('')}
                </tr>
            </thead>
            <tbody>
                ${rows.length ? rows.map(row => `
                    <tr>
                        ${row.map(value =>
                            `<td>${escapeHTML(value ?? '—')}</td>`
                        ).join('')}
                    </tr>
                `).join('') : `
                    <tr>
                        <td colspan="${headers.length}">
                            Нет данных
                        </td>
                    </tr>
                `}
            </tbody>
        </table>
    `;
}


// Экспорт PDF через печать браузера
function exportPDF() {
    const isManager = currentUser?.role_name === 'Менеджер';
    const isAdmin = currentUser?.role_name === 'Администратор';

    let reportContent = '';

    if (isManager || isAdmin) {

        const rows = fightersData.map(fighter => [
            fighter.id,
            fighter.full_name,
            fighter.login,
            fighter.sport,
            fighter.height ? fighter.height + ' см' : '—',
            fighter.weight ? fighter.weight + ' кг' : '—'
        ]);

        reportContent = `
            <h2>Список бойцов FighterHub</h2>

            <p>Всего бойцов: ${fightersData.length}</p>

            ${createPDFTable(
                ['ID', 'ФИО', 'Логин', 'Спорт', 'Рост', 'Вес'],
                rows
            )}
        `;

    } else {

        const profileRows = [
            ['Логин', currentUser.login],
            ['ФИО', fighterData?.full_name],
            ['Вид спорта', fighterData?.sport],
            ['Рост', fighterData?.height ? fighterData.height + ' см' : '—'],
            ['Вес', fighterData?.weight ? fighterData.weight + ' кг' : '—'],
            ['Дата рождения', formatDate(fighterData?.birth_date)]
        ];

        const workoutRows = workoutsData.map(item => [
            item.id,
            item.workout_type,
            formatDate(item.workout_date),
            item.duration + ' мин.',
            item.description
        ]);

        const sparringRows = sparringsData.map(item => [
            item.id,
            item.opponent_name,
            formatDate(item.sparring_date),
            item.result,
            item.notes
        ]);

        reportContent = `
            <h2>Личный отчёт бойца</h2>

            <h3>Личная информация</h3>

            ${createPDFTable(
                ['Показатель', 'Значение'],
                profileRows
            )}

            <h3>Тренировки</h3>

            ${createPDFTable(
                ['ID', 'Тип', 'Дата', 'Длительность', 'Описание'],
                workoutRows
            )}

            <h3>Спарринги</h3>

            ${createPDFTable(
                ['ID', 'Соперник', 'Дата', 'Результат', 'Примечания'],
                sparringRows
            )}
        `;
    }

    const printWindow = window.open('', '_blank');

    if (!printWindow) {
        alert('Разрешите всплывающие окна для этого сайта.');
        return;
    }

    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="ru">
        <head>
            <meta charset="UTF-8">
            <title>Отчёт FighterHub</title>

            <style>
                body {
                    font-family: Arial, sans-serif;
                    padding: 25px;
                    color: #222;
                }

                h1 {
                    color: #e9431b;
                    margin-bottom: 5px;
                }

                h2 {
                    margin-top: 30px;
                }

                h3 {
                    margin-top: 25px;
                }

                table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 15px 0 25px;
                }

                th, td {
                    border: 1px solid #bbb;
                    padding: 8px;
                    text-align: left;
                    font-size: 11px;
                    overflow-wrap: anywhere;
                }

                th {
                    background: #eee;
                }

                @media print {
                    body {
                        padding: 0;
                    }

                    tr {
                        page-break-inside: avoid;
                    }
                }
            </style>
        </head>

        <body>
            <h1>FIGHTERHUB</h1>
            <p>Спортивная информационная система</p>

            ${reportContent}

            <p>Дата формирования: ${new Date().toLocaleDateString('ru-RU')}</p>
        </body>
        </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
}

// --------------------------------------------------
// ВЫХОД
// --------------------------------------------------

function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    window.location.href = 'index.html';
}



// --------------------------------------------------
// БЫСТРОЕ РЕДАКТИРОВАНИЕ ПРОФИЛЯ
// --------------------------------------------------

// Загрузка видов спорта
async function loadProfileSports() {
    const select = document.getElementById('editSport');

    try {
        const data = await apiRequest('/sports');

        const sports = data.sports || [];

        select.innerHTML = '<option value="">Выберите вид спорта</option>';

        sports.forEach(sport => {
            const option = document.createElement('option');
            option.value = sport.id;
            option.textContent = sport.name;
            select.appendChild(option);
        });

        if (fighterData?.sports_id) {
            select.value = String(fighterData.sports_id);
        }

    } catch (error) {
        console.error('Ошибка загрузки видов спорта:', error);
        showMessage('profileEditMessage', error.message);
    }
}


// Открытие формы редактирования
document.getElementById('editProfileBtn').addEventListener('click', async () => {
    if (!fighterData) return;

    document.getElementById('editFullName').value =
        fighterData.full_name || '';

    document.getElementById('editHeight').value =
        fighterData.height ?? '';

    document.getElementById('editWeight').value =
        fighterData.weight ?? '';

    document.getElementById('editBirthDate').value =
        fighterData.birth_date
            ? String(fighterData.birth_date).slice(0, 10)
            : '';

    document.getElementById('editProfileForm').hidden = false;
    document.getElementById('editProfileBtn').hidden = true;

    document.getElementById('profileEditMessage').textContent = '';

    await loadProfileSports();
});


// Отмена редактирования
document.getElementById('cancelProfileEdit').addEventListener('click', () => {
    document.getElementById('editProfileForm').hidden = true;
    document.getElementById('editProfileBtn').hidden = false;

    document.getElementById('profileEditMessage').textContent = '';
});


// Сохранение изменений
document.getElementById('editProfileForm').addEventListener('submit', async function(event) {
    event.preventDefault();

    const button = this.querySelector('button[type="submit"]');
    button.disabled = true;

    const profile = {
        full_name: document.getElementById('editFullName').value.trim(),
        birth_date: document.getElementById('editBirthDate').value,
        height: Number(document.getElementById('editHeight').value),
        weight: Number(document.getElementById('editWeight').value),
        sports_id: Number(document.getElementById('editSport').value)
    };

    try {
        await apiRequest('/fighter/profile', {
            method: 'PUT',
            body: JSON.stringify(profile)
        });

        showMessage(
            'profileEditMessage',
            'Данные успешно сохранены!',
            true
        );

        await loadFighterProfile();

        document.getElementById('editProfileForm').hidden = true;
        document.getElementById('editProfileBtn').hidden = false;

    } catch (error) {
        showMessage('profileEditMessage', error.message);
    } finally {
        button.disabled = false;
    }
});


// --------------------------------------------------
// ЗАПУСК
// --------------------------------------------------

loadProfile();
