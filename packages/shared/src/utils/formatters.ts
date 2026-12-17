/**
 * Format currency in INR with Indian digit grouping (e.g., ₹1,24,500).
 * PRD Section 11.2.
 */
export function formatINR(amount: number, showPaise = false): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showPaise ? 2 : 0,
    maximumFractionDigits: showPaise ? 2 : 0,
  }).format(amount);
}

/**
 * Format date/time in IST: DD MMM YYYY, 12-hour clock.
 * PRD Section 11.2.
 */
export function formatISTDateTime(input: Date | string | number): string {
  const date = typeof input === 'string' || typeof input === 'number' ? new Date(input) : input;
  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const timePart = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);

  return `${datePart}, ${timePart} IST`;
}
