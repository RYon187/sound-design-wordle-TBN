import React from "react";
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { WigglyText } from '../wiggly_text';

import '../style.css';

interface TotalScoreInfo {
  user_id: number,
  username: string,
  total_score: number,
  num_submissions: number,
}

interface DailyScoreInfo {
  user_id: number, 
  username: string, 
  score: number
}

function TotalScoreCard({ scoreInfo, rank, animationDelay }: { scoreInfo: TotalScoreInfo; rank: number; animationDelay: string }) {
  return (
    <div className="leaderboard-card" style={{ animationDelay }}>
      <div className="leaderboard-card-user">
        <h1 className="leaderboard-rank">{rank}.</h1>
        <Link to={`/profile/${scoreInfo.user_id}`}>
          <h1>{scoreInfo.username}</h1>
        </Link>
      </div>
      <h2>
        {' has scored '}
        <span className="leaderboard-score">{scoreInfo.total_score}</span>
        {' over '}{scoreInfo.num_submissions} submissions
      </h2>
    </div>
  );
}

function DailyScoreCard({ scoreInfo, rank, animationDelay, className }: { scoreInfo: DailyScoreInfo; rank: number; animationDelay: string; className: string }) {
  return (
    <div className={className} style={{ animationDelay }}>
      <div className="leaderboard-card-user">
        <h1 className="leaderboard-rank">{rank}.</h1>
        <Link to={`/profile/${scoreInfo.user_id}`}>
          <h1>{scoreInfo.username}</h1>
        </Link>
      </div>
      <h2>
        {' scored '}
        <span className="leaderboard-score">{scoreInfo.score}</span>
        {' today'}
      </h2>
    </div>
  );
}

// Leaderboard for CUMULATIVE scores
function AllLeaderboard() {
  const [totalScores, setScores] = useState<TotalScoreInfo[]>([]);

  // Retrieve ALL total scores per user from the database 
  useEffect(() => {
    async function fetchAllScores() {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL}/scores`
        );

        if (!response.ok) {
          throw new Error('Failed to fetch scores');
        }

        const data: TotalScoreInfo[] = await response.json();
        setScores(data);

      } catch (error) {
        console.error('Error fetching scores:', error);
      }
    }

    fetchAllScores();
  }, []);

  return (
    <div className="leaderboard">
      {totalScores.map((score, index) => (
        <div key={score.user_id}>
          <TotalScoreCard scoreInfo={score} rank={index + 1} animationDelay={`${index * 0.1}s`} />
        </div>
      ))}
    </div>
  );
}

// Leaderboard for TODAY'S scores
function DailyLeaderboard() {
  const [dailyScores, setScores] = useState<DailyScoreInfo[] | null>(null);

  // Retrieve ALL total scores per user from the database 
  useEffect(() => {
    async function fetchAllScores() {
      try {
        const response = await fetch(
          `${import.meta.env.VITE_API_URL}/scores/today`
        );

        if (!response.ok) {
          throw new Error('Failed to fetch daily scores');
        }

        const data: DailyScoreInfo[] = await response.json();
        setScores(data);

      } catch (error) {
        console.error('Error fetching daily scores:', error);
      }
    }

    fetchAllScores();
  }, []);

  return (
    <div className="leaderboard leaderboard-today">
      {dailyScores?.length === 0 && (
        <div className="leaderboard-empty">
          <h2>No Submitted Scores Today</h2>
        </div>
      )}
      {dailyScores?.map((score, index) => (
        <div key={`${score.user_id}-${index}`}>
          <DailyScoreCard
            scoreInfo={score}
            rank={index + 1}
            animationDelay={`${index * 0.2}s`}
            className={index === 0 ? "leaderboard-card leaderboard-card-top-daily" : "leaderboard-card"}
          />
        </div>
      ))}
    </div>
  );
}

function Leaderboards() {
  return (
    <main className = "leaderboard-page">
      <WigglyText text = { "LEADERBOARDS" } offset = { 0 }/>
      <h2>TODAY'S SCORES</h2>
      <DailyLeaderboard />
      <h2>OVERALL SCORES</h2>
      <AllLeaderboard />
    </main>
  );
}

export default Leaderboards;