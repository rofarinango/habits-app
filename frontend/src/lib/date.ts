/**
 * Format a Date instance as a local calendar YYYY-MM-DD string.
 * Uses local year/month/day components rather than UTC so streak and dashboard
 * boundaries stay aligned with the user's local midnight.
 */
export function getLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
