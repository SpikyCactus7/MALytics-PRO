# Складні та аналітичні запити

У документі описані запити, які виконуються через `prisma.$queryRaw` (SQL у файлах `src/repositories/*Repo.js`).
Значення параметрів (`$1`, `$2`, …) передаються як bind-параметри, а не підставляються в рядок, тому SQL-ін'єкції неможливі.

Приклади виводу взяті з даних інтеграційних тестів (`test/integration/`), щоб їх можна було відтворити командою `npm test`.


## Аналітичні запити

### Запит 1: Динаміка середнього балу та кількості переглянутих тайтлів за снапшотами синхронізації

Файл: `src/repositories/snapshotRepo.js`, сервіс: `src/services/syncService.js` (`getSyncDynamics`), тести: `test/integration/sync.test.js` (тести з префіксом `ANALYTICS`).

**Бізнес-питання:**
Як змінюється середня оцінка користувача та кількість завершених тайтлів від синхронізації до синхронізації, і який загальний тренд за останні кілька знімків?

**SQL-запит:**

```sql
-- $1 - user_id, $2 - тип ('anime' або 'manga'), $3 - скільки останніх знімків брати
WITH recent AS (
  SELECT ss.snapshot_id, ss.synced_at, ss.total_watched, ss.mean_score
  FROM sync_snapshots ss
  JOIN media_type mt ON mt.type_id = ss.type_id
  JOIN user_data u ON u.user_id = ss.user_id
  WHERE ss.user_id = $1
    AND mt.type_name = $2
    AND u.deleted_at IS NULL
  ORDER BY ss.synced_at DESC, ss.snapshot_id DESC
  LIMIT $3
)
SELECT synced_at,
       total_watched,
       mean_score::float8 AS mean_score,
       total_watched - LAG(total_watched) OVER w AS watched_delta,
       ROUND((mean_score - LAG(mean_score) OVER w)::numeric, 2)::float8 AS score_delta,
       ROUND(AVG(mean_score) OVER (
         ORDER BY synced_at, snapshot_id
         ROWS BETWEEN 2 PRECEDING AND CURRENT ROW
       )::numeric, 2)::float8 AS score_moving_avg
FROM recent
WINDOW w AS (ORDER BY synced_at, snapshot_id)
ORDER BY synced_at, snapshot_id;
```

**Пояснення:**

- CTE `recent` бере останні `$3` знімків користувача для заданого типу (два JOIN: `media_type` для імені типу, `user_data` для перевірки `deleted_at`). Видалений (soft delete) користувач відсікається тут і до віконних функцій не потрапляє.
- Знімки в CTE беруться у спадному порядку (найновіші), щоб `LIMIT` залишив саме останні; головний запит розгортає їх у хронологічному порядку.
- `LAG(total_watched) OVER w` повертає значення з попереднього знімка, тому `total_watched - LAG(...)` дає приріст завершених тайтлів між двома синхронізаціями. У першому рядку попереднього знімка немає, тому результат `NULL`.
- `score_delta` рахується так само для середньої оцінки. Різниця береться як `numeric` і округлюється до двох знаків: `ROUND(numeric, int)` існує в PostgreSQL лише для `numeric`, тому потрібне приведення `::numeric`.
- `AVG(mean_score) OVER (... ROWS BETWEEN 2 PRECEDING AND CURRENT ROW)` дає ковзне середнє за поточний і два попередні знімки, тобто згладжений тренд оцінки. `NULL`-значення (знімок без жодної оціненої позиції) `AVG` ігнорує.
- У `ORDER BY` вікна другим ключем стоїть `snapshot_id`: якщо два знімки мають однаковий `synced_at`, порядок залишається детермінованим.
- Іменоване вікно `WINDOW w AS (...)` використано двічі (для двох `LAG`), а вікно з явною рамкою для `AVG` задане окремо, бо рамка в нього інша.
- `::float8` потрібен, щоб драйвер повертав звичайні числа JavaScript, а не об'єкти `Decimal`.
- Індекс: `sync_snapshots (user_id, type_id, synced_at)` дозволяє знайти знімки користувача певного типу вже відсортованими за часом, тож `ORDER BY ... LIMIT` не сортує всю таблицю.
- Обмеження: знімок створюється при кожній синхронізації з MAL, тож кількість точок залежить від частоти заходів на сайт. Аніме та манга рахуються окремо (параметр `$2`). Якщо `$3` менший за кількість знімків, перший рядок результату не має `LAG`-значень, хоча попередній знімок у таблиці існує, бо вікно бачить лише вибрані рядки.

**Приклад виводу** (тестові дані: три знімки аніме для одного користувача, `limit = 30`; знімки манги та іншого користувача в результат не входять):

| synced_at | total_watched | mean_score | watched_delta | score_delta | score_moving_avg |
|-----------|---------------|------------|---------------|-------------|------------------|
| 2026-01-01 10:00 | 10 | 7.0 | NULL | NULL | 7.0 |
| 2026-01-02 10:00 | 12 | 7.5 | 2 | 0.5 | 7.25 |
| 2026-01-03 10:00 | 15 | 7.2 | 3 | -0.3 | 7.23 |

Читається так: між другою і третьою синхронізацією користувач завершив ще 3 тайтли, але середня оцінка впала на 0.3, а згладжений тренд за три знімки становить 7.23.

При `limit = 2` у результаті лишаються два останні знімки: у першому з них `watched_delta` та `score_delta` дорівнюють `NULL`, а ковзне середнє рахується лише за два значення (7.5 і 7.2, тобто 7.35).

### Запит 2: Топ-3 аніме у кожному жанрі за середньою оцінкою користувачів

Файл: `src/repositories/genreRankingRepo.js`, сервіс: `src/services/genreRankingService.js`, тести: `test/integration/genreRanking.test.js`.

**Бізнес-питання:**
Які тайтли найвище оцінюють користувачі системи в кожному жанрі?

**SQL-запит:**

```sql
WITH title_genre_stats AS (
      SELECT g.genre_id, g.genre_name, m.title_id, m.title_name,
             ROUND(AVG(ums.user_score), 2)::float8 AS avg_user_score,
             COUNT(*)::int                          AS votes
      FROM genre g
      JOIN media_genre mg       ON mg.genre_id  = g.genre_id
      JOIN media_item m         ON m.title_id   = mg.title_id
      JOIN user_media_stats ums ON ums.title_id = m.title_id
      JOIN user_data u          ON u.user_id    = ums.user_id AND u.deleted_at IS NULL
      WHERE ums.user_score > 0
      GROUP BY g.genre_id, g.genre_name, m.title_id, m.title_name
      HAVING COUNT(*) >= ${minVotes}
    ),
    ranked AS (
      SELECT *,
             ROW_NUMBER() OVER (
               PARTITION BY genre_id
               ORDER BY avg_user_score DESC, votes DESC, title_name ASC, title_id ASC
             ) AS place
      FROM title_genre_stats
    )
    SELECT genre_name, place::int AS place, title_id, title_name, avg_user_score, votes
    FROM ranked
    WHERE place <= 3
    ORDER BY genre_name ASC, place ASC`
```

**Пояснення:**

- CTE `title_genre_stats` рахує для кожної пари «жанр і тайтл» середню оцінку користувачів та кількість голосів. Для цього з'єднуються п'ять таблиць: `genre`, `media_genre`, `media_item`, `user_media_stats`, `user_data`. Тайтл з кількома жанрами потрапляє в кожен із них.
- Користувачі з `deleted_at IS NOT NULL` не враховуються: умова стоїть у `JOIN`, тому м'яко видалені акаунти не впливають на рейтинг.
- Оцінка `0` у MyAnimeList означає «без оцінки», тому `WHERE ums.user_score > 0` її відкидає (разом із `NULL`).
- `HAVING COUNT(*) >= $1` відсікає тайтли, які оцінило надто мало людей: один голос «10» не повинен виводити тайтл на перше місце.
- CTE `ranked` через `ROW_NUMBER() OVER (PARTITION BY genre_id ...)` нумерує тайтли всередині кожного жанру. Рівні середні оцінки розрізняються за кількістю голосів (більше голосів вище), потім за назвою та `title_id`, тому порядок завжди однозначний.
- Зовнішній `WHERE place <= 3` залишає по три найкращі тайтли в кожному жанрі. Фільтр стоїть поза CTE, бо результат віконної функції не можна використати в `WHERE` того ж запиту.
- `ROUND(...)::float8` і `::int` потрібні, щоб драйвер повертав звичайні числа JavaScript: за замовчуванням `AVG` дає `numeric`, а `COUNT` дає `bigint`.
- Індекси: `genre_name` має `UNIQUE`, у `media_genre` є первинний ключ `(title_id, genre_id)` та індекс на `genre_id`, у `media_item` первинний ключ `title_id`. Таблиця `user_media_stats` має первинний ключ `(user_id, title_id)`, тобто починається з `user_id`, а запит з'єднує її за `title_id`. Тому вона читається повністю, що природно для аналітики по всіх користувачах. Для більшої бази це місце можна прискорити окремим індексом на `user_media_stats (title_id)`.
- Обмеження: аніме та манга враховуються разом, бо жанри в них спільні.

**Приклад виводу** (тестові дані, `minVotes = 2`):

| genre_name | place | title_name | avg_user_score | votes |
|------------|-------|------------|----------------|-------|
| Action | 1 | T3 | 9.0 | 3 |
| Action | 2 | T1 | 9.0 | 2 |
| Action | 3 | T2 | 7.0 | 2 |
| Drama | 1 | T1 | 9.0 | 2 |
| Drama | 2 | T6 | 8.0 | 2 |

У жанрі Action тайтли `T3` та `T1` мають однакову середню оцінку 9.0, але `T3` оцінили троє користувачів проти двох, тому він вище. Тайтл `T4` у топ не потрапляє: оцінка видаленого користувача не враховується. При `minVotes = 1` у жанрі Action на перше місце виходить `T5` (оцінка 10 від одного користувача).

### Запит 3: Смаковий профіль користувача

Файл: `src/repositories/tasteProfileRepo.js`, сервіс: `src/services/tasteProfileService.js`, тести: `test/integration/tasteprofile.test.js`.

**Бізнес-питання:**
Які жанри користувач оцінює помітно вище або нижче, ніж їх середня оцінка на MyAnimeList?

**SQL-запит:**

```sql
-- $1 - user_id, $2 - мінімальна кількість оцінених тайтлів у жанрі, $3 - ліміт рядків
WITH catalog_genre AS (
  SELECT mg.genre_id,
         AVG(m.score) AS avg_catalog_score
  FROM media_genre mg
  JOIN media_item m ON m.title_id = mg.title_id
  WHERE m.score IS NOT NULL
  GROUP BY mg.genre_id
),
user_genre AS (
  SELECT mg.genre_id,
         COUNT(*) AS rated_titles,
         AVG(ums.user_score) AS avg_user_score
  FROM user_media_stats ums
  JOIN media_item m ON m.title_id = ums.title_id
  JOIN media_genre mg ON mg.title_id = m.title_id
  WHERE ums.user_id = $1
    AND ums.user_score IS NOT NULL
    AND m.score IS NOT NULL
  GROUP BY mg.genre_id
  HAVING COUNT(*) >= $2
)
SELECT g.genre_name,
       ug.rated_titles::int AS rated_titles,
       ROUND(ug.avg_user_score::numeric, 2)::float8 AS avg_user_score,
       ROUND(cg.avg_catalog_score::numeric, 2)::float8 AS avg_catalog_score,
       ROUND((ug.avg_user_score - cg.avg_catalog_score)::numeric, 2)::float8 AS diff,
       CASE
         WHEN ug.avg_user_score - cg.avg_catalog_score >= 1 THEN 'above_catalog'
         WHEN ug.avg_user_score - cg.avg_catalog_score <= -1 THEN 'below_catalog'
         ELSE 'near_catalog'
       END AS taste
FROM user_genre ug
JOIN catalog_genre cg ON cg.genre_id = ug.genre_id
JOIN genre g ON g.genre_id = ug.genre_id
ORDER BY ABS(ug.avg_user_score - cg.avg_catalog_score) DESC, g.genre_name
LIMIT $3;
```

**Пояснення:**

- CTE `catalog_genre` рахує середню оцінку MAL `media_item.score` для кожного жанру по всьому каталогу (JOIN `media_genre` та `media_item`).
- CTE `user_genre` рахує середню оцінку конкретного користувача по жанрах (JOIN `user_media_stats`, `media_item`, `media_genre`). Тайтли без оцінки користувача та без оцінки на MAL у розрахунок не входять.
- `HAVING COUNT(*) >= $2` відкидає жанри з малою кількістю оцінок.
- Головний запит об'єднує обидві CTE з довідником `genre` (всього п'ять JOIN у запиті), рахує різницю між оцінкою користувача та каталогом і через `CASE` присвоює мітку: `above_catalog` (різниця від +1), `below_catalog` (від −1), інакше `near_catalog`.
- Сортування за модулем різниці показує у верхніх рядках жанри, де смак користувача найбільше відрізняється від каталогу; друге ключове сортування за назвою робить порядок стабільним.
- `ROUND(...)::float8` потрібен, щоб драйвер повертав звичайні числа JavaScript, а `::int` для `COUNT` потрібен, тому що за замовчуванням Postgres повертає `bigint`.
- Індекси: вибірка `WHERE ums.user_id = $1` іде по первинному ключу `user_media_stats (user_id, title_id)`, з'єднання з `media_genre` по первинному ключу `(title_id, genre_id)`. CTE `catalog_genre` агрегує весь каталог, тому читає таблицю `media_genre` повністю.
- Обмеження: аніме та манга враховуються разом, бо жанри в них спільні.

**Приклад виводу** (тестові дані, `minTitles = 2`):

| genre_name | rated_titles | avg_user_score | avg_catalog_score | diff | taste |
|------------|--------------|----------------|-------------------|------|-------|
| Action | 2 | 9.5 | 7.0 | 2.5 | above_catalog |
| Drama | 2 | 7.0 | 6.5 | 0.5 | near_catalog |

При `minTitles = 1` додається жанр Comedy: оцінка користувача 3.0 проти 5.0 в каталозі, `diff = -2.0`, `taste = below_catalog`.