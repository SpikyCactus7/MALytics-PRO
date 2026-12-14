BEGIN;

INSERT INTO media_type (type_name) VALUES
  ('anime'),
  ('manga')
ON CONFLICT (type_name) DO NOTHING;

INSERT INTO watch_status (status_name) VALUES
  ('watching'),
  ('completed'),
  ('on_hold'),
  ('dropped'),
  ('plan_to_watch')
ON CONFLICT (status_name) DO NOTHING;

INSERT INTO genre (genre_name) VALUES
  ('Action'),
  ('Adventure'),
  ('Drama'),
  ('Fantasy'),
  ('Sci-Fi'),
  ('Mystery'),
  ('Suspense'),
  ('Comedy')
ON CONFLICT (genre_name) DO NOTHING;

INSERT INTO user_data (user_name, deleted_at) VALUES
  ('alice_mal', NULL),
  ('bob_otaku', NULL),
  ('charlie_manga', NULL),
  ('archived_user', NOW() - INTERVAL '10 days')
ON CONFLICT (user_name) DO NOTHING;

INSERT INTO media_item (mal_id, title_name, type_id, rank, score, synopsis, picture_url) VALUES
  (5114,  'Fullmetal Alchemist: Brotherhood', (SELECT type_id FROM media_type WHERE type_name = 'anime'), 1,  9.10, 'Two brothers search for a Philosopher''s Stone after an attempt to revive their deceased mother goes awry.', 'https://cdn.myanimelist.net/images/anime/1208/94745.jpg'),
  (9253,  'Steins;Gate',                      (SELECT type_id FROM media_type WHERE type_name = 'anime'), 2,  9.07, 'A group of friends create a device that can send messages to the past.', 'https://cdn.myanimelist.net/images/anime/1935/127974.jpg'),
  (52991, 'Frieren: Beyond Journey''s End',   (SELECT type_id FROM media_type WHERE type_name = 'anime'), 3,  9.30, 'An elven mage reflects on mortality and human connections after defeating the Demon King.', 'https://cdn.myanimelist.net/images/anime/1015/138006.jpg'),
  (1535,  'Death Note',                       (SELECT type_id FROM media_type WHERE type_name = 'anime'), 4,  8.62, 'A high school student discovers a supernatural notebook that kills anyone whose name is written in it.', 'https://cdn.myanimelist.net/images/anime/1079/138100.jpg'),
  (1,     'Cowboy Bebop',                     (SELECT type_id FROM media_type WHERE type_name = 'anime'), 5,  8.75, 'A ragtag crew of bounty hunters chases criminals across the solar system.', 'https://cdn.myanimelist.net/images/anime/4/19644.jpg'),
  (16498, 'Attack on Titan',                  (SELECT type_id FROM media_type WHERE type_name = 'anime'), 6,  8.55, 'Humanity fights for survival against giant humanoid creatures behind massive walls.', 'https://cdn.myanimelist.net/images/anime/10/47347.jpg'),
  (2,     'Berserk',                          (SELECT type_id FROM media_type WHERE type_name = 'manga'), 1,  9.47, 'Guts, a former mercenary known as the Black Swordsman, seeks revenge in a dark fantasy world.', 'https://cdn.myanimelist.net/images/manga/1/157897.jpg'),
  (1706,  'JoJo''s Bizarre Adventure Part 7', (SELECT type_id FROM media_type WHERE type_name = 'manga'), 2,  9.30, 'A cross-country horse race across 1890s America hides a sinister conspiracy.', 'https://cdn.myanimelist.net/images/manga/3/179882.jpg'),
  (656,   'Vagabond',                         (SELECT type_id FROM media_type WHERE type_name = 'manga'), 3,  9.24, 'A fictionalized retelling of the life of legendary swordsman Miyamoto Musashi.', 'https://cdn.myanimelist.net/images/manga/1/259070.jpg')
ON CONFLICT (type_id, mal_id) DO NOTHING;

INSERT INTO media_genre (title_id, genre_id)
SELECT m.title_id, g.genre_id
FROM (VALUES
  ('Fullmetal Alchemist: Brotherhood', 'Action'),
  ('Fullmetal Alchemist: Brotherhood', 'Adventure'),
  ('Fullmetal Alchemist: Brotherhood', 'Drama'),
  ('Fullmetal Alchemist: Brotherhood', 'Fantasy'),
  ('Steins;Gate', 'Sci-Fi'),
  ('Steins;Gate', 'Drama'),
  ('Steins;Gate', 'Suspense'),
  ('Frieren: Beyond Journey''s End', 'Adventure'),
  ('Frieren: Beyond Journey''s End', 'Drama'),
  ('Frieren: Beyond Journey''s End', 'Fantasy'),
  ('Death Note', 'Mystery'),
  ('Death Note', 'Suspense'),
  ('Cowboy Bebop', 'Action'),
  ('Cowboy Bebop', 'Sci-Fi'),
  ('Attack on Titan', 'Action'),
  ('Attack on Titan', 'Drama'),
  ('Attack on Titan', 'Suspense'),
  ('Berserk', 'Action'),
  ('Berserk', 'Adventure'),
  ('Berserk', 'Drama'),
  ('Berserk', 'Fantasy'),
  ('JoJo''s Bizarre Adventure Part 7', 'Action'),
  ('JoJo''s Bizarre Adventure Part 7', 'Adventure'),
  ('Vagabond', 'Action'),
  ('Vagabond', 'Adventure'),
  ('Vagabond', 'Drama')
) AS v(title_name, genre_name)
JOIN media_item m ON m.title_name = v.title_name
JOIN genre g ON g.genre_name = v.genre_name
ON CONFLICT (title_id, genre_id) DO NOTHING;

INSERT INTO user_media_stats (user_id, title_id, user_score, status_id)
SELECT u.user_id, m.title_id, v.user_score, s.status_id
FROM (VALUES
  ('alice_mal',     'Fullmetal Alchemist: Brotherhood', 10,   'completed'),
  ('alice_mal',     'Steins;Gate',                      9,    'completed'),
  ('alice_mal',     'Frieren: Beyond Journey''s End',   10,   'watching'),
  ('alice_mal',     'Death Note',                       8,    'completed'),
  ('alice_mal',     'Cowboy Bebop',                     NULL, 'plan_to_watch'),
  ('bob_otaku',     'Attack on Titan',                  9,    'completed'),
  ('bob_otaku',     'Death Note',                       9,    'completed'),
  ('bob_otaku',     'Steins;Gate',                      8,    'on_hold'),
  ('bob_otaku',     'Cowboy Bebop',                     9,    'completed'),
  ('charlie_manga', 'Berserk',                          10,   'completed'),
  ('charlie_manga', 'Vagabond',                         9,    'watching'),
  ('charlie_manga', 'JoJo''s Bizarre Adventure Part 7', 10,   'completed')
) AS v(user_name, title_name, user_score, status_name)
JOIN user_data u ON u.user_name = v.user_name
JOIN media_item m ON m.title_name = v.title_name
JOIN watch_status s ON s.status_name = v.status_name
ON CONFLICT (user_id, title_id) DO NOTHING;

INSERT INTO custom_collections (user_id, name, description)
SELECT u.user_id, v.name, v.description
FROM (VALUES
  ('alice_mal',     'All-Time Favorites', 'My absolute top rated anime'),
  ('bob_otaku',     'Thrillers & Action', 'High tension shows'),
  ('charlie_manga', 'Seinen Masterpieces', 'Top dark/philosophical manga')
) AS v(user_name, name, description)
JOIN user_data u ON u.user_name = v.user_name
ON CONFLICT (user_id, name) DO NOTHING;

INSERT INTO collection_item (collection_id, title_id)
SELECT c.collection_id, m.title_id
FROM (VALUES
  ('alice_mal',     'All-Time Favorites',  'Fullmetal Alchemist: Brotherhood'),
  ('alice_mal',     'All-Time Favorites',  'Steins;Gate'),
  ('alice_mal',     'All-Time Favorites',  'Frieren: Beyond Journey''s End'),
  ('bob_otaku',     'Thrillers & Action',  'Attack on Titan'),
  ('bob_otaku',     'Thrillers & Action',  'Death Note'),
  ('charlie_manga', 'Seinen Masterpieces', 'Berserk'),
  ('charlie_manga', 'Seinen Masterpieces', 'Vagabond')
) AS v(user_name, col_name, title_name)
JOIN user_data u ON u.user_name = v.user_name
JOIN custom_collections c ON c.user_id = u.user_id AND c.name = v.col_name
JOIN media_item m ON m.title_name = v.title_name
ON CONFLICT (collection_id, title_id) DO NOTHING;

INSERT INTO recommendations (user_id, status)
SELECT u.user_id, 'new'
FROM user_data u
WHERE u.user_name = 'alice_mal'
  AND NOT EXISTS (SELECT 1 FROM recommendations r WHERE r.user_id = u.user_id);

INSERT INTO recommendation_item (recommendation_id, title_id, match_score, position)
SELECT r.recommendation_id, m.title_id, v.match_score, v.position
FROM (VALUES
  ('Attack on Titan', 94.50, 1),
  ('Cowboy Bebop',    89.20, 2)
) AS v(title_name, match_score, position)
JOIN user_data u ON u.user_name = 'alice_mal'
JOIN recommendations r ON r.user_id = u.user_id
JOIN media_item m ON m.title_name = v.title_name
ON CONFLICT (recommendation_id, title_id) DO NOTHING;

INSERT INTO sync_snapshots (user_id, type_id, synced_at, total_watched, mean_score)
SELECT u.user_id, mt.type_id, v.synced_at, v.total_watched, v.mean_score
FROM (VALUES
  ('alice_mal',     'anime', NOW() - INTERVAL '30 days', 2, 9.00),
  ('alice_mal',     'anime', NOW() - INTERVAL '1 day',   4, 9.25),
  ('bob_otaku',     'anime', NOW() - INTERVAL '15 days', 3, 8.67),
  ('charlie_manga', 'manga', NOW() - INTERVAL '7 days',  3, 9.67)
) AS v(user_name, type_name, synced_at, total_watched, mean_score)
JOIN user_data u ON u.user_name = v.user_name
JOIN media_type mt ON mt.type_name = v.type_name
WHERE NOT EXISTS (
  SELECT 1 FROM sync_snapshots ss
  WHERE ss.user_id = u.user_id
    AND ss.type_id = mt.type_id
    AND ss.total_watched = v.total_watched
);

COMMIT;