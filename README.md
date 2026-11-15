# Safari Academy Question Bank
Free Grade 12 ESSLCE practice for Safari Academy. A static, multi-file site: no build step, no server.

## Structure
    index.html  question-bank.html  signin.html  me.html  anniversary.html  feedback.html
    admin.html          staff password gate
    teacher.html        teachers / question adders
    administrator.html  owner only
    partials/           header, footer, announcement bar (loaded into every page)
    css/                base, layout, components, home, pages, app
    js/config.js        passwords (hashes), constants, streams
    js/core/            storage, crypto, bans, store (data layer), auth, device, include
    js/ui/              layout, loader (loading modal), toast, theme, icons, fireworks
    js/features/        exam engine, question cards, question form
    js/pages/           one script per page
    questions.json      the published question bank + exam time

## Questions (no made-up content)
The site ships with an **empty** bank: students see "No questions right now" until verified ESSLCE questions are published.
1. Fill in `questions.template.json` (or download it on Administrator -> Settings -> Import questions).
   Each question: `subject`, `question`, `options` (exactly 4, all different), `answer` (0-3 or "A"-"D"). Optional: `year`, `topic`, `stream` (Natural / Social / Both), `explanation`.
2. Administrator -> Settings -> **Import and add** (or **replace**). Problems are listed by question number.
3. Settings -> **Export questions.json**, replace it in GitHub. Students then see the questions.
Teachers can also **Import JSON** on their page: it only accepts their own subject and every question becomes a request for you to verify.
Exams: choosing a subject opens a year popup (or a shuffled mix of every year); the Exams page also has a **Shuffled exam** button.

## Who goes where
- **Exams**: one subject per exam, full-screen exam mode (conditions screen, one timer, mark for review, cross out, question navigator), scored out of 100. 90+ gets congratulations and fireworks; below 50 turns the site red with Try again. The owner sets the exam minutes.
- **Students**: Sign in (name + monthly passcode) -> **Me** (sidebar: Home, Exams, Question bank, My results). While signed in, every public page sends them back to Me. Sign out to leave.
- **Teachers**: Staff entrance (Ctrl/Cmd + Shift + A three times, or `/admin`) -> old admin password -> teacher page -> name + subject. They see only their subject. Add / edit / delete only create **requests**.
- **Owner**: same entrance, password `Admin Eyuel 1221` -> Administrator page: verify requests, teacher sign-in log (name, subject, IP, device), all questions, exam time, publish.

## Passwords
Stored as salted PBKDF2 hashes in `js/config.js`. Make a new one: `node make-hash.js "a long password"`.
- `TEACHER_HASH` the former admin password (`ChangeMe-Admin-2026`, change it before sharing the link)
- `OWNER_HASH` the owner password
- `MONTH_CODES` one student passcode per month (demo: `SAFARI-NOV26`, `SAFARI-DEC26`)

## Deploy
Upload everything to a GitHub repo, import it in Vercel (Framework: Other, no build). `vercel.json` sets security headers and clean URLs. Locally: `npx serve .` or `python3 -m http.server`.

## How teacher requests reach the owner
There is no server, so requests are saved in the teacher's browser. On the teacher page, **My requests -> Download for administrator** makes a small file. The owner opens **Requests -> Import teacher file**, then approves or rejects. Approved changes are saved in the owner's browser: **Settings -> Export questions.json**, replace that file in GitHub, Vercel redeploys, and every student sees it.
IP addresses are fetched from api.ipify.org when a teacher signs in (allowed in the CSP). Teachers are told this is recorded.

## Honest limits
Lockouts, scores, requests and the teacher log live in each browser, so clearing site data resets them, and hashes in a public repo can be guessed offline if passwords are weak. For live requests across devices, per-student accounts or unbreakable lockouts, add a backend (for example Supabase); `js/core/store.js` is the only data layer to replace.

## New in v4

### Administrator (owner) page
- **Overview** now shows analytics: questions per subject, year and stream, subjects with no questions, and a health check (no explanation, no year, possible duplicates).
- **All questions**: search, filter by subject / year / stream / problem type, select several and bulk delete, pages of 20.
- **Exam rules & site**: default and per-subject exam minutes, max questions per exam, congratulations / red "try again" score limits, show explanations, shuffle answer choices, an announcement banner, and maintenance mode (pauses all exams).
- **Tools**: passcode / password hash maker (paste the result into `js/config.js`) and full backup / restore.
- **Activity**: a log of what the administrator did.
- Rules, banner and maintenance mode are saved inside `questions.json`. Export it from **Publish & import** and upload it to GitHub so every student gets them.

### Student customization (Me → Customize)
Nickname and avatar, theme (light / dark / system), 6 accent colors, text size, font (including an easy-to-read one), spacing, reduce motion, exam text size, highlighter color, hide timer by default, auto-next, keyboard shortcuts on/off, daily goal and target score, pinned subjects, export my data, clear my results and reset. Plus **Saved** (bookmarks and notes on questions) and a daily goal / streak card on Home.
These live on the student's device only (`localStorage`).

## v5: live server
See **SETUP-SERVER.md**. `api/` holds the serverless API (no dependencies), `js/core/api.js` the browser client, and `dev-server.js` a local copy for testing. The Administrator page shows whether the server is live.

## v5.1
- **Real paper sizes.** An exam picks a random set of questions from the bank, the size of a real ESSLCE paper (English 100, Mathematics 60, Aptitude 60, Biology 100, Chemistry 80, Physics 50, Geography 100, History 100, Economics 80), and is always scored out of 100. If the bank has fewer questions, the exam uses what exists. The administrator can change each subject's number under Exam rules & site (`STANDARD_Q` in `js/config.js` holds the defaults).
- **Student log.** Administrator → Teachers & students → Students: every sign-in and finished exam with name, subject, score, IP and device, plus CSV export and Clear. With the live server this is stored on the server.
