// Server-side date formatting that always uses the school's local timezone.
// Serverless hosts (Vercel) run in UTC, so toLocaleString() without a timeZone
// prints UTC — e.g. an assessment set for 6:15 PM in Kigali showed 4:15 PM in emails.
// Override with APP_TIMEZONE in the environment if needed (default: Rwanda, UTC+2).
const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Africa/Kigali';

function fmtDateTime(d, opts) {
  if (!d) return '';
  return new Date(d).toLocaleString('en-US', {
    timeZone: APP_TIMEZONE,
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit',
    ...(opts || {}),
  });
}

function fmtDateTimeShort(d) {
  return fmtDateTime(d, { weekday: 'short', year: undefined, month: 'short' });
}

function fmtDate(d, locale = 'en-GB', opts) {
  if (!d) return '';
  return new Date(d).toLocaleDateString(locale, { timeZone: APP_TIMEZONE, ...(opts || {}) });
}

module.exports = { APP_TIMEZONE, fmtDateTime, fmtDateTimeShort, fmtDate };
