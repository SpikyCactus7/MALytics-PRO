-- This is an empty migration.
alter table "sync_snapshots"
    add constraint "sync_snapshots_total_watched_check"
    check (total_watched >= 0);

alter table "sync_snapshots"
    add constraint "sync_snapshots_mean_score_check"
    check (mean_score is null or (mean_score >= 0 and mean_score <= 10));

alter table "user_data"
    add constraint "user_data_version_check"
    check (version >= 1);

alter table "user_media_stats"
    add constraint "user_media_stats_version_check"
    check (version >= 1);
