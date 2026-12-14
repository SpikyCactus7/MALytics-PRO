# Складні та аналітичні запити

У документі описані запити, які виконуються через `prisma.$queryRaw` (SQL у файлах `src/repositories/*Repo.js`).
Значення параметрів (`$1`, `$2`, …) передаються як bind-параметри, а не підставляються в рядок, тому SQL-ін'єкції неможливі.

Приклади виводу взяті з даних інтеграційних тестів (`test/integration/`), щоб їх можна було відтворити командою `npm test`.


## Аналітичні запити

### Запит 1: Динаміка середнього балу та кількості переглянутих тайтлів за снапшотами синхронізації

<!-- учасник 1 -->

### Запит 2: Топ-3 аніме у кожному жанрі за середньою оцінкою користувачів

<!-- учасник 2 -->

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