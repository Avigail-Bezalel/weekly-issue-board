# Matityahu Family Boards and Weekly Calendar — Initial Specification
# לוח שבועי למשפחת מתתיהו — אפיון ראשוני

## 1. Goal / מטרה

Build a bilingual system of permission-based weekly boards and scheduled items. The owner has a Matityahu Family board and a separate Private board. People can see a board only after access is granted. The project is intended as a practical learning project using Java and Spring Boot.

לבנות מערכת דו-לשונית של לוחות שבועיים ואירועים, עם הרשאות גישה. לבעל המערכת יהיו לוח משפחת מתתיהו ולוח פרטי נפרד. משתמש יוכל לראות לוח רק לאחר קבלת הרשאה. הפרויקט מיועד גם להתנסות מעשית ב-Java וב-Spring Boot.

## 2. Initial assumptions / הנחות ראשוניות

- The owner creates each account with a unique username, display name, and four-digit PIN; users do not need email addresses. Users must change their temporary PIN the first time they sign in.
- On initial setup, seed family-board accounts `dad` (אבא), `mom` (אמא), `yael` (יעל), `ayala` (אילה), `david` (דוד), `yehudit` (יהודית), and `yosef` (יוסף). Their shared bootstrap PIN comes from an environment variable, is hashed at rest, and must be changed at first sign-in. Keep the existing administrator unchanged.
- Signing in requires the username and PIN. A board name is not a credential; after signing in, users can see only boards to which the owner granted access.
- The first administrator account is initialized from environment variables, never from a default or committed password.
- Store PINs as salted, slow password hashes, limit failed sign-in attempts, and use secure session cookies and CSRF protection. Four-digit PINs are a convenience rather than high-assurance authentication; production access must use HTTPS.
- A user can have access to multiple named boards. The owner starts with a Matityahu Family board and a separate Private board.
- The board owner grants access to specific users; users can open only boards for which they have permission.
- Users can email a link to a board or an individual item. Opening a link does not bypass board permissions.
- Users can send a PDF of the selected board's currently displayed week directly to an email address. The PDF is attached to the email and can be read without board access.
- The main view is a weekly calendar grid, with days as columns and Morning, Lunch/Afternoon, and Evening as rows.
- Saturday (Shabbat) is shaded gray. Creating an item dated Saturday prompts a localized warning; confirmation creates the item, while cancellation leaves the form open and creates nothing.
- Users can choose Hebrew or Gregorian as the primary calendar system; both date formats are always displayed.
- Each board item starts as a free-text description and has a date, start time, and end time.
- Boards support fixed/recurring household duties. Every user with access to a board can add duties that repeat daily or weekly; a weekly duty repeats on the weekday of its selected start date. A duty continues until its creator deletes it. Each occurrence can be assigned to an active board member, and assignments can vary by date.
- The family board has selectable templates for daily pickup of Yosef at 16:00, Tuesday vegetables from Lipner, Wednesday eggs, Friday washing assigned to Yehudit, Motzaei Shabbat washing assigned to Ayala, ironing, and laundry hanging. Pickup defaults to a 30-minute calendar block; users can edit its times.
- Selecting an empty day/time slot in the calendar is also an add-event action; open the create form with that slot's date and time-of-day section preselected.
- Each item shows its creator's name at the beginning of the item, near its time; do not prefix the name with “Added by”.
- Users can edit their own items. Whether a board owner can edit another user's item is still to be decided.
- The first version does not use item statuses or priorities.
- The initial interface supports English and Hebrew, including left-to-right and right-to-left layouts.
- The first version is a learning-oriented MVP.
- Proposed backend: Java with Spring Boot and a REST API.
- Recommended database and frontend are PostgreSQL and React with TypeScript; see the technology proposal below.

## 3. MVP features / יכולות לגרסה ראשונה

1. Sign in with a username and four-digit PIN. The first sign-in for an owner-created account requires changing its temporary PIN.
2. The owner can create, disable, and manage accounts, and grant each account access to selected boards.
3. The owner can access the Matityahu Family board and a separate Private board.
4. Create an item with a free-text description, date, start time, and end time on an accessible board.
5. Users can edit or delete items they created.
6. Email a link to an item or board; the recipient must still have permission to open that board.
7. Show the creator's name at the start of each item near its time, without an “Added by” prefix.
8. Show the weekly calendar as days by Morning, Lunch/Afternoon, and Evening; support Hebrew RTL and English LTR.
9. Let users choose Hebrew or Gregorian as the primary calendar system, while always showing both date formats.
10. Leave user-defined subjects and objects as a later enhancement; their exact meaning and behavior need clarification.
11. Shade Saturday gray. Before saving an item dated Saturday, show a language-specific warning with confirm and cancel buttons; cancel must not create the item.
12. Let every user with board access create a fixed duty that repeats daily or weekly. Weekly duties repeat on the weekday of the selected start date. Show each scheduled occurrence on the calendar, allow assigning each occurrence to an active board member, and let only the creator edit or delete the duty series.
13. Provide family-board duty templates for pickup, shopping, washing, ironing, and laundry. Seed the seven requested family logins on the family board with a temporary PIN from configuration; force a PIN change at first sign-in.
14. Let a user select an empty calendar slot to start adding an event, with its date and time-of-day section prefilled.

## 4. Proposed board and item fields / שדות מוצעים ללוחות ולפריטים

| Field | Required | Notes |
|---|---:|---|
| Board ID and name | Yes | A user may have access to multiple boards |
| Board owner | Yes | Manages the board and grants access |
| Board members | Yes | Users explicitly granted board access |
| Account username | Yes | Unique sign-in name created by the owner; email is not required |
| Display name | Yes | Shown beside the user's items |
| PIN hash | Yes | Salted password hash of a four-digit PIN; never store the PIN itself |
| Account status and PIN-change flag | Yes | Supports disabling users and requiring a change from the initial PIN |
| Item ID | Yes | Generated by the application |
| Description | Yes | Free text in the first version |
| Event date | Yes | One date; always display both its Hebrew and Gregorian formats. Write Hebrew dates with Hebrew letters, e.g. ד׳ בטבת, not Arabic numerals |
| Start time | Yes | Item start time |
| End time | Yes | Item end time |
| Time-of-day section | Yes | Morning, Lunch/Afternoon, or Evening |
| Duty schedule | No | Optional daily or weekly recurrence; weekly recurrence uses the start date's weekday |
| Duty assignee | No | A series default plus per-date assignment overrides |
| Created by | Yes | Account and display name of the creator |
| Created / updated timestamps | Yes | Managed by the application |

## 5. Technology proposal / הצעת טכנולוגיה

- Backend: Java, Spring Boot, Spring Web, Spring Data JPA, Bean Validation, and Spring Security for account sign-in.
- Database: PostgreSQL for realistic relational database experience; H2 may still be useful for isolated tests.
- Frontend: React with TypeScript and Vite, as a separate client for the Spring Boot REST API. Use a weekly calendar grid for the main view.
- API: REST endpoints for accounts, boards, board permissions, email sharing links, and board items.
- Tests: unit tests for service logic and integration tests for the API and persistence.
- Authentication: username plus four-digit PIN, provisioned by the administrator; use Spring Security sessions, CSRF protection, PIN hashing, and login throttling.

## 6. Acceptance criteria / תנאי קבלה

- Users can see only boards to which the owner has granted them access.
- The owner can access the Matityahu Family board and a separate Private board.
- The owner can create accounts and grant access to specific boards; users without an account or board grant cannot access them.
- An account signs in using its username and PIN, and changing a temporary PIN is required at first sign-in.
- Failed PIN attempts are rate-limited, and PINs are never stored in plaintext.
- A user can create an item on an accessible board with a description, date, start time, and end time.
- A user can select an empty calendar slot to open the create-item form with the selected date and time-of-day section prefilled.
- Every user with board access can add a duty that repeats daily or weekly; weekly duties use the start date's weekday and appear on the calendar. Creators can edit or delete their whole duty series.
- Each duty occurrence can be assigned to an active board member; assignments may differ by date.
- The family board offers the saved duty templates and seven requested family accounts; seeded users must change their temporary PIN at first sign-in.
- A user can edit or delete items they created.
- Every item shows its creator's display name at the beginning, near the time, without an “Added by” label.
- Users can email a link to a board or item; a link does not grant unauthorized access.
- Selecting another week shows that week's items rather than mixing weeks.
- Saturday is visibly shaded gray, and creating an item for Saturday requires confirmation in the selected interface language; cancelling preserves the form without creating the item.
- Hebrew and English labels are available, with RTL layout in Hebrew and LTR layout in English.
- Users can choose Hebrew or Gregorian as the primary calendar system, but both Hebrew and Gregorian dates remain visible in either mode. Hebrew dates use Hebrew letters (e.g. ד׳ בטבת), not Arabic numerals.
- Missing descriptions, dates, or times are rejected with clear validation feedback.
- Core service and API behavior is covered by automated tests.

## 7. Open decisions / החלטות פתוחות

- Does each user get a Private board, or is the Private board only for the owner?
- Can the board owner edit or delete any user's items, or only their own?
- Does emailing a board link simply share the link, or should it also let the owner grant access to the recipient?
- For future event sharing by email, should recipients be selected from board members or entered by email, and should the message include event details, a link, or both?
- What do “subjects and objects” mean in the later version: categories, people/things attached to entries, or something else?
- Should duty assignments rotate automatically among board members? Assignments are currently selected per occurrence; automatic rotation is not included.
- Should the first version include comments (discussion under an item), attachments (files/photos), or notifications (email reminders or change alerts)? These can all be left out of the MVP.
- Where should the application be hosted so users can access it online? This is the deployment target; it can be decided later.
- For the future chatbot, how will attendance or absences be recorded so answers about missed classes can be accurate?

## 8. Suggested implementation sequence / סדר מימוש מוצע

1. Confirm the sign-in method and the board/item permission rules.
2. Create the Spring Boot project, configure PostgreSQL, and define user, board, membership, item, and duty models.
3. Implement authentication, board permissions, email sharing, persistence, validation, and REST endpoints.
4. Add automated tests.
5. Build the bilingual weekly calendar grid.
6. Choose a hosting target and deploy the backend, frontend, and database.

## 9. Future ideas / רעיונות להמשך

After the boards are ready and in use, consider adding a chatbot that answers questions using recorded board data. Example: “Did I miss gymnastics class? How many times?”

To answer attendance questions accurately, the system will need recorded attendance/absence information or another verified data source. This is a future enhancement, not part of the initial MVP.

Add a dedicated in-app action to share an individual event by email with selected people. This is a future enhancement, distinct from the MVP's existing board/item link-sharing flow; recipient selection and email contents still need to be decided. Any event link must continue to respect board permissions.
