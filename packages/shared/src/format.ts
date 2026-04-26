export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 0) {
    const ahead = -diff;
    if (ahead < 3600_000) return `dans ${Math.round(ahead / 60_000)}min`;
    if (ahead < 86400_000) return `dans ${Math.round(ahead / 3600_000)}h`;
    return `dans ${Math.round(ahead / 86400_000)}j`;
  }
  if (diff < 60_000) return "à l'instant";
  if (diff < 3600_000) return `il y a ${Math.round(diff / 60_000)}min`;
  if (diff < 86400_000) return `il y a ${Math.round(diff / 3600_000)}h`;
  return `il y a ${Math.round(diff / 86400_000)}j`;
}
