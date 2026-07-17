// ---------------------------------------------------------------------------
// Date/time formatting helpers.
//
// The backend stores match times as naive UTC timestamps, so ISO strings that
// arrive without a timezone designator are interpreted as UTC and rendered in
// the viewer's local timezone. Formatting is done by hand (no Intl) so output
// is identical across web and native (Hermes) with no locale-data surprises.
// ---------------------------------------------------------------------------

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Parse a server datetime string, treating tz-less values as UTC.
export function parseServerDate(value) {
  if (!value) return null;
  const s = String(value);
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const d = new Date(hasTz ? s : `${s}Z`);
  return isNaN(d.getTime()) ? null : d;
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

// "Today" / "Tomorrow" / "Sat, Jan 17"
export function formatMatchDate(value, now = new Date()) {
  const d = parseServerDate(value);
  if (!d) return "";
  const dayDiff = Math.round((startOfDay(d) - startOfDay(now)) / 86400000);
  if (dayDiff === 0) return "Today";
  if (dayDiff === 1) return "Tomorrow";
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

// "7:00 PM"
export function formatMatchTime(value) {
  const d = parseServerDate(value);
  if (!d) return "";
  let h = d.getHours();
  const m = d.getMinutes();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${ampm}`;
}
