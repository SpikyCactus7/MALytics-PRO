-- This is an empty migration.
alter table "media_item"
    add constraint "media_item_score_check"
    check ("score" >= 0 and "score" <= 10);

alter table "user_media_stats"
    add constraint "user_media_stats_score_check"
    check ("user_score" >= 0 and "user_score" <= 10);

alter table "media_characters"
    add constraint "media_characters_character_role_check"
    check ("character_role" in ('Main', 'Supporting'));