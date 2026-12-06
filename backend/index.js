
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
const PORT = process.env.PORT || 3000;

// Подключение к PostgreSQL
const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: Number(process.env.DB_PORT) || 5432
});

// Основные настройки
app.use(cors());
app.use(express.json());

// Проверка обязательных настроек
if (!process.env.JWT_SECRET) {
    throw new Error('В файле .env не указан JWT_SECRET');
}

// Вспомогательные функции
function isValidNumber(value, min, max) {
    const number = Number(value);
    return Number.isFinite(number) && number >= min && number <= max;
}

function isValidDate(value) {
    if (typeof value !== 'string') {
        return false;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split('-').map(Number);

    const date = new Date(Date.UTC(year, month - 1, day));

    const correctDate =
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day;

    const today = new Date();
    today.setHours(23, 59, 59, 999);

    return correctDate && date <= today;
}

// Проверка токена пользователя
async function auth(req, res, next) {
    try {
        const header = req.headers.authorization;

        if (!header || !header.startsWith('Bearer ')) {
            return res.status(401).json({
                message: 'Необходимо войти в аккаунт'
            });
        }

        const token = header.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const result = await pool.query(
            `SELECT u.id, u.login, u.role_id, r.name AS role_name
             FROM users u
             JOIN roles r ON r.id = u.role_id
             WHERE u.id = $1`,
            [decoded.id]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: 'Пользователь не найден'
            });
        }

        req.user = result.rows[0];
        next();

    } catch (error) {
        return res.status(401).json({
            message: 'Недействительный или просроченный токен'
        });
    }
}

// Проверка роли
function allowRoles(...roles) {
    return (req, res, next) => {
        if (!roles.includes(req.user.role_name)) {
            return res.status(403).json({
                message: 'Недостаточно прав для выполнения действия'
            });
        }

        next();
    };
}

// Получение ID бойца по ID пользователя
async function getFighterId(userId) {
    const result = await pool.query(
        'SELECT id FROM fighters WHERE user_id = $1',
        [userId]
    );

    return result.rows[0]?.id || null;
}

// --------------------------------------------------
// ГЛАВНАЯ СТРАНИЦА
// --------------------------------------------------

app.get('/', (req, res) => {
    res.json({
        message: 'FighterHub API работает'
    });
});

// --------------------------------------------------
// РЕГИСТРАЦИЯ
// --------------------------------------------------

app.post('/api/register', async (req, res) => {
    const {
        login,
        password,
        full_name,
        sports_id,
        height,
        birth_date,
        weight
    } = req.body;

    if (
        !login || !password || !full_name ||
        !sports_id || !height || !birth_date || !weight
    ) {
        return res.status(400).json({
            message: 'Заполните все поля'
        });
    }

    if (String(login).trim().length < 3) {
        return res.status(400).json({
            message: 'Логин должен содержать минимум 3 символа'
        });
    }

    if (String(password).length < 8) {
        return res.status(400).json({
            message: 'Пароль должен содержать минимум 8 символов'
        });
    }

    if (String(full_name).trim().length < 2) {
        return res.status(400).json({
            message: 'Введите корректное ФИО'
        });
    }

    if (!isValidNumber(height, 100, 250)) {
        return res.status(400).json({
            message: 'Рост должен быть от 100 до 250 см'
        });
    }

    if (!isValidNumber(weight, 20, 300)) {
        return res.status(400).json({
            message: 'Вес должен быть от 20 до 300 кг'
        });
    }

    if (!isValidNumber(sports_id, 1, 100000)) {
        return res.status(400).json({
            message: 'Выберите вид спорта'
        });
    }

    if (!isValidDate(birth_date)) {
        return res.status(400).json({
            message: 'Укажите корректную дату рождения'
        });
    }

    let client;

    try {
        client = await pool.connect();
        await client.query('BEGIN');

        // Проверяем логин
        const existingUser = await client.query(
            'SELECT id FROM users WHERE login = $1',
            [String(login).trim()]
        );

        if (existingUser.rows.length > 0) {
            await client.query('ROLLBACK');

            return res.status(409).json({
                message: 'Такой логин уже существует'
            });
        }

        // Проверяем вид спорта
        const sport = await client.query(
            'SELECT id FROM sports WHERE id = $1',
            [Number(sports_id)]
        );

        if (sport.rows.length === 0) {
            await client.query('ROLLBACK');

            return res.status(400).json({
                message: 'Выбранный вид спорта не найден'
            });
        }

        // Хешируем пароль
        const passwordHash = await bcrypt.hash(password, 12);

        // Создаём пользователя.
        // role_id = 2 — роль пользователя/бойца в текущей схеме.
        const userResult = await client.query(
            `INSERT INTO users (login, password_hash, role_id)
             VALUES ($1, $2, 2)
             RETURNING id, login`,
            [String(login).trim(), passwordHash]
        );

        const userId = userResult.rows[0].id;

        // Создаём профиль бойца
        const fighterResult = await client.query(
            `INSERT INTO fighters
             (user_id, full_name, birth_date, height, sports_id)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id`,
            [
                userId,
                String(full_name).trim(),
                birth_date,
                Number(height),
                Number(sports_id)
            ]
        );

        const fighterId = fighterResult.rows[0].id;

        // Сохраняем первоначальные замеры
        await client.query(
            `INSERT INTO body_measurements
             (fighter_id, measurement_date, weight, height)
             VALUES ($1, CURRENT_DATE, $2, $3)`,
            [fighterId, Number(weight), Number(height)]
        );

        await client.query('COMMIT');

        res.status(201).json({
            message: 'Регистрация прошла успешно',
            user: userResult.rows[0]
        });

    } catch (error) {
        if (client) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error('Ошибка регистрации:', error);

        if (error.code === '23505') {
            return res.status(409).json({
                message: 'Такой пользователь уже существует'
            });
        }

        res.status(500).json({
            message: 'Ошибка при регистрации'
        });

    } finally {
        if (client) client.release();
    }
});

// --------------------------------------------------
// ВХОД
// --------------------------------------------------

app.post('/api/login', async (req, res) => {
    try {
        const { login, password } = req.body;

        if (!login || !password) {
            return res.status(400).json({
                message: 'Введите логин и пароль'
            });
        }

        const result = await pool.query(
            `SELECT u.id, u.login, u.password_hash, u.role_id,
                    r.name AS role
             FROM users u
             JOIN roles r ON r.id = u.role_id
             WHERE u.login = $1`,
            [String(login).trim()]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: 'Неверный логин или пароль'
            });
        }

        const user = result.rows[0];

        const passwordIsValid = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordIsValid) {
            return res.status(401).json({
                message: 'Неверный логин или пароль'
            });
        }

        const token = jwt.sign(
            { id: user.id },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.json({
            message: 'Вход выполнен успешно',
            token,
            user: {
                id: user.id,
                login: user.login,
                role_id: user.role_id,
                role: user.role
            }
        });

    } catch (error) {
        console.error('Ошибка входа:', error);

        res.status(500).json({
            message: 'Ошибка при входе'
        });
    }
});

// --------------------------------------------------
// ПРОФИЛЬ ПОЛЬЗОВАТЕЛЯ
// --------------------------------------------------

app.get('/api/profile', auth, (req, res) => {
    res.json(req.user);
});

// --------------------------------------------------
// ВИДЫ СПОРТА
// --------------------------------------------------

app.get('/api/sports', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, name, description FROM sports ORDER BY name'
        );

        res.json({
            sports: result.rows
        });

    } catch (error) {
        console.error('Ошибка загрузки видов спорта:', error);

        res.status(500).json({
            message: 'Не удалось загрузить виды спорта'
        });
    }
});
app.get('/api/test', (req, res) => {
    res.json({
        message: 'Сервер работает правильно',
        route: '/api/test'
    });
});

// --------------------------------------------------
// ПРОФИЛЬ БОЙЦА
// --------------------------------------------------

app.get('/api/fighter/profile', auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                f.id,
                f.user_id,
                f.full_name,
                f.birth_date,
                f.height,
                f.sports_id,
                s.name AS sport,
                bm.weight
             FROM fighters f
             LEFT JOIN sports s ON s.id = f.sports_id
             LEFT JOIN LATERAL (
                 SELECT weight
                 FROM body_measurements
                 WHERE fighter_id = f.id
                 ORDER BY measurement_date DESC, id DESC
                 LIMIT 1
             ) bm ON true
             WHERE f.user_id = $1`,
            [req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        res.json({
            fighter: result.rows[0]
        });

    } catch (error) {
        console.error('Ошибка загрузки профиля:', error);

        res.status(500).json({
            message: 'Не удалось загрузить профиль'
        });
    }
});

// --------------------------------------------------
// СПИСОК БОЙЦОВ ДЛЯ МЕНЕДЖЕРА И АДМИНИСТРАТОРА
// --------------------------------------------------

app.get(
    '/api/fighters',
    auth,
    allowRoles('Менеджер', 'Администратор'),
    async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT
                    f.id,
                    f.full_name,
                    f.birth_date,
                    f.height,
                    s.name AS sport,
                    u.login,
                    bm.weight
                 FROM fighters f
                 JOIN users u ON u.id = f.user_id
                 LEFT JOIN sports s ON s.id = f.sports_id
                 LEFT JOIN LATERAL (
                     SELECT weight
                     FROM body_measurements
                     WHERE fighter_id = f.id
                     ORDER BY measurement_date DESC, id DESC
                     LIMIT 1
                 ) bm ON true
                 ORDER BY f.id`
            );

            res.json({
                fighters: result.rows
            });

        } catch (error) {
            console.error('Ошибка загрузки бойцов:', error);

            res.status(500).json({
                message: 'Не удалось загрузить список бойцов'
            });
        }
    }
);

// Получение подробной информации об одном бойце
app.get(
    '/api/fighters/:id',
    auth,
    allowRoles('Менеджер', 'Администратор'),
    async (req, res) => {
        try {
            const fighterId = Number(req.params.id);

            if (!Number.isInteger(fighterId) || fighterId <= 0) {
                return res.status(400).json({
                    message: 'Некорректный ID бойца'
                });
            }

            // Основная информация о бойце
            const fighterResult = await pool.query(
                `SELECT
                    f.id,
                    f.full_name,
                    f.birth_date,
                    f.height,
                    s.name AS sport,
                    u.login,
                    bm.weight
                 FROM fighters f
                 JOIN users u ON u.id = f.user_id
                 LEFT JOIN sports s ON s.id = f.sports_id
                 LEFT JOIN LATERAL (
                     SELECT weight
                     FROM body_measurements
                     WHERE fighter_id = f.id
                     ORDER BY measurement_date DESC, id DESC
                     LIMIT 1
                 ) bm ON true
                 WHERE f.id = $1`,
                [fighterId]
            );

            if (fighterResult.rows.length === 0) {
                return res.status(404).json({
                    message: 'Боец не найден'
                });
            }

            // Тренировки бойца
            const workoutsResult = await pool.query(
                `SELECT
                    w.id,
                    w.workout_date,
                    w.duration,
                    w.description,
                    wt.name AS workout_type
                 FROM workouts w
                 LEFT JOIN workout_types wt
                    ON wt.id = w.workout_type_id
                 WHERE w.fighter_id = $1
                 ORDER BY w.workout_date DESC, w.id DESC`,
                [fighterId]
            );

            // Спарринги бойца
            const sparringsResult = await pool.query(
                `SELECT
                    id,
                    opponent_name,
                    sparring_date,
                    result,
                    notes
                 FROM sparrings
                 WHERE fighter_id = $1
                 ORDER BY sparring_date DESC, id DESC`,
                [fighterId]
            );

            res.json({
                fighter: fighterResult.rows[0],
                workouts: workoutsResult.rows,
                sparrings: sparringsResult.rows
            });

        } catch (error) {
            console.error('Ошибка получения бойца:', error);

            res.status(500).json({
                message: 'Не удалось получить информацию о бойце'
            });
        }
    }
);

// --------------------------------------------------
// ТИПЫ ТРЕНИРОВОК
// --------------------------------------------------

app.get('/api/workout-types', auth, async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT id, name, description FROM workout_types ORDER BY id'
        );

        res.json({
            workoutTypes: result.rows
        });

    } catch (error) {
        console.error('Ошибка загрузки типов тренировок:', error);

        res.status(500).json({
            message: 'Не удалось загрузить типы тренировок'
        });
    }
});

// --------------------------------------------------
// ТРЕНИРОВКИ: ПРОСМОТР
// --------------------------------------------------

app.get('/api/workouts', auth, async (req, res) => {
    try {
        const fighterId = await getFighterId(req.user.id);

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const result = await pool.query(
            `SELECT
                w.id,
                w.fighter_id,
                w.workout_type_id,
                wt.name AS workout_type,
                w.workout_date,
                w.duration,
                w.description
             FROM workouts w
             LEFT JOIN workout_types wt ON wt.id = w.workout_type_id
             WHERE w.fighter_id = $1
             ORDER BY w.workout_date DESC, w.id DESC`,
            [fighterId]
        );

        res.json({
            workouts: result.rows
        });

    } catch (error) {
        console.error('Ошибка загрузки тренировок:', error);

        res.status(500).json({
            message: 'Не удалось загрузить тренировки'
        });
    }
});

// --------------------------------------------------
// ТРЕНИРОВКИ: ДОБАВЛЕНИЕ
// --------------------------------------------------

app.post('/api/workouts', auth, async (req, res) => {
    try {
        const {
            workout_type_id,
            workout_date,
            duration,
            description
        } = req.body;

        if (!workout_type_id || !workout_date || !duration) {
            return res.status(400).json({
                message: 'Заполните обязательные поля тренировки'
            });
        }

        if (!isValidDate(workout_date)) {
            return res.status(400).json({
                message: 'Укажите корректную дату тренировки'
            });
        }

        if (!isValidNumber(duration, 1, 600)) {
            return res.status(400).json({
                message: 'Продолжительность должна быть от 1 до 600 минут'
            });
        }

        const fighterId = await getFighterId(req.user.id);

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const type = await pool.query(
            'SELECT id FROM workout_types WHERE id = $1',
            [Number(workout_type_id)]
        );

        if (type.rows.length === 0) {
            return res.status(400).json({
                message: 'Тип тренировки не найден'
            });
        }

        const result = await pool.query(
            `INSERT INTO workouts
             (fighter_id, workout_type_id, workout_date, duration, description)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                fighterId,
                Number(workout_type_id),
                workout_date,
                Number(duration),
                description || null
            ]
        );

        res.status(201).json({
            message: 'Тренировка добавлена',
            workout: result.rows[0]
        });

    } catch (error) {
        console.error('Ошибка добавления тренировки:', error);

        res.status(500).json({
            message: 'Не удалось добавить тренировку'
        });
    }
});

// --------------------------------------------------
// ТРЕНИРОВКИ: ИЗМЕНЕНИЕ
// --------------------------------------------------

app.put('/api/workouts/:id', auth, async (req, res) => {
    try {
        const workoutId = Number(req.params.id);
        const {
            workout_type_id,
            workout_date,
            duration,
            description
        } = req.body;

        if (!Number.isInteger(workoutId) || workoutId <= 0) {
            return res.status(400).json({
                message: 'Некорректный ID тренировки'
            });
        }

        if (
            !workout_type_id ||
            !workout_date ||
            !duration ||
            !isValidDate(workout_date) ||
            !isValidNumber(duration, 1, 600)
        ) {
            return res.status(400).json({
                message: 'Проверьте данные тренировки'
            });
        }

        const fighterId = await getFighterId(req.user.id);

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const result = await pool.query(
            `UPDATE workouts
             SET workout_type_id = $1,
                 workout_date = $2,
                 duration = $3,
                 description = $4
             WHERE id = $5 AND fighter_id = $6
             RETURNING *`,
            [
                Number(workout_type_id),
                workout_date,
                Number(duration),
                description || null,
                workoutId,
                fighterId
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Тренировка не найдена'
            });
        }

        res.json({
            message: 'Тренировка обновлена',
            workout: result.rows[0]
        });

    } catch (error) {
        console.error('Ошибка изменения тренировки:', error);

        res.status(500).json({
            message: 'Не удалось изменить тренировку'
        });
    }
});

// --------------------------------------------------
// ТРЕНИРОВКИ: УДАЛЕНИЕ
// --------------------------------------------------

app.delete('/api/workouts/:id', auth, async (req, res) => {
    try {
        const workoutId = Number(req.params.id);
        const fighterId = await getFighterId(req.user.id);

        if (!Number.isInteger(workoutId) || workoutId <= 0) {
            return res.status(400).json({
                message: 'Некорректный ID тренировки'
            });
        }

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const result = await pool.query(
            `DELETE FROM workouts
             WHERE id = $1 AND fighter_id = $2
             RETURNING id`,
            [workoutId, fighterId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                message: 'Тренировка не найдена'
            });
        }

        res.json({
            message: 'Тренировка удалена'
        });

    } catch (error) {
        console.error('Ошибка удаления тренировки:', error);

        res.status(500).json({
            message: 'Не удалось удалить тренировку'
        });
    }
});

// --------------------------------------------------
// СПАРРИНГИ: ПРОСМОТР
// --------------------------------------------------

app.get('/api/sparrings', auth, async (req, res) => {
    try {
        const fighterId = await getFighterId(req.user.id);

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const result = await pool.query(
            `SELECT *
             FROM sparrings
             WHERE fighter_id = $1
             ORDER BY sparring_date DESC, id DESC`,
            [fighterId]
        );

        res.json({
            sparrings: result.rows
        });

    } catch (error) {
        console.error('Ошибка загрузки спаррингов:', error);

        res.status(500).json({
            message: 'Не удалось загрузить спарринги'
        });
    }
});

// --------------------------------------------------
// СПАРРИНГИ: ДОБАВЛЕНИЕ
// --------------------------------------------------

app.post('/api/sparrings', auth, async (req, res) => {
    try {
        const {
            opponent_name,
            sparring_date,
            result: sparringResult,
            notes
        } = req.body;

        if (!opponent_name || !sparring_date) {
            return res.status(400).json({
                message: 'Укажите соперника и дату спарринга'
            });
        }

        if (!isValidDate(sparring_date)) {
            return res.status(400).json({
                message: 'Укажите корректную дату спарринга'
            });
        }

        const fighterId = await getFighterId(req.user.id);

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const inserted = await pool.query(
            `INSERT INTO sparrings
             (fighter_id, opponent_name, sparring_date, result, notes)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                fighterId,
                String(opponent_name).trim(),
                sparring_date,
                sparringResult || null,
                notes || null
            ]
        );

        res.status(201).json({
            message: 'Спарринг добавлен',
            sparring: inserted.rows[0]
        });

    } catch (error) {
        console.error('Ошибка добавления спарринга:', error);

        res.status(500).json({
            message: 'Не удалось добавить спарринг'
        });
    }
});

// --------------------------------------------------
// СПАРРИНГИ: ИЗМЕНЕНИЕ
// --------------------------------------------------

app.put('/api/sparrings/:id', auth, async (req, res) => {
    try {
        const sparringId = Number(req.params.id);
        const {
            opponent_name,
            sparring_date,
            result: sparringResult,
            notes
        } = req.body;

        if (!Number.isInteger(sparringId) || sparringId <= 0) {
            return res.status(400).json({
                message: 'Некорректный ID спарринга'
            });
        }

        if (
            !opponent_name ||
            !sparring_date ||
            !isValidDate(sparring_date)
        ) {
            return res.status(400).json({
                message: 'Проверьте данные спарринга'
            });
        }

        const fighterId = await getFighterId(req.user.id);

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const updated = await pool.query(
            `UPDATE sparrings
             SET opponent_name = $1,
                 sparring_date = $2,
                 result = $3,
                 notes = $4
             WHERE id = $5 AND fighter_id = $6
             RETURNING *`,
            [
                String(opponent_name).trim(),
                sparring_date,
                sparringResult || null,
                notes || null,
                sparringId,
                fighterId
            ]
        );

        if (updated.rows.length === 0) {
            return res.status(404).json({
                message: 'Спарринг не найден'
            });
        }

        res.json({
            message: 'Спарринг обновлён',
            sparring: updated.rows[0]
        });

    } catch (error) {
        console.error('Ошибка изменения спарринга:', error);

        res.status(500).json({
            message: 'Не удалось изменить спарринг'
        });
    }
});

// --------------------------------------------------
// СПАРРИНГИ: УДАЛЕНИЕ
// --------------------------------------------------

app.delete('/api/sparrings/:id', auth, async (req, res) => {
    try {
        const sparringId = Number(req.params.id);
        const fighterId = await getFighterId(req.user.id);

        if (!Number.isInteger(sparringId) || sparringId <= 0) {
            return res.status(400).json({
                message: 'Некорректный ID спарринга'
            });
        }

        if (!fighterId) {
            return res.status(404).json({
                message: 'Профиль бойца не найден'
            });
        }

        const deleted = await pool.query(
            `DELETE FROM sparrings
             WHERE id = $1 AND fighter_id = $2
             RETURNING id`,
            [sparringId, fighterId]
        );

        if (deleted.rows.length === 0) {
            return res.status(404).json({
                message: 'Спарринг не найден'
            });
        }

        res.json({
            message: 'Спарринг удалён'
        });

    } catch (error) {
        console.error('Ошибка удаления спарринга:', error);

        res.status(500).json({
            message: 'Не удалось удалить спарринг'
        });
    }
});

// --------------------------------------------------
// ЗАПУСК СЕРВЕРА
// --------------------------------------------------

async function start() {
    try {
        await pool.query('SELECT 1');

        console.log('Подключение к PostgreSQL успешно');

        app.listen(PORT, () => {
            console.log(`FighterHub запущен: http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error('Не удалось подключиться к PostgreSQL:', error);
        process.exit(1);
    }
}

start();
