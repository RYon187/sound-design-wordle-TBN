import { useEffect, useState } from 'react';
import type { FormEvent, ChangeEvent } from 'react';
import { useAuth } from '../auth_context';
import { authClient } from "../auth";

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
        <div>
            <section>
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
            </section>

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
    );
}

function Dev() {
  return (
    <main>  
      <p>Dev Stuff</p>
      <Users />
    </main>
  );
}

export default Dev;