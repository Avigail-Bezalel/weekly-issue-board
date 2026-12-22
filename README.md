# Matityahue Family Weekly Calendar

A bilingual shared family calendar, planned as a learning project built with
Java and Spring Boot.

יומן שבועי משפחתי ומשותף, המתוכנן כפרויקט לימודי המבוסס על Java ו־Spring Boot.

## Planned features

- A weekly calendar grid, with days and Morning, Lunch/Afternoon, and Evening sections.
- Free-text calendar entries with dates, start and end times.
- All signed-in family members can view shared entries; entries show who created them.
- The family administrator creates member accounts, and each member signs in using their own email address.
- Support English and Hebrew, including left-to-right and right-to-left layouts.
- No issue statuses or priorities in the first version.

## Proposed technology

- **Backend:** Java, Spring Boot, Spring Web, Spring Data JPA, Bean Validation,
  and Spring Security.
- **Database:** PostgreSQL; H2 may be used for isolated tests.
- **Frontend:** React with TypeScript and Vite.
- **API:** REST endpoints for accounts and calendar entries.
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

1. Decide the email sign-in flow and clarify future custom subjects/objects.
2. Set up the Spring Boot backend, database, family accounts, and calendar entry model.
3. Implement authentication, shared-family access, validation, persistence, and REST endpoints.
4. Add automated tests.
5. Build the bilingual weekly calendar.
6. Deploy the application.

## שפה עברית

הפרויקט מתוכנן לכלול:

- יומן שבועי משותף לכל בני המשפחה, בחלוקה לבוקר, צהריים וערב.
- הוספת אירועים בתיאור חופשי, עם תאריך ושעות התחלה וסיום.
- הצגת שם בן המשפחה שיצר כל אירוע.
- יצירת חשבונות לבני המשפחה על ידי מנהל המשפחה; לכל משתמש כתובת דוא״ל משלו.
- תמיכה בעברית ובאנגלית, כולל כיווניות מתאימה לכל שפה.
- ללא סטטוסים או עדיפויות בגרסה הראשונה.

הטכנולוגיות המוצעות הן Java ו־Spring Boot בצד השרת, PostgreSQL כמסד נתונים,
ו־React עם TypeScript בצד הממשק. הפרויקט עדיין בשלבי תכנון; הוראות התקנה
והפעלה יתווספו לאחר מימוש הרכיבים.
