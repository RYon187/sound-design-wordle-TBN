BEGIN;

CREATE TABLE "users" (
  "user_id" SERIAL PRIMARY KEY,
  "username" varchar(15) UNIQUE NOT NULL,
  "auth_user_id" text UNIQUE,
  "email" varchar UNIQUE NOT NULL,
  "creation_date" timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "admins" (
  "user_id" integer PRIMARY KEY
);

CREATE TABLE "themes" (
  "theme_id" SERIAL PRIMARY KEY,
  "name" varchar UNIQUE NOT NULL,
  "background_color" varchar(7) NOT NULL DEFAULT '#131616',
  "background_color_secondary" varchar(7) NOT NULL DEFAULT '#352335',
  "primary_text" varchar(7) NOT NULL DEFAULT '#F8BFFF',
  "primary_text_link" varchar(7) NOT NULL DEFAULT '#FF8FBE'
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
  "audio_data" BYTEA,
  "link" varchar,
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
  "description" varchar,
  "color" varchar(7) NOT NULL DEFAULT '#555555',
  "minimum_score" integer,
  "maximum_score" integer,
  CONSTRAINT medals_color_format
    CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
  CONSTRAINT medals_score_range_pair
    CHECK ((minimum_score IS NULL) = (maximum_score IS NULL)),
  CONSTRAINT medals_score_range_valid
    CHECK (
      minimum_score IS NULL
      OR (
        minimum_score >= 0
        AND maximum_score >= minimum_score
        AND maximum_score <= 1000
      )
    )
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

CREATE OR REPLACE FUNCTION public.create_user_profile(
    p_auth_user_id TEXT,
    p_email TEXT,
    p_username VARCHAR(15)
)
RETURNS TABLE (
    user_id INTEGER,
    username VARCHAR(15),
    email VARCHAR
)
LANGUAGE plpgsql
AS $$
BEGIN
    -- Validate input
    IF p_auth_user_id IS NULL OR p_auth_user_id = ''
       OR p_email IS NULL OR p_email = ''
       OR p_username IS NULL OR LENGTH(TRIM(p_username)) = 0
    THEN
        RAISE EXCEPTION 'Missing required profile information';
    END IF;

    IF LENGTH(TRIM(p_username)) > 15 THEN
        RAISE EXCEPTION 'Username exceeds 15-character limit';
    END IF;

    -- Return existing profile if this Auth identity is already linked
    RETURN QUERY
      SELECT u.user_id, u.username, u.email
    FROM public.users u
    WHERE u.auth_user_id = p_auth_user_id;

    IF FOUND THEN
        RETURN;
    END IF;

    -- Prevent duplicate email or username
    IF EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.email = p_email
    ) THEN
        RAISE EXCEPTION 'An account with this email already exists';
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.username = TRIM(p_username)
    ) THEN
        RAISE EXCEPTION 'Username is already taken';
    END IF;

    -- Create the game profile
    RETURN QUERY
    INSERT INTO public.users (
        auth_user_id,
        email,
        username
    )
    VALUES (
        p_auth_user_id,
        p_email,
        TRIM(p_username)
    )
    RETURNING
        public.users.user_id,
        public.users.username,
        public.users.email;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_day_stats(p_date date)
RETURNS TABLE(
    submitted_scores bigint,
    average_score numeric(10,2),
    highest_score integer
)
LANGUAGE sql
AS $$
    SELECT
        COUNT(*)                        AS submitted_scores,
        ROUND(AVG(score)::numeric, 2)   AS average_score,
        MAX(score)                      AS highest_score
    FROM public.scores
    WHERE submission_date = p_date;
$$;

-- Call from the authenticated backend using the verified Neon auth user ID.
CREATE OR REPLACE FUNCTION public.submit_score_with_medals(
    p_auth_user_id text,
    p_score numeric
)
RETURNS TABLE (
    score_id integer,
    submission_date date,
    score integer,
    medal_id integer,
    medal_name varchar
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_user_id integer;
    v_score integer;
    v_score_id integer;
    v_submission_date date;
    v_matching_medal_count integer;
    v_medal_id integer;
    v_medal_name varchar;
BEGIN
    IF p_auth_user_id IS NULL OR LENGTH(TRIM(p_auth_user_id)) = 0 THEN
        RAISE EXCEPTION 'Authenticated user ID is required'
            USING ERRCODE = '22023';
    END IF;

    IF p_score IS NULL OR p_score < 0 OR p_score > 1000 THEN
        RAISE EXCEPTION 'Score must be between 0 and 1000'
            USING ERRCODE = '22023';
    END IF;

    v_score := ROUND(p_score)::integer;

    SELECT u.user_id
    INTO v_user_id
    FROM public.users AS u
    WHERE u.auth_user_id = p_auth_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No game profile found for this account'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT COUNT(*)::integer
    INTO v_matching_medal_count
    FROM public.medals AS m
    WHERE m.minimum_score IS NOT NULL
      AND v_score BETWEEN m.minimum_score AND m.maximum_score;

    IF v_matching_medal_count <> 1 THEN
        RAISE EXCEPTION
            'Expected exactly one medal range for score %, found %',
            v_score,
            v_matching_medal_count;
    END IF;

    SELECT m.medal_id, m.name
    INTO v_medal_id, v_medal_name
    FROM public.medals AS m
    WHERE m.minimum_score IS NOT NULL
      AND v_score BETWEEN m.minimum_score AND m.maximum_score;

    INSERT INTO public.scores AS inserted_score (
        user_id,
        score,
        submission_date
    )
    VALUES (v_user_id, v_score, CURRENT_DATE)
    RETURNING inserted_score.score_id, inserted_score.submission_date
    INTO v_score_id, v_submission_date;

    INSERT INTO public.score_medal_relations (score_id, medal_id)
    VALUES (v_score_id, v_medal_id);

    INSERT INTO public.user_medal_counts AS current_medal_count (
        user_id,
        medal_id,
        count
    )
    VALUES (v_user_id, v_medal_id, 1)
    ON CONFLICT ON CONSTRAINT user_medal_counts_pkey
    DO UPDATE SET count = current_medal_count.count + 1;

    RETURN QUERY
    SELECT
        v_score_id,
        v_submission_date,
        v_score,
        v_medal_id,
        v_medal_name;
END;
$$;

BEGIN;

ALTER TABLE public.medals
    ADD COLUMN IF NOT EXISTS minimum_score integer,
    ADD COLUMN IF NOT EXISTS maximum_score integer;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'medals_score_range_pair'
          AND conrelid = 'public.medals'::regclass
    ) THEN
        ALTER TABLE public.medals
            ADD CONSTRAINT medals_score_range_pair
            CHECK ((minimum_score IS NULL) = (maximum_score IS NULL));
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'medals_score_range_valid'
          AND conrelid = 'public.medals'::regclass
    ) THEN
        ALTER TABLE public.medals
            ADD CONSTRAINT medals_score_range_valid
            CHECK (
                minimum_score IS NULL
                OR (
                    minimum_score >= 0
                    AND maximum_score >= minimum_score
                    AND maximum_score <= 1000
                )
            );
    END IF;
END;
$$;

UPDATE public.medals
SET
    minimum_score = CASE name
        WHEN 'Trash' THEN 0
        WHEN 'Meh' THEN 1
        WHEN 'Okay' THEN 92
        WHEN 'Good' THEN 183
        WHEN 'Nice' THEN 274
        WHEN 'Great' THEN 365
        WHEN 'Amazing' THEN 456
        WHEN 'Excellent' THEN 547
        WHEN 'Superb' THEN 638
        WHEN 'Impossible' THEN 729
        WHEN 'Unmatched' THEN 820
        WHEN 'Godly' THEN 911
    END,
    maximum_score = CASE name
        WHEN 'Trash' THEN 0
        WHEN 'Meh' THEN 91
        WHEN 'Okay' THEN 182
        WHEN 'Good' THEN 273
        WHEN 'Nice' THEN 364
        WHEN 'Great' THEN 455
        WHEN 'Amazing' THEN 546
        WHEN 'Excellent' THEN 637
        WHEN 'Superb' THEN 728
        WHEN 'Impossible' THEN 819
        WHEN 'Unmatched' THEN 910
        WHEN 'Godly' THEN 1000
    END,
    description = CASE name
        WHEN 'Trash' THEN 'Awarded to a score of 0'
        WHEN 'Meh' THEN 'Awarded to scores of 1-91'
        WHEN 'Okay' THEN 'Awarded to scores of 92-182'
        WHEN 'Good' THEN 'Awarded to scores of 183-273'
        WHEN 'Nice' THEN 'Awarded to scores of 274-364'
        WHEN 'Great' THEN 'Awarded to scores of 365-455'
        WHEN 'Amazing' THEN 'Awarded to scores of 456-546'
        WHEN 'Excellent' THEN 'Awarded to scores of 547-637'
        WHEN 'Superb' THEN 'Awarded to scores of 638-728'
        WHEN 'Impossible' THEN 'Awarded to scores of 729-819'
        WHEN 'Unmatched' THEN 'Awarded to scores of 820-910'
        WHEN 'Godly' THEN 'Awarded to scores of 911-1000'
    END
WHERE name IN (
    'Trash',
    'Meh',
    'Okay',
    'Good',
    'Nice',
    'Great',
    'Amazing',
    'Excellent',
    'Superb',
    'Impossible',
    'Unmatched',
    'Godly'
);

CREATE OR REPLACE FUNCTION public.submit_score_with_medals(
    p_auth_user_id text,
    p_score numeric
)
RETURNS TABLE (
    score_id integer,
    submission_date date,
    score integer,
    medal_id integer,
    medal_name varchar
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_user_id integer;
    v_score integer;
    v_score_id integer;
    v_submission_date date;
    v_matching_medal_count integer;
    v_medal_id integer;
    v_medal_name varchar;
BEGIN
    IF p_auth_user_id IS NULL OR LENGTH(TRIM(p_auth_user_id)) = 0 THEN
        RAISE EXCEPTION 'Authenticated user ID is required'
            USING ERRCODE = '22023';
    END IF;

    IF p_score IS NULL OR p_score < 0 OR p_score > 1000 THEN
        RAISE EXCEPTION 'Score must be between 0 and 1000'
            USING ERRCODE = '22023';
    END IF;

    v_score := ROUND(p_score)::integer;

    SELECT u.user_id
    INTO v_user_id
    FROM public.users AS u
    WHERE u.auth_user_id = p_auth_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No game profile found for this account'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT COUNT(*)::integer
    INTO v_matching_medal_count
    FROM public.medals AS m
    WHERE m.minimum_score IS NOT NULL
      AND v_score BETWEEN m.minimum_score AND m.maximum_score;

    IF v_matching_medal_count <> 1 THEN
        RAISE EXCEPTION
            'Expected exactly one medal range for score %, found %',
            v_score,
            v_matching_medal_count;
    END IF;

    SELECT m.medal_id, m.name
    INTO v_medal_id, v_medal_name
    FROM public.medals AS m
    WHERE m.minimum_score IS NOT NULL
      AND v_score BETWEEN m.minimum_score AND m.maximum_score;

    INSERT INTO public.scores AS inserted_score (
        user_id,
        score,
        submission_date
    )
    VALUES (v_user_id, v_score, CURRENT_DATE)
    RETURNING inserted_score.score_id, inserted_score.submission_date
    INTO v_score_id, v_submission_date;

    INSERT INTO public.score_medal_relations (score_id, medal_id)
    VALUES (v_score_id, v_medal_id);

    INSERT INTO public.user_medal_counts AS current_medal_count (
        user_id,
        medal_id,
        count
    )
    VALUES (v_user_id, v_medal_id, 1)
    ON CONFLICT ON CONSTRAINT user_medal_counts_pkey
    DO UPDATE SET count = current_medal_count.count + 1;

    RETURN QUERY
    SELECT
        v_score_id,
        v_submission_date,
        v_score,
        v_medal_id,
        v_medal_name;
END;
$$;

COMMIT;



COMMIT;