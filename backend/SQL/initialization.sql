BEGIN;

CREATE TABLE "users" (
  "user_id" SERIAL PRIMARY KEY,
  "username" varchar(15) UNIQUE NOT NULL,
  "auth_user_id" UNIQUE integer NOT NULL,
  "email" varchar UNIQUE NOT NULL,
  "creation_date" timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "admins" (
  "user_id" integer PRIMARY KEY
);

CREATE TABLE "themes" (
  "theme_id" SERIAL PRIMARY KEY,
  "name" varchar UNIQUE NOT NULL,
  "primary_color" varchar(8) NOT NULL DEFAULT '525252',
  "secondary_color" varchar(8) NOT NULL DEFAULT 'b6cdd6'
);

CREATE TABLE "user_settings" (
  "user_id" integer PRIMARY KEY,
  "theme_id" integer NOT NULL DEFAULT 1,
  "email_opt_in" boolean NOT NULL DEFAULT true
);

CREATE TABLE "scores" (
  "score_id" SERIAL PRIMARY KEY,
  "user_id" integer NOT NULL,
  "submission_date" date DEFAULT CURRENT_DATE,
  "score" integer NOT NULL CHECK (score >= 0)
);

CREATE TABLE "scheduled_audio" (
  "scheduled_date" date PRIMARY KEY DEFAULT CURRENT_DATE,
  "link" varchar NOT NULL,
  "uploaded_by" integer,
  "created_on" timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "user_displayed_medals" (
  "user_id" integer,
  "medal_id" integer NOT NULL,
  "slot_number" integer,
  PRIMARY KEY ("user_id", "slot_number")
);

CREATE TABLE "medals" (
  "medal_id" SERIAL PRIMARY KEY,
  "name" varchar NOT NULL,
  "description" varchar
);

CREATE TABLE "score_medal_relations" (
  "score_id" integer NOT NULL,
  "medal_id" integer NOT NULL,
  PRIMARY KEY ("score_id", "medal_id")
);

CREATE TABLE "user_medal_counts" (
  "user_id" integer NOT NULL,
  "medal_id" integer NOT NULL,
  "count" integer NOT NULL DEFAULT 0,
  PRIMARY KEY ("user_id", "medal_id")
);

CREATE UNIQUE INDEX ON "scores" ("user_id", "submission_date");

-- ALTER TABLE "users"
--   ADD FOREIGN KEY ("user_auth_id")
--   REFERENCES "user" ("id")
--   DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_settings" 
	ADD FOREIGN KEY ("theme_id") 
	REFERENCES "themes" ("theme_id") 
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_settings" 
	ADD FOREIGN KEY ("user_id") 
	REFERENCES "users" ("user_id") 
	ON DELETE CASCADE
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "scores" 
	ADD FOREIGN KEY ("user_id") 
	REFERENCES "users" ("user_id") 
	ON DELETE CASCADE
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_displayed_medals" 
	ADD FOREIGN KEY ("user_id") 
	REFERENCES "users" ("user_id") 
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_displayed_medals" 
	ADD FOREIGN KEY ("medal_id") 
	REFERENCES "medals" ("medal_id") 
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "score_medal_relations" 
	ADD FOREIGN KEY ("score_id") 
	REFERENCES "scores" ("score_id") 
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "score_medal_relations" 
	ADD FOREIGN KEY ("medal_id") 
	REFERENCES "medals" ("medal_id") 
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_medal_counts" 
	ADD FOREIGN KEY ("user_id") 
	REFERENCES "users" ("user_id") 
	ON DELETE CASCADE
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "user_medal_counts" 
	ADD FOREIGN KEY ("medal_id") 
	REFERENCES "medals" ("medal_id") 
	DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "admins" 
	ADD FOREIGN KEY ("user_id") 
	REFERENCES "users" ("user_id") 
	ON DELETE CASCADE 
	DEFERRABLE INITIALLY IMMEDIATE;


-- functions

  CREATE OR REPLACE FUNCTION public.get_user_total_score(
    p_user_id integer)
      RETURNS bigint
      LANGUAGE 'sql'
      VOLATILE PARALLEL UNSAFE
  AS $BODY$
      SELECT 
        COALESCE(SUM(score), 0)
      FROM scores
      WHERE user_id = p_user_id;
  $BODY$;

COMMIT;