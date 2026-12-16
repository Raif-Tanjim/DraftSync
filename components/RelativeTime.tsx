'use client';

import { useEffect, useState } from 'react';

interface RelativeTimeProps {
  date: string;
  editorName?: string | null;
  prefix?: string;
}

export function formatRelativeAttribution(
  isoDate: string,
  nowMs: number,
  editorName?: string | null,
  prefix = 'Updated'
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(isoDate).getTime()) / 1000));
  let timeText: string;

  if (diffSec < 5) {
    timeText = 'just now';
  } else if (diffSec < 60) {
    timeText = `${diffSec} ${diffSec === 1 ? 'second' : 'seconds'} ago`;
  } else if (diffSec < 3600) {
    const mins = Math.floor(diffSec / 60);
    timeText = `${mins} ${mins === 1 ? 'minute' : 'minutes'} ago`;
  } else if (diffSec < 86400) {
    const hrs = Math.floor(diffSec / 3600);
    timeText = `${hrs} ${hrs === 1 ? 'hour' : 'hours'} ago`;
  } else {
    const days = Math.floor(diffSec / 86400);
    if (days < 7) {
      timeText = `${days} ${days === 1 ? 'day' : 'days'} ago`;
    } else {
      timeText = new Date(isoDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }

  return editorName ? `${prefix} ${timeText} by ${editorName}` : `${prefix} ${timeText}`;
}

export function RelativeTime({ date, editorName, prefix = 'Updated' }: RelativeTimeProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <span suppressHydrationWarning>
      {formatRelativeAttribution(date, nowMs, editorName, prefix)}
    </span>
  );
}
