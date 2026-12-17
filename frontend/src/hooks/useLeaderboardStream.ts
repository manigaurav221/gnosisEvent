import { useCallback, useEffect, useState } from 'react';
import type { LeaderboardEntryDTO } from '@raven/shared';
import { api } from '../api/client';

export function useLeaderboardStream() {
  const [rankings, setRankings] = useState<LeaderboardEntryDTO[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [liveMode, setLiveMode] = useState<'sse' | 'polling'>('sse');

  const fetchRankings = useCallback(async () => {
    try {
      const res = await api.getLeaderboard();
      setRankings(res.rankings);
      setUpdatedAt(res.updatedAt);
    } catch {
      // Keep existing rankings on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRankings();

    let pollInterval: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      setLiveMode('polling');
      if (!pollInterval) {
        pollInterval = setInterval(fetchRankings, 30000);
      }
    };

    if (typeof EventSource === 'undefined') {
      startPolling();
      return () => {
        if (pollInterval) clearInterval(pollInterval);
      };
    }

    const es = new EventSource('/api/leaderboard/stream', { withCredentials: true });
    es.addEventListener('connected', () => {
      setLiveMode('sse');
      if (pollInterval) {
        clearInterval(pollInterval);
        pollInterval = null;
      }
    });
    es.addEventListener('leaderboard_update', () => {
      fetchRankings();
    });
    es.onerror = () => {
      startPolling();
    };

    return () => {
      es.close();
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [fetchRankings]);

  return { rankings, updatedAt, loading, liveMode, refresh: fetchRankings };
}
