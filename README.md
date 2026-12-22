# Matityahu Family Boards and Weekly Calendar

A bilingual workspace of permission-based boards with a weekly calendar view,
planned as a learning project built with Java and Spring Boot.

מערכת לוחות עם הרשאות ותצוגת יומן שבועית, המתוכננת כפרויקט לימודי המבוסס על
Java ו־Spring Boot.

## Planned features

- Multiple named boards; the owner starts with a Matityahu Family board and a separate Private board.
- Board access is granted by the owner; users only see boards they are allowed to access.
- A weekly calendar grid, with days and Morning, Lunch/Afternoon, and Evening sections.
- Choose Hebrew or Gregorian as the primary calendar system; both date formats remain visible. Hebrew dates use letters, e.g. ד׳ בטבת.
- Free-text items with dates and start/end times. The creator's name appears beside the time without an "Added by" prefix.
- Users can edit their own items and email links to boards or individual items.
- Support English and Hebrew, including left-to-right and right-to-left layouts.
- No item statuses or priorities in the first version.

## Proposed technology

- **Backend:** Java, Spring Boot, Spring Web, Spring Data JPA, Bean Validation,
  and Spring Security.
- **Database:** PostgreSQL; H2 may be used for isolated tests.
- **Frontend:** React with TypeScript and Vite.
- **API:** REST endpoints for accounts, boards, permissions, sharing links, and items.
- **Tests:** Unit and integration tests for core application behavior.

These are proposed technologies; implementation and setup instructions will be
added as the project develops.

See [`spec.md`](./spec.md) for the full project specification and open decisions.

## Getting started

The application is not implemented yet. Build and run instructions will be
provided here once the backend and frontend are in place.

To preview the planned interface, open [`ui-preview.html`](./ui-preview.html) in
a browser. It is a standalone visual prototype; its sample data is not persisted
and it does not connect to a backend.

## Roadmap

1. Decide the sign-in method and board/item permission rules.
2. Set up the Spring Boot backend, database, user accounts, boards, and items.
3. Implement authentication, board permissions, email sharing, validation, persistence, and REST endpoints.
4. Add automated tests.
5. Build the bilingual weekly calendar.
6. Deploy the application.

## שפה עברית

הפרויקט מתוכנן לכלול:

- כמה לוחות בעלי שמות, כולל לוח משפחת מתתיהו ולוח פרטי לבעל המערכת.
- הרשאות ללוחות ניתנות על ידי הבעלים; משתמשים רואים רק לוחות שאושרה להם גישה אליהם.
- תצוגה שבועית בחלוקה לימים ולבוקר, צהריים וערב.
- בחירה בלוח עברי או לועזי, כאשר שני סוגי התאריך מופיעים תמיד. התאריך העברי מוצג באותיות, למשל ד׳ בטבת.
- פריטים עם תיאור חופשי, תאריך ושעות התחלה וסיום.
- שם היוצר מופיע ליד השעה, ללא הכיתוב "נוצר על ידי".
- עריכת פריטים אישיים ושיתוף קישור ללוח או לפריט בדוא״ל.
- תמיכה בעברית ובאנגלית, כולל כיווניות מתאימה לכל שפה.
- ללא סטטוסים או עדיפויות בגרסה הראשונה.

הטכנולוגיות המוצעות הן Java ו־Spring Boot בצד השרת, PostgreSQL כמסד נתונים,
ו־React עם TypeScript בצד הממשק. הפרויקט עדיין בשלבי תכנון; הוראות התקנה
והפעלה יתווספו לאחר מימוש הרכיבים.
