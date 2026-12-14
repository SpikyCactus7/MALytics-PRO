# Схема бази даних

Схема описана в `prisma/schema.prisma`, міграції лежать у `prisma/migrations/`. Обмеження `CHECK` додані окремими SQL-міграціями, бо Prisma не вміє описувати їх у схемі.

База складається з 12 таблиць у чотирьох групах:

| Група | Таблиці |
|-------|---------|
| Каталог | `media_type`, `media_item`, `genre`, `media_genre` |
| Користувачі та їхні списки | `user_data`, `watch_status`, `user_media_stats`, `sync_snapshots` |
| Рекомендації | `recommendations`, `recommendation_item` |
| Підбірки | `custom_collections`, `collection_item` |

## Діаграма сутність-зв'язок (ERD)

```mermaid
erDiagram
    media_type ||--o{ media_item : "тип тайтла"
    media_type ||--o{ sync_snapshots : "тип снапшота"
    genre ||--o{ media_genre : "жанр"
    media_item ||--o{ media_genre : "жанри тайтла"
    watch_status ||--o{ user_media_stats : "статус перегляду"
    user_data ||--o{ user_media_stats : "список користувача"
    media_item ||--o{ user_media_stats : "оцінки тайтла"
    user_data ||--o{ sync_snapshots : "історія синхронізацій"
    user_data ||--o{ recommendations : "пакети рекомендацій"
    recommendations ||--o{ recommendation_item : "склад пакета"
    media_item ||--o{ recommendation_item : "рекомендований тайтл"
    user_data ||--o{ custom_collections : "підбірки"
    custom_collections ||--o{ collection_item : "склад підбірки"
    media_item ||--o{ collection_item : "тайтл у підбірці"

    media_type {
        int type_id PK
        string type_name UK
    }
    media_item {
        int title_id PK
        int mal_id
        string title_name
        int type_id FK
        int rank
        decimal score
        string synopsis
        string picture_url
        timestamptz updated_at
    }
    genre {
        int genre_id PK
        string genre_name UK
    }
    media_genre {
        int title_id PK
        int genre_id PK
    }
    watch_status {
        int status_id PK
        string status_name UK
    }
    user_data {
        int user_id PK
        string user_name UK
        timestamptz deleted_at
        int version
    }
    user_media_stats {
        int user_id PK
        int title_id PK
        int user_score
        int status_id FK
        timestamptz updated_at
        int version
    }
    sync_snapshots {
        int snapshot_id PK
        int user_id FK
        int type_id FK
        timestamptz synced_at
        int total_watched
        decimal mean_score
    }
    recommendations {
        int recommendation_id PK
        int user_id FK
        string status
        timestamptz created_at
        int version
    }
    recommendation_item {
        int recommendation_id PK
        int title_id PK
        decimal match_score
        int position
    }
    custom_collections {
        int collection_id PK
        int user_id FK
        string name
        string description
        timestamptz created_at
        timestamptz updated_at
    }
    collection_item {
        int collection_id PK
        int title_id PK
        timestamptz added_at
    }
```

## Опис таблиць

### Таблиця: `media_type`

Призначення: довідник типів тайтлів (наприклад, `anime`, `manga`).

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| type_id | SERIAL | PRIMARY KEY | Ідентифікатор типу |
| type_name | VARCHAR(30) | UNIQUE, NOT NULL | Назва типу |

Індекси:
- `media_type_type_name_key` (UNIQUE) на `type_name`: заборона дублікатів, швидкий пошук типу за назвою

Зв'язки:
- Один-до-багатьох з `media_item` (`ON DELETE RESTRICT`: тип не можна видалити, поки є тайтли цього типу)
- Один-до-багатьох з `sync_snapshots` (`ON DELETE RESTRICT`)

### Таблиця: `media_item`

Призначення: локальний каталог тайтлів, синхронізований з MyAnimeList.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| title_id | SERIAL | PRIMARY KEY | Внутрішній ідентифікатор тайтла |
| mal_id | INTEGER | NOT NULL | Ідентифікатор тайтла на MyAnimeList |
| title_name | VARCHAR(200) | NOT NULL | Назва |
| type_id | INTEGER | NOT NULL, FOREIGN KEY → media_type | Тип тайтла |
| rank | INTEGER | NULL | Місце в топі MAL |
| score | NUMERIC(4,2) | NULL, CHECK (score >= 0 AND score <= 10) | Середня оцінка MAL |
| synopsis | TEXT | NULL | Опис |
| picture_url | TEXT | NULL | Посилання на обкладинку |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Час останнього оновлення |

Індекси:
- `media_item_type_id_mal_id_key` (UNIQUE) на `(type_id, mal_id)`: один тайтл MAL не може бути доданий двічі в межах типу
- `media_item_type_id_rank_idx` на `(type_id, rank)`: вибірка топу за типом
- `media_item_title_name_idx` на `title_name`: пошук за назвою

Зв'язки:
- Багато-до-одного з `media_type`
- Багато-до-багатьох з `genre` через `media_genre` (`ON DELETE CASCADE`)
- Один-до-багатьох з `user_media_stats`, `recommendation_item`, `collection_item` (усі `ON DELETE CASCADE`)

### Таблиця: `genre`

Призначення: довідник жанрів.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| genre_id | SERIAL | PRIMARY KEY | Ідентифікатор жанру |
| genre_name | VARCHAR(50) | UNIQUE, NOT NULL | Назва жанру |

Індекси:
- `genre_genre_name_key` (UNIQUE) на `genre_name`: жанр не дублюється, швидкий пошук за назвою

Зв'язки:
- Багато-до-багатьох з `media_item` через `media_genre`

### Таблиця: `media_genre`

Призначення: зв'язувальна таблиця «тайтл і жанр» (багато-до-багатьох).

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| title_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → media_item, ON DELETE CASCADE | Тайтл |
| genre_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → genre, ON DELETE CASCADE | Жанр |

Індекси:
- Складений первинний ключ `(title_id, genre_id)`: швидкий пошук жанрів тайтла і захист від дублів
- `media_genre_genre_id_idx` на `genre_id`: швидкий пошук тайтлів за жанром

### Таблиця: `watch_status`

Призначення: довідник статусів перегляду (наприклад, `completed`, `watching`).

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| status_id | SERIAL | PRIMARY KEY | Ідентифікатор статусу |
| status_name | VARCHAR(30) | UNIQUE, NOT NULL | Назва статусу |

Індекси:
- `watch_status_status_name_key` (UNIQUE) на `status_name`

Зв'язки:
- Один-до-багатьох з `user_media_stats` (`ON DELETE RESTRICT`)

### Таблиця: `user_data`

Призначення: локальні акаунти користувачів, прив'язані до імені на MyAnimeList.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| user_id | SERIAL | PRIMARY KEY | Ідентифікатор користувача |
| user_name | VARCHAR(50) | UNIQUE, NOT NULL | Ім'я користувача на MAL |
| deleted_at | TIMESTAMPTZ | NULL | Мітка м'якого видалення (`NULL` означає активний акаунт) |
| version | INTEGER | NOT NULL, DEFAULT 1, CHECK (version >= 1) | Версія запису для оптимістичного блокування |

Індекси:
- `user_data_user_name_key` (UNIQUE) на `user_name`

Зв'язки:
- Один-до-багатьох з `user_media_stats`, `sync_snapshots`, `recommendations`, `custom_collections` (усі `ON DELETE CASCADE`)

### Таблиця: `user_media_stats`

Призначення: список тайтлів користувача з його оцінками й статусами.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| user_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → user_data, ON DELETE CASCADE | Користувач |
| title_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → media_item, ON DELETE CASCADE | Тайтл |
| user_score | INTEGER | NULL, CHECK (user_score >= 0 AND user_score <= 10) | Оцінка користувача (`0` означає без оцінки) |
| status_id | INTEGER | NOT NULL, FOREIGN KEY → watch_status, ON DELETE RESTRICT | Статус перегляду |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Час останнього оновлення |
| version | INTEGER | NOT NULL, DEFAULT 1, CHECK (version >= 1) | Версія запису для оптимістичного блокування |

Індекси:
- Складений первинний ключ `(user_id, title_id)`: один запис на пару «користувач і тайтл»
- `user_media_stats_user_id_status_id_idx` на `(user_id, status_id)`: список користувача за статусом

### Таблиця: `sync_snapshots`

Призначення: історія синхронізацій профілю з MAL, потрібна для аналізу динаміки.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| snapshot_id | SERIAL | PRIMARY KEY | Ідентифікатор снапшота |
| user_id | INTEGER | NOT NULL, FOREIGN KEY → user_data, ON DELETE CASCADE | Користувач |
| type_id | INTEGER | NOT NULL, FOREIGN KEY → media_type, ON DELETE RESTRICT | Тип тайтлів, до яких належить снапшот |
| synced_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Час синхронізації |
| total_watched | INTEGER | NOT NULL, CHECK (total_watched >= 0) | Кількість переглянутих тайтлів |
| mean_score | NUMERIC(4,2) | NULL, CHECK (mean_score IS NULL OR (mean_score >= 0 AND mean_score <= 10)) | Середня оцінка користувача |

Індекси:
- `sync_snapshots_user_id_type_id_synced_at_idx` на `(user_id, type_id, synced_at)`: вибірка історії користувача за типом у хронологічному порядку

### Таблиця: `recommendations`

Призначення: збережені пакети рекомендацій для користувача.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| recommendation_id | SERIAL | PRIMARY KEY | Ідентифікатор пакета |
| user_id | INTEGER | NOT NULL, FOREIGN KEY → user_data, ON DELETE CASCADE | Користувач |
| status | VARCHAR(20) | NOT NULL, DEFAULT 'new', CHECK (status IN ('new', 'viewed', 'dismissed')) | Стан пакета |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Час створення |
| version | INTEGER | NOT NULL, DEFAULT 1 | Версія запису для оптимістичного блокування |

Індекси:
- `recommendations_user_id_created_at_idx` на `(user_id, created_at)`: пакети користувача за часом створення

Зв'язки:
- Один-до-багатьох з `recommendation_item` (`ON DELETE CASCADE`)

### Таблиця: `recommendation_item`

Призначення: тайтли всередині пакета рекомендацій.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| recommendation_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → recommendations, ON DELETE CASCADE | Пакет |
| title_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → media_item, ON DELETE CASCADE | Рекомендований тайтл |
| match_score | NUMERIC(5,2) | NOT NULL, CHECK (match_score >= 0 AND match_score <= 100) | Відсоток збігу зі смаками користувача |
| position | INTEGER | NOT NULL, CHECK (position > 0) | Місце тайтла в пакеті |

Індекси:
- Складений первинний ключ `(recommendation_id, title_id)`: тайтл не повторюється в межах пакета
- `recommendation_item_title_id_idx` на `title_id`: пошук пакетів за тайтлом

### Таблиця: `custom_collections`

Призначення: підбірки тайтлів, створені користувачем (наприклад, «Подивитись взимку»).

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| collection_id | SERIAL | PRIMARY KEY | Ідентифікатор підбірки |
| user_id | INTEGER | NOT NULL, FOREIGN KEY → user_data, ON DELETE CASCADE | Власник |
| name | VARCHAR(100) | NOT NULL | Назва підбірки |
| description | TEXT | NULL | Опис |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Час створення |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Час останньої зміни |

Індекси:
- `custom_collections_user_id_name_key` (UNIQUE) на `(user_id, name)`: у користувача не може бути двох підбірок з однією назвою

Зв'язки:
- Один-до-багатьох з `collection_item` (`ON DELETE CASCADE`)

### Таблиця: `collection_item`

Призначення: тайтли всередині підбірки.

| Стовпець | Тип | Обмеження | Опис |
|----------|-----|-----------|------|
| collection_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → custom_collections, ON DELETE CASCADE | Підбірка |
| title_id | INTEGER | PRIMARY KEY (частина), FOREIGN KEY → media_item, ON DELETE CASCADE | Тайтл |
| added_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | Час додавання |

Індекси:
- Складений первинний ключ `(collection_id, title_id)`: тайтл не повторюється в підбірці
- `collection_item_title_id_idx` на `title_id`: пошук підбірок за тайтлом

## Рішення щодо дизайну

### Структура

Схема відокремлює спільний каталог (`media_item` та довідники) від даних користувачів (`user_media_stats`, `sync_snapshots`, `recommendations`, `custom_collections`). Каталог один для всіх і наповнюється з MyAnimeList. Усе, що належить користувачеві, посилається на нього зовнішніми ключами. Завдяки цьому тайтл зберігається один раз, а оцінки, підбірки й рекомендації різних людей не дублюють його даних.

### Нормалізація (3НФ)

- 1НФ. Усі стовпці атомарні. Жанри тайтла не зберігаються списком в одному полі, а винесені у зв'язувальну таблицю `media_genre`.
- 2НФ. У таблицях зі складним ключем (`media_genre`, `user_media_stats`, `recommendation_item`, `collection_item`) кожен неключовий стовпець залежить від усього ключа. Наприклад, `user_score` залежить від пари `(user_id, title_id)`, а не від одного з них.
- 3НФ. Транзитивних залежностей немає: назви типів, жанрів і статусів зберігаються один раз у довідниках `media_type`, `genre`, `watch_status`, а в інших таблицях лежать лише їхні ідентифікатори.

### Зв'язки та каскади

- Дані, які без батька не мають сенсу, видаляються каскадом: рядки `media_genre`, `recommendation_item`, `collection_item`, `user_media_stats`, `sync_snapshots`.
- Довідники захищені від випадкового видалення через `ON DELETE RESTRICT`: не можна видалити тип чи статус, поки на нього хтось посилається.
- Унікальність `(type_id, mal_id)` в `media_item` потрібна, бо на MAL ідентифікатори аніме й манги нумеруються окремо.

### Блокування та м'яке видалення

- `user_data.version`, `user_media_stats.version` і `recommendations.version` реалізують оптимістичне блокування: оновлення спрацьовує, лише якщо версія не змінилась з моменту читання.
- Для каталогу (`media_item`) версії немає, там використовується песимістичне блокування `SELECT ... FOR UPDATE`.
- `user_data.deleted_at` реалізує м'яке видалення: запис лишається в базі, а запити, що працюють з активними користувачами, відфільтровують його.

### Обмеження цілісності

Діапазони перевіряє сама база, незалежно від коду застосунку: оцінки в межах 0–10, `match_score` у межах 0–100, `position > 0`, кількість переглянутих не від'ємна, `version >= 1`, а `status` рекомендації лише з трьох дозволених значень.

### Компроміси

- `media_item.rank` і `media_item.score` копіюються з MAL і оновлюються під час синхронізації, тому між синхронізаціями можуть відставати від оригіналу.
- Таблиця `sync_snapshots` зберігає агрегати (`total_watched`, `mean_score`), які можна обчислити зі списку користувача. Це свідоме дублювання: поточний список змінюється, а історія має лишатися незмінною, інакше аналіз динаміки неможливий.
- Статус рекомендації зберігається як `VARCHAR` з `CHECK`, а не окремим довідником: значень лише три, і окрема таблиця тут була б зайвою.

### Стратегія індексування

Індекси розраховані під реальні запити застосунку:

| Індекс | Для чого |
|--------|----------|
| `media_item (title_name)` | Пошук тайтлів за назвою |
| `media_item (type_id, rank)` | Вибірка топу за типом |
| `media_genre (genre_id)` | Фільтр каталогу за жанром |
| `user_media_stats (user_id, status_id)` | Список користувача за статусом |
| `sync_snapshots (user_id, type_id, synced_at)` | Історія синхронізацій у хронологічному порядку |
| `recommendations (user_id, created_at)` | Пакети користувача за часом |
| `collection_item (title_id)`, `recommendation_item (title_id)` | Зворотний пошук за тайтлом, зокрема перевірка посилань перед видаленням |

Первинні ключі, `UNIQUE`-обмеження та зовнішні ключі індексуються автоматично або описані вище. Таблиця `user_media_stats` має ключ `(user_id, title_id)`, тому з'єднання за одним `title_id` (як в аналітиці по всіх користувачах в `docs/queries.md`) читає її повністю. Для поточного обсягу це прийнятно.