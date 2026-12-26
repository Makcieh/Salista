// Treat the supplied calendar components as local wall time. Never shift a
// screening into another day based on the Worker's time zone.
export function watchTime(local?: string, legacy?: string) {
  const label = legacy?.trim() || '';
  const legacyDate = label.split('•')[0].trim();
  let date: Date;
  if (local !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
    date = new Date(local + ':00Z');
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 16) !== local) return null;
  } else {
    // Older clients sent display text, sometimes with no year or time.
    const timestamp = /\b\d{4}\b/.test(legacyDate) ? Date.parse(legacyDate + ' UTC') : NaN;
    date = Number.isFinite(timestamp) ? new Date(timestamp) : new Date();
  }
  const format = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleString('en-US', { ...options, timeZone: 'UTC' });
  const shortDate = format({ month: 'short', day: '2-digit' });
  const display = shortDate + ', ' + date.getUTCFullYear() + ' • ' +
    format({ hour: 'numeric', minute: '2-digit', hour12: true });
  return {
    label: !local && label ? label : display,
    shortDate: !local && legacyDate ? legacyDate : shortDate,
    month: format({ month: 'short', year: 'numeric' }),
    local: local ?? null,
  };
}
