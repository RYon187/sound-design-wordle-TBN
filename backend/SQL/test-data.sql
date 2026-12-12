-- TEST DATA

BEGIN;

INSERT INTO "users" (auth_user_id, username, email) 
VALUES 
	(0, 'Ryan', 'ryan@email.com'),
	(1, 'Jo', 'jo@email.com'),
	(2, 'Aahan', 'aahan@email.com'),
	(3, 'Abhinav', 'abh@email.com'),
	(4, 'Fred', 'fred@email.com'),
	(5, 'Jeff', 'Jeff@email.com')
ON CONFLICT (username) 
DO NOTHING;

INSERT INTO "admins" (user_id) 
VALUES (1);

INSERT INTO "themes" (name, primary_color, secondary_color) 
VALUES 
	('Light', DEFAULT, DEFAULT),
	('Dark', '#dde8ed', '#42595e'),
	('Funky', '#bf4990', '#5fde83')
ON CONFLICT (name) 
DO NOTHING;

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

INSERT INTO "medals" (name, description) 
VALUES 
	('Trash', 'Awarded to scores of 0... Are you even trying?'),
	('Meh', 'Awarded to scores of 1-50'),
	('Okay', 'Awarded to scores of 51-100'),
	('Good', 'Awarded to scores of 101-150'),
	('Nice', 'Awarded to scores of 151-200'),
	('Great', 'Awarded to scores of 201-250'),
	('Amazing', 'Awarded to scores of 251-300'),
	('Excellent', 'Awarded to scores of 301-350'),
	('Superb', 'Awarded to scores of 351-400'),
	('Impossible', 'Awarded to scores of 401-450'),
	('Unmatched', 'Awarded to scores of 451-500'),
	('Godly', 'Awarded to scores of 500+ (did you cheat?)');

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