'use client';

interface UserAvatarProps {
  name: string;
  color: string;
  size?: 'sm' | 'md';
}

export function UserAvatar({ name, color, size = 'sm' }: UserAvatarProps) {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const sizeClass = size === 'sm' ? 'h-6 w-6 text-[11px]' : 'h-7 w-7 text-xs';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${sizeClass}`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}
