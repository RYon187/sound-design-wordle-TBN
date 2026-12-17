import express from 'express';
import cors from 'cors';
import pool from './db.js';
import { createRemoteJWKSet, jwtVerify } from "jose";

// run with 'npm start'
// link: http://localhost:3000/users

// server tech stack: react/ts -> nodejs -> express -> Render -> Neon (PostgreSQL)

// Ports:
// - Vite:     5173
// - Express:  3000
// - Postgres: 5432



// === [ NEON AUTH JWK VERIFICATION ] === //

const JWKS = createRemoteJWKSet(
  new URL(process.env.NEON_AUTH_JWKS_URL)
);

const AUTH_ISSUER = new URL(
  process.env.NEON_AUTH_BASE_URL
).origin;

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Authentication required",
    });
  }

  const token = authHeader.substring(7);

  try {
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: AUTH_ISSUER,
    });

    if (typeof payload.sub !== "string") {
      return res.status(401).json({
        error: "Invalid authentication token",
      });
    }

    req.authUserId = payload.sub;
    req.authEmail =
      typeof payload.email === "string" ? payload.email : null;

    next();
  } catch (error) {
    console.error("Authentication verification failed:", error.message);

    return res.status(401).json({
      error: "Invalid or expired authentication token",
    });
  }
}

// ==== [ SERVER PORT INIT ] ==== // 

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());         // cross-origin requests
app.use(express.json()); // permit express to accept json data

// endpoints. Result (res) is what is returned (res.send(), res.json(), res.status())
app.get('/', (req, res) => {
    res.send('Backend server is running');
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});

// Check whether an email or username can sign in
app.post('/auth/sign-in-lookup', async (req, res) => {
    try {
        const identifier = typeof req.body?.identifier === 'string'
            ? req.body.identifier.trim()
            : '';

        if (!identifier) {
            return res.status(400).json({
                error: 'Enter your email or username'
            });
        }

        const result = await pool.query(
            `SELECT email
             FROM public.users
             WHERE LOWER(email) = LOWER($1) OR username = $1
             LIMIT 1`,
            [identifier]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                code: 'ACCOUNT_NOT_FOUND',
                error: 'Email or username not recognized. Sign up instead.'
            });
        }

        res.json({ email: result.rows[0].email });
    } catch (error) {
        console.error('Error checking sign-in account:', error.message);
        res.status(500).json({
            error: 'Unable to check this account right now'
        });
    }
});

// Check email and username availability before sign-up
app.post('/auth/sign-up-check', async (req, res) => {
    try {
        const email = typeof req.body?.email === 'string'
            ? req.body.email.trim()
            : '';
        const username = typeof req.body?.username === 'string'
            ? req.body.username.trim()
            : '';

        if (!email || !email.includes('@')) {
            return res.status(400).json({
                error: 'Enter a valid email address'
            });
        }

        if (!username) {
            return res.status(400).json({
                error: 'A username is required to sign up'
            });
        }

        if (username.length > 15) {
            return res.status(400).json({
                error: 'Username must be 15 characters or fewer'
            });
        }

        const emailResult = await pool.query(
            `SELECT 1
             FROM public.users
             WHERE LOWER(email) = LOWER($1)
             LIMIT 1`,
            [email]
        );

        if (emailResult.rows.length > 0) {
            return res.status(409).json({
                code: 'EMAIL_EXISTS',
                error: 'This email is already registered. Sign in instead.'
            });
        }

        const usernameResult = await pool.query(
            `SELECT 1
             FROM public.users
             WHERE username = $1
             LIMIT 1`,
            [username]
        );

        if (usernameResult.rows.length > 0) {
            return res.status(409).json({
                code: 'USERNAME_TAKEN',
                error: 'That username is already taken'
            });
        }

        res.json({ available: true });
    } catch (error) {
        console.error('Error checking sign-up details:', error.message);
        res.status(500).json({
            error: 'Unable to check sign-up details right now'
        });
    }
});

// ==== [ USER QUERIES ] ==== //

// GET currently authenticated user's profile
app.get("/users/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT u.user_id, u.username, u.email,
              EXISTS (
                SELECT 1
                FROM public.admins a
                WHERE a.user_id = u.user_id
              ) AS is_admin
       FROM public.users u
       WHERE u.auth_user_id = $1`,
      [req.authUserId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "No game profile found for this account",
      });
    }

    const user = result.rows[0];

    res.json({
      id: user.user_id,
      username: user.username,
      email: user.email,
      isAdmin: user.is_admin,
    });
  } catch (error) {
    console.error("Error fetching authenticated user:", error);
    res.status(500).json({
      error: "Failed to fetch user profile",
    });
  }
});

// GET the authenticated user's settings and available themes
app.get('/users/me/settings', requireAuth, async (req, res) => {
    try {
        const userResult = await pool.query(
            'SELECT user_id FROM public.users WHERE auth_user_id = $1',
            [req.authUserId]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({
                error: 'No game profile found for this account'
            });
        }

        const userId = userResult.rows[0].user_id;
        const themesResult = await pool.query(
            `SELECT
                theme_id,
                name,
                background_color,
                background_color_secondary,
                primary_text,
                primary_text_link
             FROM public.themes
             ORDER BY theme_id`
        );

        if (themesResult.rows.length === 0) {
            return res.status(503).json({
                error: 'No themes have been configured'
            });
        }

        await pool.query(
            `INSERT INTO public.user_settings (user_id, theme_id)
             VALUES ($1, $2)
             ON CONFLICT (user_id) DO NOTHING`,
            [userId, themesResult.rows[0].theme_id]
        );

        const settingsResult = await pool.query(
            `SELECT
                user_settings.theme_id,
                themes.name AS current_theme,
                user_settings.email_opt_in,
                themes.background_color,
                themes.background_color_secondary,
                themes.primary_text,
                themes.primary_text_link
             FROM public.user_settings
             JOIN public.themes ON themes.theme_id = user_settings.theme_id
             WHERE user_settings.user_id = $1`,
            [userId]
        );

        if (settingsResult.rows.length === 0) {
            return res.status(500).json({
                error: 'Could not load current user settings'
            });
        }

        res.json({
            ...settingsResult.rows[0],
            themes: themesResult.rows
        });
    } catch (error) {
        console.error('Error fetching user settings:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve user settings'
        });
    }
});

// UPDATE the authenticated user's theme
app.put('/users/me/settings', requireAuth, async (req, res) => {
    try {
        const themeId = req.body?.theme_id;

        if (!Number.isInteger(themeId) || themeId <= 0) {
            return res.status(400).json({
                error: 'A valid theme ID is required'
            });
        }

        const userResult = await pool.query(
            'SELECT user_id FROM public.users WHERE auth_user_id = $1',
            [req.authUserId]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({
                error: 'No game profile found for this account'
            });
        }

        const themeResult = await pool.query(
            `SELECT
                theme_id,
                name,
                background_color,
                background_color_secondary,
                primary_text,
                primary_text_link
             FROM public.themes
             WHERE theme_id = $1`,
            [themeId]
        );

        if (themeResult.rows.length === 0) {
            return res.status(400).json({
                error: 'Selected theme does not exist'
            });
        }

        const userId = userResult.rows[0].user_id;
        const result = await pool.query(
            `INSERT INTO public.user_settings (user_id, theme_id)
             VALUES ($1, $2)
             ON CONFLICT (user_id) DO UPDATE
                SET theme_id = EXCLUDED.theme_id
             RETURNING theme_id`,
            [userId, themeId]
        );

        res.json({
            theme_id: result.rows[0].theme_id,
            current_theme: themeResult.rows[0].name,
            background_color: themeResult.rows[0].background_color,
            background_color_secondary: themeResult.rows[0].background_color_secondary,
            primary_text: themeResult.rows[0].primary_text,
            primary_text_link: themeResult.rows[0].primary_text_link
        });
    } catch (error) {
        console.error('Error updating user theme:', error.message);
        res.status(500).json({
            error: 'Failed to update user theme'
        });
    }
});

// CREATE (or retrieve) authenticated user's profile
app.post("/users/me", requireAuth, async (req, res) => {
  try {
    const { username } = req.body;

    if (!username || typeof username !== "string") {
      return res.status(400).json({
        error: "A username is required",
      });
    }

    if (!req.authEmail) {
      return res.status(400).json({
        error: "Your authenticated account does not have an email",
      });
    }

    const result = await pool.query(
      `SELECT * FROM public.create_user_profile($1, $2, $3)`,
      [req.authUserId, req.authEmail, username.trim()]
    );

    res.status(201).json({
      id: result.rows[0].user_id,
      username: result.rows[0].username,
      email: result.rows[0].email,
    });
  } catch (error) {
    console.error("Error creating user profile:", error.message);

    if (
      error.message.includes("already taken") ||
      error.message.includes("already exists")
    ) {
      return res.status(409).json({
        error: error.message,
      });
    }

    res.status(500).json({
      error: "Failed to create game profile",
    });
  }
});

// GET users 
app.get('/users', async (req, res) => {
    try {
        const result = await pool.query(
            'SELECT * FROM users ORDER BY user_id'
        );

        res.json(result.rows);

    } catch (error) {
        console.error('Error fetching users:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve users'
        });
    }
});

// GET the authenticated user's settings and available themes
app.get('/users/me/settings', requireAuth, async (req, res) => {
    try {
        const userResult = await pool.query(
            'SELECT user_id FROM public.users WHERE auth_user_id = $1',
            [req.authUserId]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({
                error: 'No game profile found for this account'
            });
        }

        const userId = userResult.rows[0].user_id;
        const themesResult = await pool.query(
            'SELECT theme_id, name FROM public.themes ORDER BY theme_id'
        );

        if (themesResult.rows.length === 0) {
            return res.status(503).json({
                error: 'No themes have been configured'
            });
        }

        await pool.query(
            `INSERT INTO public.user_settings (user_id, theme_id)
             VALUES ($1, $2)
             ON CONFLICT (user_id) DO NOTHING`,
            [userId, themesResult.rows[0].theme_id]
        );

        const settingsResult = await pool.query(
            `SELECT
                user_settings.theme_id,
                themes.name AS current_theme,
                user_settings.email_opt_in
             FROM public.user_settings
             JOIN public.themes ON themes.theme_id = user_settings.theme_id
             WHERE user_settings.user_id = $1`,
            [userId]
        );

        if (settingsResult.rows.length === 0) {
            return res.status(500).json({
                error: 'Could not load current user settings'
            });
        }

        res.json({
            ...settingsResult.rows[0],
            themes: themesResult.rows
        });
    } catch (error) {
        console.error('Error fetching user settings:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve user settings'
        });
    }
});

// UPDATE the authenticated user's theme
app.put('/users/me/settings', requireAuth, async (req, res) => {
    try {
        const themeId = req.body?.theme_id;

        if (!Number.isInteger(themeId) || themeId <= 0) {
            return res.status(400).json({
                error: 'A valid theme ID is required'
            });
        }

        const userResult = await pool.query(
            'SELECT user_id FROM public.users WHERE auth_user_id = $1',
            [req.authUserId]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({
                error: 'No game profile found for this account'
            });
        }

        const themeResult = await pool.query(
            'SELECT theme_id, name FROM public.themes WHERE theme_id = $1',
            [themeId]
        );

        if (themeResult.rows.length === 0) {
            return res.status(400).json({
                error: 'Selected theme does not exist'
            });
        }

        const userId = userResult.rows[0].user_id;
        const result = await pool.query(
            `INSERT INTO public.user_settings (user_id, theme_id)
             VALUES ($1, $2)
             ON CONFLICT (user_id) DO UPDATE
                SET theme_id = EXCLUDED.theme_id
             RETURNING theme_id`,
            [userId, themeId]
        );

        res.json({
            theme_id: result.rows[0].theme_id,
            current_theme: themeResult.rows[0].name
        });
    } catch (error) {
        console.error('Error updating user theme:', error.message);
        res.status(500).json({
            error: 'Failed to update user theme'
        });
    }
});

// GET public profile details
app.get('/users/:id/profile', async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid user ID'
            });
        }

        const result = await pool.query(
            `SELECT
                u.user_id,
                u.username,
                TO_CHAR(u.creation_date, 'YYYY/MM/DD') AS account_creation_date,
                COUNT(s.score_id)::int AS games_played,
                COALESCE(MAX(s.score), 0)::int AS top_score,
                TO_CHAR((
                    SELECT top_score.submission_date
                    FROM scores AS top_score
                    WHERE top_score.user_id = u.user_id
                    ORDER BY top_score.score DESC, top_score.submission_date ASC
                    LIMIT 1
                ), 'YYYY/MM/DD') AS top_score_date,
                COALESCE(SUM(s.score), 0)::float8 AS overall_score,
                COALESCE(AVG(s.score), 0)::float8 AS average_score,
                (
                    SELECT COALESCE(
                        json_agg(
                            json_build_object(
                                'name', top_medals.name,
                                'count', top_medals.medal_count,
                                'backgroundColor', top_medals.color
                            )
                            ORDER BY top_medals.medal_count DESC, top_medals.name ASC
                        ),
                        '[]'::json
                    )
                    FROM (
                        SELECT
                            medals.name,
                            medal_counts.count AS medal_count,
                            medals.color
                        FROM public.user_medal_counts AS medal_counts
                        JOIN public.medals AS medals
                            ON medals.medal_id = medal_counts.medal_id
                        WHERE medal_counts.user_id = u.user_id
                          AND medal_counts.count > 0
                        ORDER BY medal_counts.count DESC, medals.name ASC
                        LIMIT 3
                    ) AS top_medals
                ) AS medals
             FROM users AS u
             LEFT JOIN scores AS s ON s.user_id = u.user_id
             WHERE u.user_id = $1
             GROUP BY u.user_id, u.username, u.creation_date`,
            [id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        const profile = result.rows[0];
        res.json({
            user_id: profile.user_id,
            username: profile.username,
            medals: profile.medals,
            stats: {
                games_played: profile.games_played,
                top_score: profile.top_score,
                top_score_date: profile.top_score_date,
                overall_score: profile.overall_score,
                average_score: profile.average_score,
                account_creation_date: profile.account_creation_date
            }
        });
    } catch (error) {
        console.error('Error fetching profile:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve profile'
        });
    }
});

function getScheduledAudioContentType(audioData) {
    const header = audioData.toString('ascii', 0, 4);
    const waveFormat = audioData.toString('ascii', 8, 12);

    if (['RIFF', 'RF64', 'RIFX'].includes(header) && waveFormat === 'WAVE') {
        return 'audio/wav';
    }

    if (audioData.toString('ascii', 0, 3) === 'ID3') {
        return 'audio/mpeg';
    }

    if (
        audioData.length >= 4 &&
        audioData[0] === 0xff &&
        (audioData[1] & 0xe0) === 0xe0 &&
        ((audioData[1] >> 1) & 0x03) !== 0 &&
        ((audioData[1] >> 3) & 0x03) !== 0x01
    ) {
        return 'audio/mpeg';
    }

    return null;
}

// GET the audio scheduled for today, falling back to the latest earlier audio
app.get('/scheduled-audio', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT audio_data
             FROM public.scheduled_audio
             WHERE scheduled_date <= CURRENT_DATE
               AND audio_data IS NOT NULL
             ORDER BY scheduled_date DESC
             LIMIT 1`
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'No scheduled audio is available'
            });
        }

        const audioData = result.rows[0].audio_data;
        const contentType = getScheduledAudioContentType(audioData);
        if (!contentType) {
            return res.status(500).json({
                error: 'The scheduled audio is not a supported WAV or MP3 file'
            });
        }

        const extension = contentType === 'audio/mpeg' ? 'mp3' : 'wav';
        res.set({
            'Content-Type': contentType,
            'Content-Disposition': `inline; filename="scheduled-audio.${extension}"`,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff'
        });
        res.send(audioData);
    } catch (error) {
        console.error('Error fetching scheduled audio:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve scheduled audio'
        });
    }
});

// GET medal definitions used by the game UI
app.get('/medals', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                medal_id,
                name,
                description,
                color,
                minimum_score,
                maximum_score
             FROM public.medals
             ORDER BY minimum_score NULLS LAST, medal_id`
        );

        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching medals:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve medals'
        });
    }
});

// GET a user's most recent scores and their medals
app.get('/users/:id/score-history', async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid user ID'
            });
        }

        const result = await pool.query(
            `SELECT
                scores.score_id,
                TO_CHAR(scores.submission_date, 'YYYY-MM-DD') AS submission_date,
                scores.score,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'medal_id', medals.medal_id,
                            'name', medals.name
                        )
                        ORDER BY medals.name
                    ) FILTER (WHERE medals.medal_id IS NOT NULL),
                    '[]'::json
                ) AS medals
             FROM public.scores AS scores
             LEFT JOIN public.score_medal_relations AS score_medals
                ON score_medals.score_id = scores.score_id
             LEFT JOIN public.medals AS medals
                ON medals.medal_id = score_medals.medal_id
             WHERE scores.user_id = $1
             GROUP BY scores.score_id, scores.submission_date, scores.score
             ORDER BY scores.submission_date DESC, scores.score_id DESC
             LIMIT 10`,
            [id]
        );

        res.json(result.rows);
    } catch (error) {
        console.error('Error fetching score history:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve score history'
        });
    }
});

// GET users total score
app.get('/users/:id/total-score', async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid user ID'
            });
        }

        const result = await pool.query(
            'SELECT get_user_total_score($1) AS total_score',
            [id]
        );

        res.json({
            user_id: id,
            total_score: result.rows[0].total_score
        });

    } catch (error) {
        console.error('Error calculating total score:', error.message);
        res.status(500).json({
            error: 'Failed to calculate total score'
        });
    }
});

// Log in a user with an email
app.get('/users/login/:email', async (req, res) => {
    try {
        const email = String(req.params.email);

        if (!email || email.length <= 0 || !email.includes('@')) {
            return res.status(400).json({
                error: 'Invalid Email'
            });
        }

        const result = await pool.query(
            `SELECT user_id, username, email
            FROM users
            WHERE email = $1`,
            [email]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Email not found"
            });
        }

        res.json({
            user_id: result.rows[0].user_id,
            username: result.rows[0].username,
            email: result.rows[0].email
        });

    } catch (error) {
        console.error('Error logging in user:', error.message);
        res.status(500).json({
            error: 'Failed to log in user'
        });
    }
});

// POST to users (uses request (req))
app.post('/users', async (req, res) => {
    try {
        
        // req.body stores middleware JSON information sent by React
        const { username, email } = req.body;

        // validify (will improve later)
        if (!username || !email) {
            return res.status(400).json({
                error: 'Username and email are required'
            });
        }

        // $1, $2, ... = Placeholder variables defined at the end (To prevent SQL injection)
        const result = await pool.query(
            'INSERT INTO users (username, email) VALUES ($1, $2) RETURNING *',
            [username, email]
        );

        res.status(201).json(result.rows[0]);

    } catch (error) {
        console.error('Error inserting user:', error.message);
        res.status(500).json({
            error: 'Failed to insert user'
        });
    }
});

async function canManageUser(authUserId, targetUserId) {
    const result = await pool.query(
        `SELECT
            actor.user_id AS actor_user_id,
            (target.user_id IS NOT NULL) AS target_exists,
            (
                actor.user_id = target.user_id
                OR EXISTS (
                    SELECT 1
                    FROM public.admins a
                    WHERE a.user_id = actor.user_id
                )
            ) AS allowed
         FROM public.users actor
         LEFT JOIN public.users target
            ON target.user_id = $2
         WHERE actor.auth_user_id = $1`,
        [authUserId, targetUserId]
    );

    if (result.rows.length === 0) {
        return { allowed: false, actorExists: false, targetExists: false };
    }

    return {
        allowed: result.rows[0].allowed,
        actorExists: true,
        targetExists: result.rows[0].target_exists
    };
}

// Returns whether an account exists through email/username
app.post('/users/lookup', async (req, res) => {
    try {
        const { identifier } = req.body;

        if (!identifier || typeof identifier !== 'string') {
            return res.status(400).json({
                error: 'Email or username is required'
            });
        }

        const result = await pool.query(
            `SELECT email
             FROM public.users
             WHERE LOWER(email) = LOWER($1)
                OR LOWER(username) = LOWER($1)
             LIMIT 1`,
            [identifier.trim()]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'Account not found'
            });
        }

        res.json({
            email: result.rows[0].email
        });

    } catch (error) {
        console.error('Error looking up account:', error.message);
        res.status(500).json({
            error: 'Failed to look up account'
        });
    }
});

// Given an email & username, returns whether the email exists and the username is taken 
app.post('/users/check-signup', async (req, res) => {
    try {
        const { email, username } = req.body;

        if (!email || typeof email !== 'string') {
            return res.status(400).json({
                error: 'Email is required'
            });
        }

        if (!username || typeof username !== 'string' || !username.trim()) {
            return res.status(400).json({
                error: 'Username is required'
            });
        }

        if (username.trim().length > 15) {
            return res.status(400).json({
                error: 'Username must be 15 characters or fewer'
            });
        }

        const result = await pool.query(
            `SELECT
                EXISTS (
                    SELECT 1 FROM public.users
                    WHERE LOWER(email) = LOWER($1)
                ) AS email_exists,
                EXISTS (
                    SELECT 1 FROM public.users
                    WHERE LOWER(username) = LOWER($2)
                ) AS username_taken`,
            [email.trim(), username.trim()]
        );

        res.json(result.rows[0]);

    } catch (error) {
        console.error('Error checking signup:', error.message);
        res.status(500).json({
            error: 'Failed to check signup information'
        });
    }
});

// DELETE from users
app.delete('/users/:id', requireAuth, async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        const permission = await canManageUser(req.authUserId, id);

        if (!permission.actorExists) {
            return res.status(404).json({
                error: 'Your game profile was not found'
            });
        }

        if (!permission.targetExists) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        if (!permission.allowed) {
            return res.status(403).json({
                error: 'You do not have permission to delete this user'
            });
        }

        const result = await pool.query(
            `DELETE FROM public.users
             WHERE user_id = $1
             RETURNING user_id, username, email`,
            [id]
        );

        res.json({
            message: 'User deleted successfully',
            deletedUser: result.rows[0]
        });

    } catch (error) {
        console.error('Error deleting user:', error.message);

        res.status(500).json({
            error: 'Failed to delete user'
        });
    }
});

// PUT to update an existing user's username
app.put('/users/:id', requireAuth, async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { username } = req.body;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }

        if (typeof username !== 'string' || !username.trim()) {
            return res.status(400).json({
                error: 'Username is required'
            });
        }

        if (username.trim().length > 15) {
            return res.status(400).json({
                error: 'Username must be 15 characters or fewer'
            });
        }

        const permission = await canManageUser(req.authUserId, id);

        if (!permission.actorExists) {
            return res.status(404).json({
                error: 'Your game profile was not found'
            });
        }

        if (!permission.targetExists) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        if (!permission.allowed) {
            return res.status(403).json({
                error: 'You do not have permission to update this user'
            });
        }

        const result = await pool.query(
            `UPDATE public.users
             SET username = $1
             WHERE user_id = $2
             RETURNING user_id, username, email`,
            [username.trim(), id]
        );

        res.json({
            message: 'User updated successfully',
            updatedUser: result.rows[0]
        });

    } catch (error) {
        console.error('Error updating user:', error.message);

        if (error.code === '23505') {
            return res.status(409).json({
                error: 'That username is already taken'
            });
        }

        res.status(500).json({
            error: 'Failed to update user'
        });
    }
});


// ==== [ SCORE QUERIES ] ==== //

// get total user score and number of submissions
app.get('/scores', async (req, res) => {
    try {
        const result = await pool.query(
            `
            SELECT 
                users.user_id, 
                username, 
                SUM(scores.score) AS total_score,
                COUNT(scores.score_id) AS num_submissions 
            FROM users
            JOIN scores ON scores.user_id = users.user_id
            GROUP BY users.user_id
            ORDER BY total_score DESC
            LIMIT 50
            `
        );

        res.json(result.rows);

    } catch (error) {
        console.error('Error fetching total user scores:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve total user scores'
        });
    }
});

// get today's scores
app.get('/scores/today', async (req, res) => {
    try {
        const result = await pool.query(
            `
            SELECT 
                users.user_id, 
                username, 
                scores.score
            FROM scores
            JOIN users ON users.user_id = scores.user_id
            WHERE submission_date = CURRENT_DATE
            ORDER BY score DESC
            LIMIT 50
            `
        );

        res.json(result.rows);

    } catch (error) {
        console.error('Error fetching today\'s user scores:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve today\'s user scores'
        });
    }
});

// get score stats for a date
app.get('/scores/today/stats', async (req, res) => {
    const date = req.query.date;

    if (
        typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        Number.isNaN(Date.parse(`${date}T00:00:00.000Z`)) ||
        new Date(`${date}T00:00:00.000Z`).toISOString().slice(0, 10) !== date
    ) {
        return res.status(400).json({
            error: 'A valid date in YYYY-MM-DD format is required'
        });
    }

    try {
        const result = await pool.query(
            'SELECT * FROM public.get_day_stats($1::date)',
            [date]
        );

        res.json(result.rows[0]);

    } catch (error) {
        console.error('Error fetching score stats:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve score stats'
        });
    }
});

// GET all-time totals and score counts for the LAST 10 days
app.get('/scores/all-time/stats', async (req, res) => {
    try {
        const results = await Promise.allSettled([
            pool.query(
                'SELECT COUNT(*)::text AS total_scores FROM public.scores'
            ),
            pool.query(
                'SELECT COUNT(*)::text AS total_users FROM public.users'
            ),
            pool.query(`
                SELECT COALESCE(CURRENT_DATE - MIN(submission_date) + 1, 0) AS total_days
                FROM public.scores
            `),
            pool.query(`
                SELECT
                    to_char(date_series.calendar_date::date, 'YYYY-MM-DD') AS date,
                    COUNT(scores.score_id)::integer AS scores
                FROM generate_series(
                    (CURRENT_DATE - 9)::timestamp,
                    CURRENT_DATE::timestamp,
                    INTERVAL '1 day'
                ) AS date_series(calendar_date)
                LEFT JOIN public.scores AS scores
                    ON scores.submission_date = date_series.calendar_date::date
                GROUP BY date_series.calendar_date
                ORDER BY date_series.calendar_date
            `)
        ]);

        const getMetric = (result, label, column) => {
            if (result.status === 'rejected') {
                console.error(`Error fetching ${label}:`, result.reason);
                return null;
            }

            return result.value.rows[0]?.[column] ?? null;
        };

        const dailyScoresResult = results[3];
        let scoresByDay = null;

        if (dailyScoresResult.status === 'fulfilled') {
            scoresByDay = dailyScoresResult.value.rows;
        } else {
            console.error('Error fetching daily score counts:', dailyScoresResult.reason);
        }

        res.json({
            total_scores: getMetric(results[0], 'total score count', 'total_scores'),
            total_users: getMetric(results[1], 'user count', 'total_users'),
            total_days: getMetric(results[2], 'game duration', 'total_days'),
            scores_by_day: scoresByDay
        });
    } catch (error) {
        console.error('Error fetching all-time score stats:', error.message);
        res.status(500).json({
            error: 'Failed to retrieve all-time score stats'
        });
    }
});

// GET the authenticated user's score for today
app.get('/scores/today/me', requireAuth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
                scores.score_id,
                TO_CHAR(scores.submission_date, 'YYYY-MM-DD') AS submission_date,
                scores.score,
                COALESCE(
                    json_agg(
                        json_build_object('medal_id', medals.medal_id)
                        ORDER BY medals.name
                    ) FILTER (WHERE medals.medal_id IS NOT NULL),
                    '[]'::json
                ) AS medals
             FROM public.users AS users
             JOIN public.scores AS scores
                ON scores.user_id = users.user_id
             LEFT JOIN public.score_medal_relations AS score_medals
                ON score_medals.score_id = scores.score_id
             LEFT JOIN public.medals AS medals
                ON medals.medal_id = score_medals.medal_id
             WHERE users.auth_user_id = $1
               AND scores.submission_date = CURRENT_DATE
             GROUP BY scores.score_id, scores.submission_date, scores.score`,
            [req.authUserId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                error: 'No score has been submitted today'
            });
        }

        res.json(result.rows[0]);
    } catch (error) {
        console.error("Error fetching today's score:", error.message);
        res.status(500).json({
            error: "Failed to retrieve today's score"
        });
    }
});

// POST a score and save the medal it earns
app.post('/scores', requireAuth, async (req, res) => {
    try {
        const score = req.body?.score;

        if (
            typeof score !== 'number' ||
            !Number.isFinite(score) ||
            score < 0 ||
            score > 1000
        ) {
            return res.status(400).json({
                error: 'Score must be a number between 0 and 1000'
            });
        }

        const result = await pool.query(
            'SELECT * FROM public.submit_score_with_medals($1, $2)',
            [req.authUserId, score]
        );

        if (result.rows.length === 0) {
            throw new Error('Score submission function returned no result');
        }

        const submission = result.rows[0];
        res.status(201).json({
            score_id: submission.score_id,
            submission_date: submission.submission_date,
            score: submission.score,
            medals: [{ medal_id: submission.medal_id }]
        });
    } catch (error) {
        console.error('Error inserting score:', error.message);

        if (error.code === '23505') {
            return res.status(409).json({
                error: 'A score has already been submitted today'
            });
        }

        if (error.code === '22023') {
            return res.status(400).json({
                error: error.message
            });
        }

        if (error.code === 'P0002') {
            return res.status(404).json({
                error: error.message
            });
        }

        if (error.code === '42702') {
            return res.status(500).json({
                error: 'The database score function is outdated. Run submit-score-with-medals-fix.sql.'
            });
        }

        res.status(500).json({
            error: 'Failed to insert score'
        });
    }
});
