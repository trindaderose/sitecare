export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
export function relativeDate(value: string | null): string {
  if (!value) return "Indisponível";
  const diff = Date.now() - new Date(value).getTime();
  if (!Number.isFinite(diff)) return "Indisponível";
  if (diff < 0) return "Agora";
  const days = Math.floor(diff / 86400000);
  if (days === 0) return "Hoje";
  if (days === 1) return "Ontem";
  if (days < 30) return "Há " + days + " dias";
  const months = Math.floor(days / 30);
  if (months < 12) return "Há " + months + (months === 1 ? " mês" : " meses");
  const years = Math.floor(days / 365);
  return "Há " + years + (years === 1 ? " ano" : " anos");
}
export function formatDate(value: string | null): string {
  if (!value) return "Não disponível";
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return "Não disponível";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(time);
}
