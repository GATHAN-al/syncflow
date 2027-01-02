import crypto from 'node:crypto';

export function slugifyWorkspaceName(name: string): string {
  const normalized = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '');

  return normalized.length >= 3
    ? normalized
    : `workspace-${crypto.randomBytes(2).toString('hex')}`;
}

export function appendSlugSuffix(baseSlug: string): string {
  const trimmed = baseSlug.slice(0, 48).replace(/-+$/g, '');
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${trimmed}-${suffix}`;
}
