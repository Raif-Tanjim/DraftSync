export const AVATAR_PALETTE = [
  '#4F46E5', // indigo
  '#059669', // emerald
  '#D97706', // amber
  '#E11D48', // rose
  '#7C3AED', // violet
  '#0891B2', // cyan
  '#0D9488', // teal
] as const;

export function pickAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function deriveNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? 'User';
  const cleaned = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
  return cleaned || 'Team Member';
}
