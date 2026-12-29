import type { Language } from './dateUtils'
import type { PeriodKey } from './storage'

export interface Dictionary {
  brand: string
  workspace: string
  calendar: string
  members: string
  familyMembers: string
  membersDescription: string
  noBoardMembers: string
  accessNote: string
  userName: string
  userNamePlaceholder: string
  boardFamily: string
  boardPrivate: string
  pageTitle: string
  pageSubtitle: string
  previousWeek: string
  nextWeek: string
  previousMonth: string
  nextMonth: string
  thisWeek: string
  printWeek: string
  eventCount: string
  familyVisibility: string
  privateVisibility: string
  search: string
  hebrewCalendar: string
  gregorianCalendar: string
  hebrew: string
  gregorian: string
  addEvent: string
  noEvents: string
  morning: string
  lunch: string
  evening: string
  newEvent: string
  editEvent: string
  itemType: string
  eventType: string
  repeatEvent: string
  noDaysInRange: string
  outsideRange: string
  weeklyEvent: string
  dateRange: string
  startDate: string
  endDate: string
  dutyType: string
  dutyTemplate: string
  customDuty: string
  dutyFrequency: string
  chooseDays: string
  chooseDay: string
  editThisDay: string
  responsiblePerson: string
  eventParticipants: string
  eventConflict: string
  savedWithConflict: string
  unassigned: string
  daily: string
  dailyDuty: string
  weeklyDuty: string
  description: string
  date: string
  startTime: string
  endTime: string
  timePeriod: string
  save: string
  cancel: string
  edit: string
  delete: string
  shareEvent: string
  shareBoard: string
  boardEmailDescription: string
  recipientEmail: string
  sendBoardPdf: string
  boardEmailSent: string
  boardEmailFailed: string
  boardEmailNotConfigured: string
  otherShareOptions: string
  boardShareAccessNote: string
  openGmailDraft: string
  openOutlookDraft: string
  openEmailApp: string
  boardShareDraftNote: string
  saveBoardPdf: string
  attachPdfNote: string
  boardLink: string
  copyBoardLink: string
  boardLinkCopied: string
  boardLinkSelectToCopy: string
  boardLocalLinkNote: string
  shareTitle: string
  shareRecipients: string
  shareRecipientPlaceholder: string
  shareFutureNote: string
  sendEmail: string
  close: string
  saturdayWarning: string
  confirm: string
  endAfterStart: string
  deleteConfirm: string
  deleteDutyConfirm: string
  moveConfirm: string
  moveDutyConfirm: string
  moveFailed: string
  deleteOccurrence: string
  deleteOccurrenceConfirm: string
  stopFromDay: string
  stopFromDayConfirm: string
  addDutyToList: string
  eventColor: string
  useColor: string
  storageReadError: string
  storageWriteError: string
  loading: string
  signInTitle: string
  signInHelp: string
  username: string
  pin: string
  signIn: string
  signOut: string
  signInFailed: string
  sessionFailed: string
  requestFailed: string
  tryAgain: string
  pinChangeTitle: string
  pinChangeHelp: string
  currentPin: string
  newPin: string
  changePin: string
  pinChangeFailed: string
  adminPanel: string
  manageUsers: string
  createBoard: string
  boardName: string
  createUser: string
  createUserHelp: string
  initialPin: string
  grantBoards: string
  create: string
  accountCreated: string
  userCreated: string
  users: string
  userAccess: string
  adminRole: string
  saveUser: string
  saveAccess: string
  resetUserPin: string
  disableUser: string
  enableUser: string
  deleteUser: string
  deleteUserConfirm: string
  userDeleted: string
  accountDisabled: string
  noUsers: string
  invalidUsername: string
  today: string
  days: string[]
  periodNames: Record<PeriodKey, string>
}

export const copy: Record<Language, Dictionary> = {
  he: {
    brand: 'לוחות שבועיים',
    workspace: 'הלוחות שלי',
    calendar: 'יומן שבועי',
    members: 'בני המשפחה',
    familyMembers: 'בני המשפחה',
    membersDescription: 'המשתמשים שיש להם גישה ללוח זה.',
    noBoardMembers: 'אין משתמשים פעילים עם גישה ללוח זה.',
    accessNote: 'הגישה ללוחות ניתנת בהרשאה',
    userName: 'השם שיוצג באירועים שלי',
    userNamePlaceholder: 'השם שלך',
    boardFamily: 'לוח משפחת מתתיהו',
    boardPrivate: 'הלוח הפרטי שלי',
    pageTitle: 'היומן השבועי של המשפחה',
    pageSubtitle: 'לוח משותף לכל בני המשפחה.',
    previousWeek: 'השבוע הקודם',
    nextWeek: 'השבוע הבא',
    previousMonth: 'החודש הקודם',
    nextMonth: 'החודש הבא',
    thisWeek: 'השבוע',
    printWeek: 'הדפסת השבוע ל־PDF',
    eventCount: 'אירועים השבוע',
    familyVisibility: 'כל בני המשפחה יכולים לראות',
    privateVisibility: 'הלוח הפרטי שלי',
    search: 'חיפוש ביומן...',
    hebrewCalendar: 'לוח שנה עברי',
    gregorianCalendar: 'לוח שנה לועזי',
    hebrew: 'עברי',
    gregorian: 'לועזי',
    addEvent: 'הוספת אירוע',
    noEvents: 'אין אירועים',
    morning: 'בוקר',
    lunch: 'צהריים',
    evening: 'ערב',
    newEvent: 'הוספת אירוע',
    editEvent: 'עריכת אירוע',
    itemType: 'סוג פריט',
    eventType: 'אירוע',
    repeatEvent: 'אירוע חוזר',
    noDaysInRange: 'יש לבחור לפחות יום אחד שחל בטווח התאריכים.',
    outsideRange: 'מחוץ לטווח',
    weeklyEvent: 'קבוע (כל שבוע)',
    dateRange: 'טווח תאריכים',
    startDate: 'תאריך התחלה',
    endDate: 'תאריך סיום',
    dutyType: 'תורנות',
    dutyTemplate: 'בחירת תורנות קיימת',
    customDuty: 'תורנות חדשה',
    dutyFrequency: 'תדירות',
    chooseDays: 'ימים',
    chooseDay: 'יש לבחור לפחות יום אחד.',
    editThisDay: 'עריכה ביום הזה',
    responsiblePerson: 'אחראי לתורנות',
    eventParticipants: 'משתתפים באירוע',
    eventConflict: 'התנגשות עם אירוע נוסף',
    savedWithConflict: 'האירוע נשמר עם התנגשות בשעות',
    unassigned: 'לא נקבע',
    daily: 'כל יום',
    dailyDuty: 'תורנות יומית',
    weeklyDuty: 'תורנות שבועית',
    description: 'תיאור',
    date: 'תאריך',
    startTime: 'שעת התחלה',
    endTime: 'שעת סיום',
    timePeriod: 'חלק ביום',
    save: 'שמירה',
    cancel: 'ביטול',
    edit: 'עריכה',
    delete: 'מחיקה',
    shareEvent: 'שיתוף אירוע בדוא״ל',
    shareBoard: 'שיתוף הלוח בדוא״ל',
    boardEmailDescription: 'שליחת קובץ PDF של השבוע המוצג ישירות לכתובת דוא״ל. הנמען יוכל לקרוא את הקובץ גם ללא גישה ללוח.',
    recipientEmail: 'כתובת הדוא״ל של הנמען',
    sendBoardPdf: 'שליחת הלוח עם PDF',
    boardEmailSent: 'המייל עם קובץ ה-PDF נשלח.',
    boardEmailFailed: 'לא ניתן לשלוח את המייל. נסו שוב.',
    boardEmailNotConfigured: 'שליחת מיילים טרם הוגדרה בשרת.',
    otherShareOptions: 'אפשרויות שיתוף נוספות',
    boardShareAccessNote: 'לפתיחת הלוח יש להתחבר עם חשבון בעל הרשאת גישה.',
    openGmailDraft: 'פתיחת טיוטה ב-Gmail',
    openOutlookDraft: 'פתיחת טיוטה ב-Outlook',
    openEmailApp: 'פתיחה באפליקציית הדוא״ל',
    boardShareDraftNote: 'בחרו נמען ושלחו את הטיוטה מתוך שירות הדוא״ל שלכם.',
    saveBoardPdf: 'שמירת הלוח כ-PDF',
    attachPdfNote: 'שמרו את השבוע המוצג כקובץ PDF בחלון ההדפסה, ואז צרפו אותו לטיוטת המייל.',
    boardLink: 'קישור ללוח',
    copyBoardLink: 'העתקת הקישור',
    boardLinkCopied: 'הקישור הועתק.',
    boardLinkSelectToCopy: 'בחרו והעתיקו את הקישור המסומן.',
    boardLocalLinkNote: 'הכתובת הזו מקומית למחשב הזה. כדי שאחרים יוכלו לפתוח את הקישור, יש להשתמש בכתובת נגישה להם.',
    shareTitle: 'שיתוף אירוע בדוא״ל',
    shareRecipients: 'נמענים',
    shareRecipientPlaceholder: 'בחירת בני משפחה',
    shareFutureNote: 'תכנון עתידי — ההדמיה אינה שולחת מיילים.',
    sendEmail: 'שליחת מייל',
    close: 'סגירה',
    saturdayWarning: 'שים לב שאתה יוצר אירוע בשבת',
    confirm: 'אישור',
    endAfterStart: 'שעת הסיום צריכה להיות אחרי שעת ההתחלה.',
    deleteConfirm: 'למחוק את האירוע?',
    deleteDutyConfirm: 'למחוק את כל המופעים בסדרה?',
    moveConfirm: 'להזיז את האירוע ליום שנבחר?',
    moveDutyConfirm: 'להזיז רק את המופע הזה ליום שנבחר?',
    moveFailed: 'לא ניתן היה להזיז את האירוע.',
    deleteOccurrence: 'מחיקה ביום הזה',
    deleteOccurrenceConfirm: 'למחוק את האירוע ביום הזה בלבד?',
    stopFromDay: 'הפסקה מהיום הזה ואילך',
    stopFromDayConfirm: 'להפסיק את הסדרה החל מהתאריך שנבחר, כולל יום זה? המופעים הקודמים יישמרו.',
    addDutyToList: 'שמירה בלוח וברשימת התורנויות',
    eventColor: 'צבע האירוע',
    useColor: 'בחירת צבע',
    storageReadError: 'לא ניתן לקרוא את האירועים השמורים. מוצגים אירועי דוגמה.',
    storageWriteError: 'לא ניתן לשמור שינויים בדפדפן הזה.',
    loading: 'טוען...',
    signInTitle: 'כניסה ללוחות',
    signInHelp: 'היכנסו עם שם המשתמש וה-PIN שקיבלתם ממנהל הלוח.',
    username: 'שם משתמש',
    pin: 'PIN בן 4 ספרות',
    signIn: 'כניסה',
    signOut: 'יציאה',
    signInFailed: 'שם המשתמש או ה-PIN אינם נכונים, או שהחשבון נעול זמנית.',
    sessionFailed: 'לא ניתן להתחבר לשרת. בדקו שהוא פועל ונסו שוב.',
    requestFailed: 'הפעולה לא הצליחה. נסו שוב.',
    tryAgain: 'ניסיון נוסף',
    pinChangeTitle: 'בחירת PIN אישי',
    pinChangeHelp: 'זהו PIN זמני. בחרו PIN חדש בן 4 ספרות כדי להמשיך.',
    currentPin: 'PIN נוכחי',
    newPin: 'PIN חדש',
    changePin: 'שמירת PIN חדש',
    pinChangeFailed: 'לא ניתן לשנות את ה-PIN. בדקו את ה-PIN הנוכחי ונסו שוב.',
    adminPanel: 'ניהול',
    manageUsers: 'ניהול משתמשים והרשאות',
    createBoard: 'הוספת לוח',
    boardName: 'שם הלוח',
    createUser: 'הוספת משתמש',
    createUserHelp: 'הזינו שם משתמש, שם להצגה ו-PIN ראשוני. יש למסור את ה-PIN למשתמש באופן פרטי.',
    initialPin: 'PIN ראשוני בן 4 ספרות',
    grantBoards: 'הרשאה ללוחות',
    create: 'יצירה',
    accountCreated: 'המשתמש נוצר. מסרו לו את שם המשתמש וה-PIN הראשוני.',
    userCreated: 'נוצר',
    users: 'משתמשים',
    userAccess: 'לוחות מורשים',
    adminRole: 'מנהל',
    saveUser: 'שמירת פרטי משתמש',
    saveAccess: 'שמירת הרשאות',
    resetUserPin: 'איפוס PIN',
    disableUser: 'השבתת משתמש',
    enableUser: 'הפעלת משתמש',
    deleteUser: 'מחיקת משתמש',
    deleteUserConfirm: 'למחוק את המשתמש לצמיתות? האירועים והתורנויות שנוצרו על ידו והשיוכים שלו יימחקו.',
    userDeleted: 'המשתמש נמחק.',
    accountDisabled: 'מושבת',
    noUsers: 'אין עדיין משתמשים נוספים.',
    invalidUsername: 'שם המשתמש צריך לכלול 3–30 אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון.',
    today: 'השבוע',
    days: ['יום א׳', 'יום ב׳', 'יום ג׳', 'יום ד׳', 'יום ה׳', 'יום ו׳', 'שבת'],
    periodNames: { morning: 'בוקר', lunch: 'צהריים', evening: 'ערב' },
  },
  en: {
    brand: 'Weekly Boards',
    workspace: 'My boards',
    calendar: 'Weekly calendar',
    members: 'Family members',
    familyMembers: 'Family members',
    membersDescription: 'Users who have access to this board.',
    noBoardMembers: 'No active users have access to this board.',
    accessNote: 'Board access is permission-based',
    userName: 'Name shown on my events',
    userNamePlaceholder: 'Your name',
    boardFamily: 'Matityahu Family Board',
    boardPrivate: 'My Private Board',
    pageTitle: 'The family’s weekly calendar',
    pageSubtitle: 'One shared schedule for the whole family.',
    previousWeek: 'Previous week',
    nextWeek: 'Next week',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    thisWeek: 'This week',
    printWeek: 'Print week to PDF',
    eventCount: 'events this week',
    familyVisibility: 'Visible to the whole family',
    privateVisibility: 'My private board',
    search: 'Search calendar...',
    hebrewCalendar: 'Hebrew calendar',
    gregorianCalendar: 'Gregorian calendar',
    hebrew: 'Hebrew',
    gregorian: 'Gregorian',
    addEvent: 'Add event',
    noEvents: 'No events',
    morning: 'Morning',
    lunch: 'Lunch / afternoon',
    evening: 'Evening',
    newEvent: 'Add event',
    editEvent: 'Edit event',
    itemType: 'Entry type',
    eventType: 'Event',
    repeatEvent: 'Repeat event',
    noDaysInRange: 'Choose at least one weekday within the date range.',
    outsideRange: 'Outside range',
    weeklyEvent: 'Recurring (every week)',
    dateRange: 'Date range',
    startDate: 'Start date',
    endDate: 'End date',
    dutyType: 'Duty',
    dutyTemplate: 'Choose an existing duty',
    customDuty: 'New duty',
    dutyFrequency: 'Repeat',
    chooseDays: 'Days',
    chooseDay: 'Choose at least one day.',
    editThisDay: 'Edit this day',
    responsiblePerson: 'Responsible person',
    eventParticipants: 'Event participants',
    eventConflict: 'Overlapping event',
    savedWithConflict: 'Event saved with a time conflict',
    unassigned: 'Unassigned',
    daily: 'Every day',
    dailyDuty: 'Daily duty',
    weeklyDuty: 'Weekly duty',
    description: 'Description',
    date: 'Date',
    startTime: 'Start time',
    endTime: 'End time',
    timePeriod: 'Time of day',
    save: 'Save',
    cancel: 'Cancel',
    edit: 'Edit',
    delete: 'Delete',
    shareEvent: 'Share event by email',
    shareBoard: 'Share board by email',
    boardEmailDescription: 'Send a PDF of the displayed week directly to an email address. The recipient can read the PDF without board access.',
    recipientEmail: 'Recipient email address',
    sendBoardPdf: 'Send board PDF',
    boardEmailSent: 'Email sent with the PDF attached.',
    boardEmailFailed: 'Could not send the email. Please try again.',
    boardEmailNotConfigured: 'Email delivery is not configured on the server yet.',
    otherShareOptions: 'Other sharing options',
    boardShareAccessNote: 'Sign in with an account that has access to open this board.',
    openGmailDraft: 'Open draft in Gmail',
    openOutlookDraft: 'Open draft in Outlook',
    openEmailApp: 'Open email app',
    boardShareDraftNote: 'Choose a recipient and send the draft from your email service.',
    saveBoardPdf: 'Save board as PDF',
    attachPdfNote: 'Save the displayed week as a PDF in the print dialog, then attach it to your email draft.',
    boardLink: 'Board link',
    copyBoardLink: 'Copy link',
    boardLinkCopied: 'Link copied.',
    boardLinkSelectToCopy: 'Select and copy the highlighted link.',
    boardLocalLinkNote: 'This address is local to this computer. Use an address others can reach before sharing it.',
    shareTitle: 'Share event by email',
    shareRecipients: 'Recipients',
    shareRecipientPlaceholder: 'Choose people',
    shareFutureNote: 'Future plan — this preview does not send emails.',
    sendEmail: 'Send email',
    close: 'Close',
    saturdayWarning: 'Note: You are creating an event on Shabbat.',
    confirm: 'OK',
    endAfterStart: 'End time must be after start time.',
    deleteConfirm: 'Delete this event?',
    deleteDutyConfirm: 'Delete all occurrences in this series?',
    moveConfirm: 'Move the event to the selected day?',
    moveDutyConfirm: 'Move only this occurrence to the selected day?',
    moveFailed: 'The event could not be moved.',
    deleteOccurrence: 'Delete this day',
    deleteOccurrenceConfirm: 'Delete this event on this day only?',
    stopFromDay: 'Stop from this day onward',
    stopFromDayConfirm: 'Stop the series on the selected date, including that day? Earlier occurrences will be kept.',
    addDutyToList: 'Save duty and add to list',
    eventColor: 'Event color',
    useColor: 'Choose a color',
    storageReadError: 'Saved events could not be loaded. Sample events are shown.',
    storageWriteError: 'Changes could not be saved in this browser.',
    loading: 'Loading...',
    signInTitle: 'Sign in to your boards',
    signInHelp: 'Use the username and PIN provided by the board administrator.',
    username: 'Username',
    pin: '4-digit PIN',
    signIn: 'Sign in',
    signOut: 'Sign out',
    signInFailed: 'The username or PIN is incorrect, or the account is temporarily locked.',
    sessionFailed: 'Could not reach the server. Check that it is running and try again.',
    requestFailed: 'The action failed. Please try again.',
    tryAgain: 'Try again',
    pinChangeTitle: 'Choose a personal PIN',
    pinChangeHelp: 'This is a temporary PIN. Choose a new four-digit PIN to continue.',
    currentPin: 'Current PIN',
    newPin: 'New PIN',
    changePin: 'Save new PIN',
    pinChangeFailed: 'Could not change the PIN. Check the current PIN and try again.',
    adminPanel: 'Administration',
    manageUsers: 'Manage users and access',
    createBoard: 'Add board',
    boardName: 'Board name',
    createUser: 'Add user',
    createUserHelp: 'Enter a username, display name, and initial PIN. Share the PIN with the user privately.',
    initialPin: 'Initial 4-digit PIN',
    grantBoards: 'Board access',
    create: 'Create',
    accountCreated: 'User created. Share their username and initial PIN with them.',
    userCreated: 'Created',
    users: 'Users',
    userAccess: 'Authorized boards',
    adminRole: 'Administrator',
    saveUser: 'Save user details',
    saveAccess: 'Save access',
    resetUserPin: 'Reset PIN',
    disableUser: 'Disable user',
    enableUser: 'Enable user',
    deleteUser: 'Delete user',
    deleteUserConfirm: 'Permanently delete this user? Events and duties they created, along with their assignments, will be deleted.',
    userDeleted: 'User deleted.',
    accountDisabled: 'Disabled',
    noUsers: 'No additional users yet.',
    invalidUsername: 'Username must be 3–30 English letters, numbers, dots, hyphens, or underscores.',
    today: 'Today',
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    periodNames: { morning: 'Morning', lunch: 'Lunch / afternoon', evening: 'Evening' },
  },
}
