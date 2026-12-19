/* ===== CONFIG: edit before deploying (visible in page source; fine for a school project) =====
   Passwords are stored as salted PBKDF2 hashes, never as plain text.
   Make a new one with:  node make-hash.js "new password"                                   */

// Teachers / question adders use this password (the former admin password).
export const TEACHER_HASH = 'aa65f8668f21188b4d032caf50cd6999:3c20cf1da0f96db3de9f14ec3dfb4cf27f9794cee47d07c3858a0ed1e80fec30';

// Owner (Administrator page) password.
export const OWNER_HASH = '37c5f58762b35c02175fd3ebbde390c6:679800a0730a6b85bc17b46c93f47d175525e2b426faf9bcd41f4abe3551efa4';

// Monthly student passcodes. YYYY-MM : hash of that month's passcode.
export const MONTH_CODES = {
  '2026-11': 'dd0b796516b7d6d2032a7c7136b308ef:51b4003686134abe48a33b407df7608b04adc69437926ec38dff2e5923d50937',
  '2026-12': '86e6aaee21c12b3f8043016fd27ce326:001bd8c87991614e0c849262ff3bd065b2f77fd25f44bacec481d620bbfb44ab',
  '2027-01': 'bd13cf8dcad9c0d1d3edc519c9d669f0:e85dd47d29f8677cfe149f4881ce3a10abf28badfb11b258755ce95b83ca7ede',
};

export const MAX_TRIES = 5;        // wrong passwords before a lockout
export const BAN_HOURS = 100;      // lockout length
export const TOTAL = 600;          // full exam is scored out of this
export const DEFAULT_EXAM_MINUTES = 60; // time for one exam (owner can change it)
export const PREVIEW_PER_SUBJECT = 5;    // public question bank shows this many per subject
export const MIN_LOAD_MS = 1100;   // minimum time the loading modal stays up (nothing happens "too quick")

// Ethiopian national exam streams
/* How many questions one real ESSLCE paper has. A student's exam uses this many (random pick), scored out of 100. The administrator can change it per subject. */
export const STANDARD_Q = { English: 100, Mathematics: 60, Aptitude: 60, Biology: 100, Chemistry: 80, Physics: 50, Geography: 100, History: 100, Economics: 80 };
export const STREAMS = {
  Natural: ['Mathematics', 'Aptitude', 'English', 'Biology', 'Physics', 'Chemistry'],
  Social: ['English', 'Aptitude', 'Geography', 'History', 'Economics', 'Mathematics']
};
export const STREAM_LABEL = { Natural: 'Natural Science', Social: 'Social Science' };

export const ANNIV = { founded: 2006, now: 2026, milestones: [
  { y: 2006, t: 'Safari Academy opens its doors', d: 'The first students, the first teachers, and a promise: your kids are our kids.' },
  { y: 2026, t: 'Twenty years of Safari Academy', d: 'Two decades of students who learned here and went on to build their futures.' },
  { y: 2026, t: 'The Safari Academy Question Bank', d: 'A free, school-owned revision site for Grade 12 ESSLCE students, built by a student for the whole school.' }
] };
