import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth_context';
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

const placeholderMedals: MedalInfo[] = [
  { name: 'Medal 1 (text to make it longer)', count: 12, backgroundColor: '#b8860b' },
  { name: 'Medal 2 - hello', count: 2, backgroundColor: '#718096' },
  { name: 'Medal 3', count: 1, backgroundColor: '#8b5a2b' },
];

function MedalsDisplay({ medals }: { medals: MedalInfo[] }) {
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

function ScoreHistoryPanel() {
  return <section className="score-history-panel">These are the score history</section>;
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
      <MedalsDisplay medals={profile.medals ?? placeholderMedals} />
      <StatsPanel stats={profile.stats} />
      <ScoreHistoryPanel />
      {isOwnProfile && (
        <div className="profile-actions">
          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/');
            }}
          >
            Log Out
          </button>
          <button
            className="delete-account-button"
            type="button"
            onClick={handleDeleteAccount}
          >
            Delete Account
          </button>
        </div>
      )}
    </main>
  );
}

export default Profile;
