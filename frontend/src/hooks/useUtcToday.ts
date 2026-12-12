import { useEffect, useState } from 'react';

const utcDate = () => new Date().toISOString().slice(0, 10);

export function useUtcToday() {
  const [today, setToday] = useState(utcDate);
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const now = new Date();
      setToday(now.toISOString().slice(0, 10));
      const midnight = now.setUTCHours(24, 0, 0, 0);
      timer = window.setTimeout(refresh, Math.max(1, midnight - Date.now()));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return today;
}
