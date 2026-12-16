-- TEST DATA

BEGIN;

INSERT INTO "users" (username, email) 
VALUES 
	('Ryan', 'ryan@email.com'),
	('Jo', 'jo@email.com'),
	('Aahan', 'aahan@email.com'),
	('Abhinav', 'abh@email.com'),
	('Fred', 'fred@email.com'),
	('Jeff', 'Jeff@email.com')
ON CONFLICT (username) 
DO NOTHING;

INSERT INTO "admins" (user_id) 
VALUES (1);

INSERT INTO "themes" (
	name,
	background_color,
	background_color_secondary,
	primary_text,
	primary_text_link
)
VALUES 
	('Midnight', '#131616', '#352335', '#F8BFFF', '#FF8FBE'),
	('Ocean', '#071D2B', '#123B4A', '#D9F5FF', '#58D6C6'),
	('Forest', '#10231A', '#1B3A2A', '#E1F7E7', '#98E0A1'),
	('Sunset', '#2A1624', '#4A263B', '#FFE3D2', '#FF9A76')
ON CONFLICT (name) 
DO UPDATE SET
	background_color = EXCLUDED.background_color,
	background_color_secondary = EXCLUDED.background_color_secondary,
	primary_text = EXCLUDED.primary_text,
	primary_text_link = EXCLUDED.primary_text_link;

INSERT INTO "user_settings" (user_id, theme_id, email_opt_in) 
VALUES 
	(1, 1, TRUE),
	(2, 1, FALSE),
	(3, 2, FALSE),
	(4, 1, FALSE),
	(5, 2, TRUE),
	(6, 3, TRUE)
ON CONFLICT (user_id) 
DO NOTHING;

INSERT INTO "medals" (name, description, color, minimum_score, maximum_score)
VALUES 
	('Trash', 'Awarded to a score of 0', '#4A4A4A', 0, 0),
	('Meh', 'Awarded to scores of 1-91', '#6B4E3D', 1, 91),
	('Okay', 'Awarded to scores of 92-182', '#7A5A35', 92, 182),
	('Good', 'Awarded to scores of 183-273', '#756B2A', 183, 273),
	('Nice', 'Awarded to scores of 274-364', '#4A6B32', 274, 364),
	('Great', 'Awarded to scores of 365-455', '#2E7048', 365, 455),
	('Amazing', 'Awarded to scores of 456-546', '#1F6D73', 456, 546),
	('Excellent', 'Awarded to scores of 547-637', '#285E8E', 547, 637),
	('Superb', 'Awarded to scores of 638-728', '#4A4E9A', 638, 728),
	('Impossible', 'Awarded to scores of 729-819', '#6A3F91', 729, 819),
	('Unmatched', 'Awarded to scores of 820-910', '#843B75', 820, 910),
	('Godly', 'Awarded to scores of 911-1000', '#9A3D45', 911, 1000);

INSERT INTO "scores" (user_id, score, submission_date) 
VALUES 
	(1, 100, DEFAULT),
	(1, 150, to_date('07-11-2026', 'DD-MM-YYYY')),
	(1, 350, to_date('06-11-2026', 'DD-MM-YYYY')),
	(2, 200, DEFAULT),
	(4, 300, to_date('07-11-2026', 'DD-MM-YYYY')),
	(5, 300, DEFAULT),
	(6, 150, to_date('07-11-2026', 'DD-MM-YYYY')),
	(6,  50, to_date('06-11-2026', 'DD-MM-YYYY'));
	
COMMIT;