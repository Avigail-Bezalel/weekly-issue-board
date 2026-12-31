# Matityahu Family Boards and Weekly Calendar

A bilingual family calendar built with Java and Spring Boot. Members can view
their boards, coordinate weekly duties, and use the board chatbot to plan events.

מערכת לוחות עם הרשאות ותצוגת יומן שבועית, המתוכננת כפרויקט לימודי המבוסס על
Java ו־Spring Boot.

## Try the board before installing

Download [ui-preview.html](./ui-preview.html) using **Download raw file** on GitHub,
then open it in your browser. The demo opens on the current week with a sample
family board. Select an empty calendar slot to add an event. Right-click an
event (or press and hold on touchscreens) to open its actions. Changes stay
in the current tab. **Reset demo** restores the sample data.
The demo includes guided chat and print to PDF. Live AI and email delivery
use the installed server.

The demo uses the same React components as the installed board. After changing
the client, run `npm run build:demo` from `client/` to refresh the standalone file.

## Board chatbot

Open the chat on a board and ask “What’s on today?” to see that board’s schedule.
To add an event, describe it in Hebrew or English. The chatbot asks for missing
details and opens a draft for you to review and save. Set `GROQ_API_KEY` in the
backend environment to enable the Groq integration.

## Current implementation

The `client` folder contains a runnable React + TypeScript + Vite prototype. It
currently provides:

- A responsive weekly calendar with Hebrew and English labels and Hebrew/Gregorian dates.
- Username and four-digit PIN sign-in; the owner creates accounts and grants board access.
- Family and private board views, server-persisted events, and search.
- First-login PIN change, owner-managed user access, PIN resets, and account disabling.
- Create, edit, and delete controls for events created by the signed-in user.
- Board members can create daily or weekly recurring duties; weekly duties repeat
  on the weekday of the selected start date.
- Family members can choose saved duty templates and assign each calendar
  occurrence to a board member.
- A gray Saturday column and a localized confirmation before saving a Saturday event.
- Board sharing can email the displayed week as an attached PDF when SMTP is
  configured. It also offers email drafts, a copyable link, and print to PDF.
  Event email sharing remains a visual preview.

The frontend now uses the Spring Boot backend for authentication, permissions, and
event storage. Initial local development uses an H2 database. The remaining
decisions and full requirements are in [`spec.md`](./spec.md).

## Specification highlights

- Multiple named boards; the owner starts with a Matityahu Family board and a separate Private board.
- Board access is granted by the owner; users only see boards they are allowed to access.
- A weekly calendar grid, with days and Morning, Lunch/Afternoon, and Evening sections.
- Saturday is shaded gray, with localized confirmation before saving an event on that day.
- Choose Hebrew or Gregorian as the primary calendar system; both date formats remain visible. Hebrew dates use letters, e.g. ד׳ בטבת.
- Family duty choices include daily pickup of Yosef at 16:00, Tuesday vegetables, Wednesday eggs, Friday washing assigned to Yehudit, Motzaei Shabbat washing assigned to Ayala, ironing, and laundry hanging.
- Every member can assign a recurring duty occurrence to an active board member; assignments may differ by date.
- Selecting an empty calendar slot should open the add-event form with the selected date and day section prefilled.
- Free-text items with dates and start/end times. The creator's name appears beside the time without an "Added by" prefix.
- Users can edit their own items, email a PDF of the displayed board week, and
  prepare email drafts with board links.
- A dedicated email action for sharing events with selected people is a future enhancement.
- Support English and Hebrew, including left-to-right and right-to-left layouts.
- No item statuses or priorities in the first version.

## Technology

- **Backend:** Java, Spring Boot, Spring Web, Spring Data JPA, Bean Validation,
  and Spring Security.
- **Database:** File-based H2 for local development. PostgreSQL is planned for hosted deployment.
- **Frontend:** React with TypeScript and Vite.
- **API:** REST endpoints for accounts, boards, permissions, sharing links, and items.
- **Tests:** Automated backend tests cover authentication, board chat, and board
  email sharing. Run them from the repository root with `mvn -f server/pom.xml test`.

See [`spec.md`](./spec.md) for the full project specification and open decisions.

## Run locally

Requirements: JDK 21, Maven 3.9 or newer, and Node.js. Alternatively, use Docker Desktop with Docker Compose to run the local container setup below.

### Start the backend

Open a PowerShell terminal in the repository root. Create a long, random pepper
and keep the same value private for every restart; do not commit it. The initial
administrator values are used only when the database is first created.

```powershell
$env:APP_PIN_PEPPER = Read-Host "Enter the existing private pepper"
$env:APP_BOOTSTRAP_ADMIN_USERNAME = "owner"
$env:APP_BOOTSTRAP_ADMIN_DISPLAY_NAME = "Admin"
$env:APP_BOOTSTRAP_ADMIN_PIN = Read-Host "Choose the administrator's 4-digit PIN"
$env:APP_BOOTSTRAP_FAMILY_PIN = Read-Host "Enter the temporary four-digit family PIN"
# mvn -f server\pom.xml spring-boot:run
```

The local database is stored in `server/weekly-board-data`. The owner creates
each user with a username, display name, temporary four-digit PIN, and explicit
board access. The seven requested family accounts are created with access to
the family board using `APP_BOOTSTRAP_FAMILY_PIN`; they must change this
temporary PIN at first sign-in. The existing administrator account is not
replaced. Resetting a PIN through the admin panel requires the user to change
it again at sign-in.

### Start the frontend

In a second PowerShell terminal:

```powershell
Set-Location client
npm install
npm run dev
```

The development server forwards `/api` requests to the backend on port 8080.

### Run the local containers

Install and start Docker Desktop first. In PowerShell, from the repository root,
set the required secrets and initial administrator values. Keep the pepper safe
and reuse the same value after restarting; changing it will prevent users from
signing in with their existing PINs.

```powershell
$env:APP_PIN_PEPPER = Read-Host "Enter the existing private pepper"
$env:APP_BOOTSTRAP_ADMIN_USERNAME = "owner"
$env:APP_BOOTSTRAP_ADMIN_DISPLAY_NAME = "Admin"
$env:APP_BOOTSTRAP_ADMIN_PIN = Read-Host "Choose the administrator's 4-digit PIN"
$env:APP_BOOTSTRAP_FAMILY_PIN = Read-Host "Enter the temporary four-digit family PIN"
docker compose up -d --build
```

To enable direct PDF emails, set these variables in the same PowerShell session
before starting or rebuilding the backend. Use the SMTP server and credentials
provided by your email service; `SMTP_FROM` must be an address it permits you
to send from.

```powershell
$env:SMTP_HOST = "smtp.example.com"
$env:SMTP_PORT = "587"
$env:SMTP_USERNAME = "sender@example.com"
$env:SMTP_PASSWORD = Read-Host "Enter the SMTP password"
$env:SMTP_FROM = "sender@example.com"
docker compose up -d --build
```

The default SMTP settings use authentication and STARTTLS on port 587. For a
server that requires implicit TLS on port 465, set `SMTP_PORT=465`,
`SMTP_STARTTLS=false`, and `SMTP_SSL=true`. Set `SMTP_AUTH=false` only if your
SMTP server requires it. Without
`SMTP_HOST` and `SMTP_FROM`, the app remains available but direct email reports
that delivery is not configured. The email contains a PDF of the selected
board's displayed week; the recipient can read the attachment without signing
in. Board links still require access.

`APP_PIN_PEPPER` must be at least 32 characters. Generate a random 64-character
value locally, enter it at the prompt above, and save it privately so you can
reuse it after restarts. Do not put the value in this README or share it.
`APP_BOOTSTRAP_FAMILY_PIN` is needed only while creating the family accounts;
each user must change it at first sign-in.

Open [http://localhost:8081](http://localhost:8081) on this computer. The
frontend container serves the app and forwards API requests to the backend
container. The database is stored in a named Docker volume and survives
container restarts.

To keep it running in the background after closing PowerShell and restart it
when Docker starts:

1. In Docker Desktop settings, enable **Start Docker Desktop when you sign in to your computer**.
2. Keep this computer powered on and disable sleep while you want the app available.
3. Compose uses the `unless-stopped` restart policy for both containers.

Check status with `docker compose ps`; view logs with `docker compose logs -f`.
Stop the containers with `docker compose down`, and start them again with
`docker compose up -d`. This HTTP setup is local to this computer and is not
available to other computers or over the internet.

If the first image build fails with an npm `ETIMEDOUT` error, it means Docker
could not download a package from the npm registry. Check the internet
connection and rerun `docker compose up -d --build`; npm downloads are retried
and cached during the build.

Four-digit PINs have limited strength. The backend hashes PINs with a server-side
pepper and slows repeated failed attempts, but production must use HTTPS and a
private, persistent pepper. Do not expose a server running with development
settings directly to the internet. Event-link sharing is not implemented.

## Roadmap

1. Decide the remaining board and item permission rules.
2. Configure PostgreSQL for a hosted environment.
3. Add secure event-link sharing and email provider setup for hosted deployment.
4. Add automated frontend tests.
5. Deploy the application behind HTTPS.

## שפה עברית

הצ׳אטבוט זמין מתוך הלוח. אפשר לשאול ״מה יש היום?״ או לתאר אירוע חדש,
להשלים פרטים בשיחה ולבדוק את הטיוטה לפני השמירה.

הפרויקט מתוכנן לכלול:

- כמה לוחות בעלי שמות, כולל לוח משפחת מתתיהו ולוח פרטי לבעל המערכת.
- הרשאות ללוחות ניתנות על ידי הבעלים; משתמשים רואים רק לוחות שאושרה להם גישה אליהם.
- תצוגה שבועית בחלוקה לימים ולבוקר, צהריים וערב.
- בחירה בלוח עברי או לועזי, כאשר שני סוגי התאריך מופיעים תמיד. התאריך העברי מוצג באותיות, למשל ד׳ בטבת.
- פריטים עם תיאור חופשי, תאריך ושעות התחלה וסיום.
- כניסה עם שם משתמש ו-PIN בן ארבע ספרות, ללא צורך בכתובת דוא״ל.
- מנהל המערכת יוצר משתמשים ומעניק הרשאה מפורשת לכל לוח.
- משתמש מחליף PIN ראשוני בכניסה הראשונה; המנהל יכול לאפס PIN או להשבית משתמש.
- כל משתמש בעל גישה ללוח יכול ליצור תורנות יומית או שבועית; תורנות שבועית חוזרת ביום השבוע של תאריך ההתחלה.
- ניתן לבחור תורנויות מוכנות, ולשייך כל מופע למשתמש אחר: איסוף יוסף ב־16:00, ירקות בשלישי, ביצים ברביעי, שטיפה בשישי ובמוצאי שבת, גיהוץ ותליית כביסה.
- שם היוצר מופיע ליד השעה, ללא הכיתוב "נוצר על ידי".
- עריכת פריטים אישיים ושיתוף קישור ללוח או לפריט בדוא״ל.
- תמיכה בעברית ובאנגלית, כולל כיווניות מתאימה לכל שפה.
- ללא סטטוסים או עדיפויות בגרסה הראשונה.

הממשק מבוסס React, TypeScript ו־Vite, ומתחבר לשרת Spring Boot לשם התחברות,
בדיקת הרשאות ושמירת אירועים. בפיתוח מקומי הנתונים נשמרים במסד H2. שליחת
דוא״ל ושיתוף קישורים עדיין לא מומשו. PIN בן ארבע ספרות מוגבל בחוזקו; אין
לחשוף שרת בסביבת פיתוח לאינטרנט.
