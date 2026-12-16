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


// ==== [ USER QUERIES ] ==== //

// GET currently authenticated user's profile
app.get("/users/me", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT user_id, username, email
       FROM public.users
       WHERE auth_user_id = $1`,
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
    });
  } catch (error) {
    console.error("Error fetching authenticated user:", error);
    res.status(500).json({
      error: "Failed to fetch user profile",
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
                COALESCE(AVG(s.score), 0)::float8 AS average_score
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

// POST a score

app.post('/scores', requireAuth, async (req, res) => {
    try {
        const { score } = req.body;

        // Validate score
        if (!Number.isInteger(score) || score < 0) {
            return res.status(400).json({
                error: 'Score must be a non-negative integer'
            });
        }

        // Find the game profile belonging to the authenticated Neon user
        const userResult = await pool.query(
            'SELECT user_id FROM public.users WHERE auth_user_id = $1',
            [req.authUserId]
        );

        if (userResult.rows.length === 0) {
            return res.status(404).json({
                error: 'No game profile found for this account'
            });
        }

        const user_id = userResult.rows[0].user_id;

        // Insert score using the verified user's database ID
        const result = await pool.query(
            'INSERT INTO scores (user_id, score) VALUES ($1, $2) RETURNING *',
            [user_id, score]
        );

        res.status(201).json(result.rows[0]);

    } catch (error) {
        console.error('Error inserting score:', error.message);
        res.status(500).json({
            error: 'Failed to insert score'
        });
    }
});
