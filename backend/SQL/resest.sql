-- reset tables by clearing existing ones (for testing)
DROP TABLE IF EXISTS 
  "users", 
  "admins",
  "themes", 
  "user_settings", 
  "scores", 
  "scheduled_audio",
  "user_displayed_medals", 
  "medals", 
  "score_medal_relations", 
  "user_medal_counts" 
CASCADE;