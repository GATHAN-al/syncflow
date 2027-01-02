export function getSafeRedirectPath(
  rawPath: string | null | undefined,
  fallback = '/workspaces'
): string {
  if (!rawPath) return fallback;
  const trimmed = rawPath.trim();

  // Only allow same-origin relative paths; block protocol-relative URLs like "//evil.com"
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return fallback;
  }

  return trimmed;
}
