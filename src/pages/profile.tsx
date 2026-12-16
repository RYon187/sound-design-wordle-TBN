import { useEffect, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth_context';
import { authClient } from '../auth';
import { applyTheme } from '../theme';
import type { ThemeColors } from '../theme';
import { WigglyText } from '../wiggly_text';

interface ProfileInfo {
  user_id: number;
  username: string;
  medals?: MedalInfo[];
  stats?: ProfileStats;
}

interface ProfileStats {
  games_played: number;
  top_score: number;
  top_score_date: string | null;
  overall_score: number;
  average_score: number;
  account_creation_date: string;
}

interface MedalInfo {
  name: string;
  count: number;
  backgroundColor: string;
}

interface ScoreHistoryMedal {
  medal_id: number;
  name: string;
}

interface ScoreHistoryItem {
  score_id: number;
  submission_date: string;
  score: number;
  medals: ScoreHistoryMedal[];
}

interface ThemeOption extends ThemeColors {
  theme_id: number;
  name: string;
}

interface UserSettings extends ThemeColors {
  theme_id: number;
  current_theme: string;
  email_opt_in: boolean;
  themes: ThemeOption[];
}

function MedalsDisplay({ medals }: { medals?: MedalInfo[] }) {
  if (!medals) {
    return (
      <section className="medals-panel" aria-label="Medals">
        <p>Medals are currently unavailable.</p>
      </section>
    );
  }

  if (medals.length === 0) {
    return (
      <section className="medals-panel" aria-label="Medals">
        <p>No medals earned yet.</p>
      </section>
    );
  }

  return (
    <section className="medals-panel" aria-label="Medals">
      {medals.slice(0, 3).map((medal) => (
        <div
          className="medal-item"
          key={medal.name}
          style={{ backgroundColor: medal.backgroundColor }}
        >
          {medal.name}
          <MedalCount count={medal.count} />
        </div>
      ))}
    </section>
  );
}

function MedalCount({ count }: { count: number }) {
  return <span className="medal-count">x{count}</span>;
}

function StatsPanel({ stats }: { stats?: ProfileStats }) {
  if (
    !stats ||
    !Number.isFinite(stats.games_played) ||
    !Number.isFinite(stats.top_score) ||
    !Number.isFinite(stats.overall_score) ||
    !Number.isFinite(stats.average_score) ||
    typeof stats.account_creation_date !== 'string' ||
    (stats.top_score_date !== null && typeof stats.top_score_date !== 'string')
  ) {
    return (
      <section className="stats-panel" aria-label="Player statistics">
        <h2>Player Statistics</h2>
        <p>Statistics are currently unavailable.</p>
      </section>
    );
  }

  return (
    <section className="stats-panel" aria-label="Player statistics">
      <h2>Player Statistics</h2>
      <div className="stats-grid">
        <StatCard label="Games played" value={stats.games_played.toLocaleString()} />
        <StatCard
          label="Top score"
          value={stats.top_score.toLocaleString()}
          detail={stats.top_score_date ? `Date: ${stats.top_score_date}` : 'No scores yet'}
        />
        <StatCard label="Overall score" value={stats.overall_score.toLocaleString()} />
        <StatCard label="Average score" value={stats.average_score.toFixed(2)} />
        <StatCard label="Account creation date" value={stats.account_creation_date} />
      </div>
    </section>
  );
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <article className="stat-card">
      <span className="stat-label">{label}</span>
      <strong className="stat-value">{value}</strong>
      {detail && <span className="stat-detail">{detail}</span>}
    </article>
  );
}

function ScoreHistoryPanel({ userId }: { userId: number }) {
  const [scores, setScores] = useState<ScoreHistoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchScoreHistory() {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL}/users/${userId}/score-history`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error('Failed to load score history');
        }

        const data: ScoreHistoryItem[] = await response.json();
        setScores(data);
      } catch (fetchError) {
        if (!controller.signal.aborted) {
          setError(
            fetchError instanceof Error ? fetchError.message : 'Failed to load score history'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void fetchScoreHistory();
    return () => controller.abort();
  }, [userId]);

  return (
    <section className="score-history-panel" aria-label="Score history">
      <h2>Score History</h2>
      {isLoading && <p aria-live="polite">Loading score history...</p>}
      {error && <p role="alert">{error}</p>}
      {scores?.length === 0 && <p>No scores submitted yet.</p>}

      {scores && scores.length > 0 && (
        <div className="score-history-list">
          {scores.map((score, index) => (
            <article
              className="leaderboard-card score-history-card"
              key={score.score_id}
              style={{ animationDelay: `${index * 0.1}s` }}
            >
              <time className="score-history-date" dateTime={score.submission_date}>
                {score.submission_date}
              </time>
              <strong className="leaderboard-score score-history-value">
                {score.score.toLocaleString()}
              </strong>
              <div className="score-history-medals" aria-label="Medals earned">
                {score.medals.map((medal) => (
                  <span className="score-history-medal" key={medal.medal_id}>
                    {medal.name}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

async function getSettingsAuthToken() {
  const sessionResult = await authClient.getSession();
  const token = sessionResult.data?.session?.token;

  if (!token) {
    throw new Error('Your session has expired. Please sign in again.');
  }

  return token;
}

function SettingsPanel({
  onLogout,
  onDeleteAccount,
}: {
  onLogout: () => Promise<void>;
  onDeleteAccount: () => void;
}) {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [selectedThemeId, setSelectedThemeId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function fetchSettings() {
      try {
        const token = await getSettingsAuthToken();
        const response = await fetch(`${import.meta.env.VITE_API_URL}/users/me/settings`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error('Failed to load settings');
        }

        const data: UserSettings = await response.json();
        applyTheme(data);
        setSettings(data);
        setSelectedThemeId(data.theme_id);
      } catch (fetchError) {
        if (!controller.signal.aborted) {
          setError(
            fetchError instanceof Error ? fetchError.message : 'Failed to load settings'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void fetchSettings();
    return () => controller.abort();
  }, []);

  async function handleThemeChange(event: ChangeEvent<HTMLSelectElement>) {
    const themeId = Number(event.target.value);
    const selectedTheme = settings?.themes.find((theme) => theme.theme_id === themeId);

    if (!selectedTheme) {
      setError('Selected theme is unavailable.');
      return;
    }

    setSelectedThemeId(themeId);
    setError(null);
    setSaveMessage(null);
    setIsSaving(true);

    try {
      applyTheme(selectedTheme);
      const token = await getSettingsAuthToken();
      const response = await fetch(`${import.meta.env.VITE_API_URL}/users/me/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ theme_id: themeId }),
      });

      if (!response.ok) {
        throw new Error('Failed to save theme');
      }

      const updatedSettings: Pick<UserSettings, 'theme_id' | 'current_theme'> & ThemeColors =
        await response.json();
      applyTheme(updatedSettings);
      setSettings((current) => current
        ? { ...current, ...updatedSettings }
        : current);
      setSelectedThemeId(updatedSettings.theme_id);
      setSaveMessage('Theme saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Failed to save theme');
      setSelectedThemeId(settings?.theme_id ?? null);
      if (settings) {
        applyTheme(settings);
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="profile-settings-panel" aria-label="Settings">
      <h2>Settings</h2>
      {isLoading && <p aria-live="polite">Loading settings...</p>}
      {error && <p role="alert">{error}</p>}

      {settings && (
        <>
          <div className="profile-settings-field">
            <label htmlFor="profile-theme">Theme</label>
            <select
              id="profile-theme"
              value={selectedThemeId ?? settings.theme_id}
              onChange={handleThemeChange}
              disabled={isSaving}
            >
              {settings.themes.map((theme) => (
                <option key={theme.theme_id} value={theme.theme_id}>
                  {theme.name}
                </option>
              ))}
            </select>
            <p className="profile-settings-current-theme">
              Current theme: <strong>{settings.current_theme}</strong>
            </p>
            {isSaving && <p aria-live="polite">Saving theme...</p>}
            {saveMessage && <p aria-live="polite">{saveMessage}</p>}
          </div>

          <label className="profile-settings-checkbox" htmlFor="email-opt-in">
            <input
              id="email-opt-in"
              type="checkbox"
              checked={settings.email_opt_in}
              disabled
              readOnly
            />
            Opt-in to email notifications
          </label>
        </>
      )}

      <div className="profile-settings-actions">
        <button
          className="profile-logout-button"
          type="button"
          onClick={onLogout}
        >
          Log Out
        </button>
        <button
          className="delete-account-button"
          type="button"
          onClick={onDeleteAccount}
        >
          Delete Account
        </button>
      </div>
    </section>
  );
}

function Profile() {
  const { id } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const profileId = id === undefined ? user?.id : Number(id);

  const handleDeleteAccount = () => {
    const confirmed = window.confirm(
      'Are you sure you want to delete your account? This action cannot be undone.'
    );

    if (!confirmed) return;

    // Add the account deletion request here.
  };

  const [result, setResult] = useState<{
    profileId: number;
    profile?: ProfileInfo;
    error?: string;
  } | null>(null);
  
  // if the currently authenticated user_id is equal to the profile user_id, then you own the profile
  const isOwnProfile = profileId !== undefined && profileId === user?.id;

  useEffect(() => {
    if (profileId === undefined || !Number.isInteger(profileId) || profileId <= 0) return;

    const currentProfileId = profileId;
    let active = true;

    async function fetchProfile() {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/users/${currentProfileId}/profile`);
        
        if (!response.ok) {
          throw new Error(response.status === 404 ? 'User not found' : 'Failed to load profile');
        }

        const data: ProfileInfo = await response.json();

        if (active) {
          setResult({ profileId: currentProfileId, profile: data });
        }
        
      } catch (fetchError) {
        if (active) {
          setResult({
            profileId: currentProfileId,
            error: fetchError instanceof Error ? fetchError.message : 'Failed to load profile',
          });
        }
      }
    }

    void fetchProfile();

    return () => {
      active = false;
    };
  }, [profileId]);

  if (profileId === undefined) {
    return <p>Log in to view your profile</p>;
  }

  if (!Number.isInteger(profileId) || profileId <= 0) {
    return <p>Invalid profile</p>;
  }

  if (!result || result.profileId !== profileId) {
    return <p>Loading profile...</p>;
  }

  if (result.error) {
    return <p>{result.error}</p>;
  }

  const profile = result.profile;
  if (!profile) {
    return <p>Profile not found</p>;
  }

  return (
    <main className="profile-page">
      {isOwnProfile ? (
        <WigglyText text={`Welcome, ${profile.username}`} offset={0} />
      ) : (
        <WigglyText text={`${profile.username}'s profile`} offset={0}/>
      )}
      <MedalsDisplay medals={profile.medals} />
      <StatsPanel stats={profile.stats} />
      <ScoreHistoryPanel userId={profile.user_id} />
      {isOwnProfile && (
        <SettingsPanel
          onLogout={async () => {
            await logout();
            navigate('/');
          }}
          onDeleteAccount={handleDeleteAccount}
        />
      )}
    </main>
  );
}

export default Profile;
