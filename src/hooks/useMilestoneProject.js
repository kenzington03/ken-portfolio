import { useEffect, useState } from 'react';
import { loadMilestoneProject } from '../utils/milestoneAssets.js';

export function useMilestoneProject(campaignIds) {
  const key = campaignIds ? campaignIds.join(',') : '';
  const [data, setData] = useState({
    logo: null,
    campaigns: [],
    videoReelGroups: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    loadMilestoneProject(key ? key.split(',') : undefined).then((loaded) => {
      if (!cancelled) {
        setData(loaded);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [key]);

  return { ...data, loading };
}
