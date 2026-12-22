# Weekly Issue Board

A bilingual weekly issue-tracking application, planned as a learning project
built with Java and Spring Boot.

לוח שבועי דו־לשוני למעקב אחר פניות ובעיות, המתוכנן כפרויקט לימודי המבוסס על
Java ו־Spring Boot.

## Planned features

- View issues planned for a selected week.
- Create, edit, and delete issues.
- Track status and priority, and filter issues by these fields.
- Support English and Hebrew, including left-to-right and right-to-left layouts.
- Require sign-in and enforce the agreed data-sharing permissions.

## Proposed technology

- **Backend:** Java, Spring Boot, Spring Web, Spring Data JPA, Bean Validation,
  and Spring Security.
- **Database:** PostgreSQL; H2 may be used for isolated tests.
- **Frontend:** React with TypeScript and Vite.
- **API:** REST.
- **Tests:** Unit and integration tests for core application behavior.

These are proposed technologies; implementation and setup instructions will be
added as the project develops.

## Getting started

The application is not implemented yet. Build and run instructions will be
provided here once the backend and frontend are in place.

## Roadmap

1. Decide issue visibility, account creation, and deployment target.
2. Set up the Spring Boot backend, database, and core data models.
3. Implement authentication, validation, persistence, and REST endpoints.
4. Add automated tests.
5. Build the weekly bilingual interface.
6. Deploy the application.

## שפה עברית

הפרויקט מתוכנן לכלול:

- הצגת פניות לפי שבוע נבחר.
- יצירה, עריכה ומחיקה של פניות.
- מעקב וסינון לפי סטטוס ועדיפות.
- תמיכה בעברית ובאנגלית, כולל כיווניות מתאימה לכל שפה.
- התחברות והרשאות בהתאם למדיניות שיתוף הנתונים שתיקבע.

הטכנולוגיות המוצעות הן Java ו־Spring Boot בצד השרת, PostgreSQL כמסד נתונים,
ו־React עם TypeScript בצד הממשק. הפרויקט עדיין בשלבי תכנון; הוראות התקנה
והפעלה יתווספו לאחר מימוש הרכיבים.
