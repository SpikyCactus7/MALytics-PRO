-- This is an empty migration.
alter table "recommendations"
    add constraint "recommendations_status_check" 
    check (status in ('new', 'viewed', 'dismissed'));

alter table "recommendation_item"
    add constraint "recommendation_item_match_score_check" 
    check (match_score >= 0 and match_score <= 100);

alter table "recommendation_item"
    add constraint "recommendation_item_position_check"
    check (position > 0);