import { useEffect, useState } from 'react';
import type { FormEvent, ChangeEvent } from 'react';
import { useAuth } from '../auth_context';
import { authClient } from "../auth";
import { WigglyText } from '../wiggly_text';

import '../style.css'

// Define the structure of a user returned by PostgreSQL
interface User {
    user_id: number;
    username: string;
    email: string;
    created_at: string;
}

interface DailyScoreStats {
    submitted_scores: string;
    average_score: string | null;
    highest_score: number | null;
}

interface DailyScoreCount {
    date: string;
    scores: number;
}

interface AllTimeStats {
    total_scores: string | null;
    total_users: string | null;
    total_days: number | null;
    scores_by_day: DailyScoreCount[] | null;
}

function AllTimeStatsPanel() {
    const [stats, setStats] = useState<AllTimeStats>({
        total_scores: null,
        total_users: null,
        total_days: null,
        scores_by_day: null
    });
    const [errorMessage, setErrorMessage] = useState<string>('');
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const controller = new AbortController();

        async function fetchAllTimeStats() {
            try {
                const response = await fetch(
                    `${import.meta.env.VITE_API_URL}/scores/all-time/stats`,
                    { signal: controller.signal }
                );

                if (!response.ok) {
                    throw new Error('Failed to fetch all-time stats');
                }

                const data: AllTimeStats = await response.json();
                setStats(data);
            } catch (error) {
                if (!controller.signal.aborted) {
                    console.error('Error fetching all-time stats:', error);
                    setErrorMessage('All-time stats could not be loaded; showing unavailable values.');
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoading(false);
                }
            }
        }

        fetchAllTimeStats();
        return () => controller.abort();
    }, []);

    const chartWidth = 900;
    const chartHeight = 380;
    const chartPadding = { top: 24, right: 24, bottom: 72, left: 72 };
    const plotWidth = chartWidth - chartPadding.left - chartPadding.right;
    const plotHeight = chartHeight - chartPadding.top - chartPadding.bottom;
    const dailyCounts = stats.scores_by_day ?? [];
    const maxScore = Math.max(0, ...dailyCounts.map(day => day.scores));
    const tickStep = Math.max(1, Math.ceil(maxScore / 4));
    const yMaximum = tickStep * 4;
    const xPosition = (index: number) =>
        chartPadding.left + index * plotWidth / Math.max(dailyCounts.length - 1, 1);
    const yPosition = (score: number) =>
        chartPadding.top + plotHeight - score / yMaximum * plotHeight;
    const chartPoints = dailyCounts
        .map((day, index) => `${xPosition(index)},${yPosition(day.scores)}`)
        .join(' ');

    return (
        <section className="dev-all-time-panel">
            <h2>All-Time Stats</h2>
            {isLoading && <p aria-live="polite">Loading all-time stats...</p>}
            {errorMessage && <p role="alert">{errorMessage}</p>}

            <table className="dev-totals">
                <thead>
                    <tr>
                        <th scope="col">Total scores</th>
                        <th scope="col">Total users</th>
                        <th scope="col">Total days</th>
                    </tr>
                </thead>
                <tbody>
                    <tr>
                        <td>{stats.total_scores ?? 'N/A'}</td>
                        <td>{stats.total_users ?? 'N/A'}</td>
                        <td>{stats.total_days ?? 'N/A'}</td>
                    </tr>
                </tbody>
            </table>

            {stats.scores_by_day && (
                <div className="dev-chart-scroll">
                    <svg
                        className="dev-score-chart"
                        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                        role="img"
                        aria-labelledby="all-time-chart-title"
                    >
                        <title id="all-time-chart-title">
                            Number of scores submitted over the last 10 days
                        </title>

                        {Array.from({ length: 5 }, (_, index) => {
                            const tickValue = tickStep * index;
                            const y = yPosition(tickValue);

                            return (
                                <g key={tickValue}>
                                    <line
                                        className="dev-chart-gridline"
                                        x1={chartPadding.left}
                                        x2={chartWidth - chartPadding.right}
                                        y1={y}
                                        y2={y}
                                    />
                                    <text
                                        className="dev-chart-label"
                                        x={chartPadding.left - 12}
                                        y={y + 4}
                                        textAnchor="end"
                                    >
                                        {tickValue}
                                    </text>
                                </g>
                            );
                        })}

                        <line
                            className="dev-chart-axis"
                            x1={chartPadding.left}
                            x2={chartPadding.left}
                            y1={chartPadding.top}
                            y2={chartHeight - chartPadding.bottom}
                        />
                        <line
                            className="dev-chart-axis"
                            x1={chartPadding.left}
                            x2={chartWidth - chartPadding.right}
                            y1={chartHeight - chartPadding.bottom}
                            y2={chartHeight - chartPadding.bottom}
                        />

                        {dailyCounts.map((day, index) => (
                            <text
                                className="dev-chart-label"
                                key={day.date}
                                x={xPosition(index)}
                                y={chartHeight - chartPadding.bottom + 24}
                                textAnchor="middle"
                            >
                                {day.date.slice(5)}
                            </text>
                        ))}

                        <polyline
                            className="dev-chart-line"
                            points={chartPoints}
                        />

                        {dailyCounts.map((day, index) => (
                            <circle
                                className="dev-chart-point"
                                key={`${day.date}-point`}
                                cx={xPosition(index)}
                                cy={yPosition(day.scores)}
                                r="5"
                            >
                                <title>{`${day.date}: ${day.scores} scores`}</title>
                            </circle>
                        ))}

                        <text
                            className="dev-chart-axis-label"
                            x={chartPadding.left + plotWidth / 2}
                            y={chartHeight - 14}
                            textAnchor="middle"
                        >
                            Date
                        </text>
                        <text
                            className="dev-chart-axis-label"
                            transform={`translate(20 ${chartPadding.top + plotHeight / 2}) rotate(-90)`}
                            textAnchor="middle"
                        >
                            Scores submitted
                        </text>
                    </svg>
                </div>
            )}
        </section>
    );
}

function Users() {
    const [users, setUsers] = useState<User[]>([]);

    const [username, setUsername] = useState<string>('');
    const [email, setEmail] = useState<string>('');
    const [statsDate, setStatsDate] = useState<string>('');
    const [dailyStats, setDailyStats] = useState<DailyScoreStats | null>(null);
    const [statsError, setStatsError] = useState<string>('');

    const [editingId, setEditingId] = useState<number | null>(null);
    const [editedUsername, setEditedUsername] = useState<string>('');   

    const [errorMessage, setErrorMessage] = useState<string>('');

    // Retrieve users from the database
    useEffect(() => {
        async function fetchUsers() {
            try {
                const response = await fetch(
                    `${import.meta.env.VITE_API_URL}/users`
                );

                if (!response.ok) {
                    throw new Error('Failed to fetch users');
                }

                const data: User[] = await response.json();
                setUsers(data);

            } catch (error) {
                console.error('Error fetching users:', error);
            }
        }

        fetchUsers();
    }, []);

    async function handleStatsSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setStatsError('');
        setDailyStats(null);

        try {
            const response = await fetch(
                `${import.meta.env.VITE_API_URL}/scores/today/stats?date=${encodeURIComponent(statsDate)}`
            );

            if (!response.ok) {
                throw new Error('Failed to fetch score stats');
            }

            const data: DailyScoreStats = await response.json();
            setDailyStats(data);
        } catch (error) {
            setStatsError(
                error instanceof Error ? error.message : 'Failed to fetch score stats'
            );
        }
    }

    // get a users total score
    async function fetchTotalScore(userId: number) {
        try {
            const response = await fetch(
                `${import.meta.env.VITE_API_URL}/users/${userId}/total-score`
            );

            if (!response.ok) {
                throw new Error('Failed to fetch total score');
            }

            const data = await response.json();

            console.log('Total score:', data.total_score);

        } catch (error) {
            console.error(error);
        }
    }

    // Submit a new user
    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        setErrorMessage('');

        try {
            console.log('Submitting user:', username, email);

            const response = await fetch(`${import.meta.env.VITE_API_URL}/users`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ username, email })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to add user');
            }

            console.log('User successfully added:', data);

            setUsers(prevUsers => [...prevUsers, data]);
            setUsername('');
            setEmail('');

        } catch (error) {
            console.error('Error adding user:', error);

            setErrorMessage(
                error instanceof Error ? error.message : 'An unknown error occurred'
            );
        }
    }

    // deletion
    async function handleDelete(id: number) {
        
        try {
              const sessionResult = await authClient.getSession();
              const token = sessionResult.data?.session?.token;

              if (!token) {
                  throw new Error('Your session has expired. Please sign in again.');
              }

              const response = await fetch(
                  `${import.meta.env.VITE_API_URL}/users/${id}`,
                  {
                      method: 'DELETE',
                      headers: {
                          'Authorization': `Bearer ${token}`,
                      },
                  }
              );

            if (!response.ok) {
                throw new Error('Failed to delete user');
            }

            setUsers(prevUsers =>
                prevUsers.filter(user => user.user_id !== id)
            );

        } catch (error) {
            console.error('Error deleting user:', error);
        }
    }

    // update a user
    async function handleUpdate(id: number) {
        try {
            const sessionResult = await authClient.getSession();
            const token = sessionResult.data?.session?.token;

            if (!token) {
                throw new Error('Your session has expired. Please sign in again.');
            }

            const response = await fetch(
                `${import.meta.env.VITE_API_URL}/users/${id}`,
                {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        username: editedUsername
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || 'Failed to update user');
            }

            // Replace the old user with the updated user
            setUsers(prevUsers =>
                prevUsers.map(user =>
                    user.user_id === id ? data.updatedUser : user
                )
            );

            // Exit editing mode
            setEditingId(null);
            setEditedUsername('');

        } catch (error) {
            console.error('Error updating user:', error);
        }
    }

    return (
        <div className = "dev-page">
            <div className="dev-lookup-grid">
                <div className="dev-lookup-panel">
                    <h2>Score Stats by Date</h2>
                    <form onSubmit={handleStatsSubmit}>
                        <label htmlFor="stats-date">Date</label>
                        <input
                            id="stats-date"
                            type="date"
                            value={statsDate}
                            onChange={(event: ChangeEvent<HTMLInputElement>) =>
                                setStatsDate(event.target.value)
                            }
                            required
                        />
                        <button type="submit">Get Stats</button>
                    </form>

                    {statsError && <p role="alert">{statsError}</p>}

                    {dailyStats && (
                        <div aria-live="polite">
                            <p>Submitted scores: {dailyStats.submitted_scores}</p>
                            <p>Average score: {dailyStats.average_score ?? 'N/A'}</p>
                            <p>Highest score: {dailyStats.highest_score ?? 'N/A'}</p>
                        </div>
                    )}
                </div>

                <div className="dev-lookup-panel">
                    <h1>Users</h1>

                    {/* User creation form */}
                    <form onSubmit={handleSubmit}>
                        <input
                            type="text"
                            placeholder="Username"
                            value={username}
                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                setUsername(e.target.value)
                            }
                            required
                        />

                        <input
                            type="email"
                            placeholder="Email"
                            value={email}
                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                setEmail(e.target.value)
                            }
                            required
                        />

                        <button type="submit">
                            Add User
                        </button>

                        {errorMessage && <p style={{ color: 'red' }}>{errorMessage}</p>}
                    </form>

                    {/* Display users */}
                    {users.map(user => (
                        <div className="user-row" key={user.user_id}>
                            {editingId === user.user_id ? (
                                <>
                                    <input
                                        type="text"
                                        value={editedUsername}
                                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                            setEditedUsername(e.target.value)
                                        }
                                    />

                                    <span>--</span>
                                    <span>{user.email}</span>
                                    <button type="button" onClick={() => handleUpdate(user.user_id)}>
                                        Save
                                    </button>

                                    <button type="button" onClick={() => {
                                        setEditingId(null);
                                        setEditedUsername('');
                                    }}>
                                        Cancel
                                    </button>
                                </>
                            ) : (
                                <>
                                    <span>{user.username}</span>
                                    <span>--</span>
                                    <span>{user.email}</span>

                                    <button type="button" onClick={() => {
                                        setEditingId(user.user_id);
                                        setEditedUsername(user.username);
                                    }}>
                                        EDIT
                                    </button>

                                    <button type="button" onClick={() => handleDelete(user.user_id)}>
                                        DELETE
                                    </button>
                                </>
                            )}
                        </div>
                    ))}
                </div>
            </div>
            <AllTimeStatsPanel />
        </div>
    );
}

function Dev() {
  return (
    <main className="dev-main">
      <WigglyText text="DEV PAGE" offset={0} />
      <Users />
    </main>
  );
}

export default Dev;