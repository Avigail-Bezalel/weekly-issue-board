package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.web.BoardChatController.Chat;
import com.avigail.weeklyboard.web.BoardChatController.Draft;
import com.avigail.weeklyboard.web.BoardChatController.Reply;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.regex.Pattern;

final class ChatEventDetails {
    private static final Pattern CREATE = Pattern.compile(
        "^(?:בבקשה )?(?:צור|צרי|תיצור|תצרי|הוסף|הוסיפי|תוסיף|תוסיפי|קבע|תקבע|רשום|תרשום|תעשה|תעשי|תכניס|שים|קבעי|תזמן|תגדיר)\\s+(?:לי\\s+)?(?:אירוע\\s+)?(?:בשם\\s+|שנקרא\\s+)?");
    private static final Pattern DAY = Pattern.compile(
        "(?<![א-ת])(?:ל|ב)?(היום|מחרתיים|מחר|יום (?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת|[א-ו]['׳]?)|שבת)(?![א-ת])");
    private static final Pattern TIME = Pattern.compile(
        "(?<![\\d:])(?:ב(?:שעה)?[ -]?|משעה |מ-?)?([01]?\\d|2[0-3])(?::([0-5]\\d))?(?:\\s*(בערב|בלילה|בבוקר|אחר הצהריים|אחה[״\"]?צ|בצהריים))?(?![\\d:])");
    private static final Pattern DURATION = Pattern.compile(
        "(?<![א-ת])(?:למשך |ל)?(שעה וחצי|חצי שעה|שעתיים|שעה|רבע שעה|\\d{1,4} דקות)(?![א-ת])");
    private static final Pattern WEEKLY = Pattern.compile("כל שבוע|מדי שבוע|שבועי(?:ת)?|כל יום (?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)");
    private static final List<String> DAYS = List.of("ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת");
    private final Chat chat;
    private final String last;
    private final boolean he;
    private String title;
    LocalDate date;
    private LocalTime start;
    private LocalTime end;
    private Integer minutes;
    private boolean weekly;
    private boolean simple;

    ChatEventDetails(Chat chat) {
        this.chat = chat;
        last = clean(chat.turns().getLast().content());
        he = last.matches("(?s).*[א-ת].*");
        for (var turn : chat.turns()) {
            if (turn.role().equals("assistant")) {
                if (turn.content().startsWith("טיוטה לשמירה:") || turn.content().startsWith("Ready to review:")) reset();
                continue;
            }
            var text = clean(turn.content());
            if (text.contains("?") || text.matches("^(?:מה|איך|למה|הסבר|עזרה|האם) .*")) continue;
            var command = CREATE.matcher(text);
            if (command.find()) {
                reset();
                simple = true;
                text = text.substring(command.end());
            }
            if (WEEKLY.matcher(text).find()) weekly = true;
            var day = DAY.matcher(text);
            while (day.find()) date = dateFor(day.group(1));
            text = DAY.matcher(text).replaceAll(" ");
            var duration = DURATION.matcher(text);
            if (duration.find()) {
                minutes = switch (duration.group(1)) {
                    case "שעה וחצי" -> 90;
                    case "חצי שעה" -> 30;
                    case "שעתיים" -> 120;
                    case "שעה" -> 60;
                    case "רבע שעה" -> 15;
                    default -> Integer.parseInt(duration.group(1).split(" ")[0]);
                };
                text = duration.replaceFirst(" ");
            }
            var time = TIME.matcher(text);
            if (time.find()) {
                var first = clock(time);
                var part = time.group(3);
                if (time.find()) {
                    end = clock(time);
                    if (part == null && evening(time.group(3)) && first.getHour() < 12) first = first.plusHours(12);
                    if (evening(part) && time.group(3) == null && end.getHour() < 12) end = end.plusHours(12);
                    start = first;
                } else if (start != null && text.contains("עד")) {
                    end = first;
                    if (start.getHour() >= 12 && end.getHour() < 12 && part == null) end = end.plusHours(12);
                } else {
                    start = first;
                    end = null;
                }
                text = TIME.matcher(text).replaceAll(" ");
            }
            text = WEEKLY.matcher(text).replaceAll(" ").replaceAll("[,.:!״\"']", " ")
                .replaceAll("(^|\\s)(?:בשעה|ב|עד|מ|למשך|קבוע|אירוע|בשם|שנקרא|של|בשעות|בבקשה)(?=\\s|$)", " ")
                .replaceAll("\\s+", " ").strip();
            if (simple && !text.isBlank() && title == null) title = text;
            if (simple && text.matches("^(?:השם|הכותרת|התיאור) (?:הוא |היא )?.+")) {
                title = text.replaceFirst("^(?:השם|הכותרת|התיאור) (?:הוא |היא )?", "");
            }
        }
    }

    private static String clean(String text) {
        return text.strip().replaceAll("[־–—]", "-").replaceAll("\\s+", " ");
    }

    private void reset() {
        title = null;
        date = null;
        start = end = null;
        minutes = null;
        weekly = simple = false;
    }

    private LocalDate dateFor(String day) {
        var today = chat.today();
        if (day.equals("היום")) return today;
        if (day.equals("מחר")) return today.plusDays(1);
        if (day.equals("מחרתיים")) return today.plusDays(2);
        var name = day.replace("יום ", "");
        int index = name.length() <= 2 ? name.charAt(0) - 'א' : DAYS.indexOf(name);
        return today.plusDays(Math.floorMod(index - today.getDayOfWeek().getValue(), 7));
    }

    private static boolean evening(String part) {
        return part != null && !part.equals("בבוקר");
    }

    private static LocalTime clock(java.util.regex.Matcher time) {
        int hour = Integer.parseInt(time.group(1));
        int minute = time.group(2) == null ? 0 : Integer.parseInt(time.group(2));
        if (evening(time.group(3)) && hour < 12) hour += 12;
        return LocalTime.of(hour, minute);
    }

    String hints() {
        return "Explicit user details when present: date=" + date + ", start=" + start + ", end=" + end
            + ", durationMinutes=" + minutes + ", weekly=" + weekly + ". Ignore null fields.";
    }

    Reply answer() {
        if (!he || last.contains("?") || last.matches("^(?:מה|איך|למה|הסבר|עזרה|האם) .*")) return null;
        var previous = chat.previous();
        if (previous != null && WEEKLY.matcher(last).find() && date == null && start == null
                && (!simple || title == null || title.matches("(?:שזה|שזה יהיה|את זה|אותו|שיהיה|שיחזור|את האירוע)"))) {
            return BoardChatController.preview(new Draft(previous.title(), previous.date(),
                previous.startTime(), previous.endTime(), true), true);
        }
        if (!simple || title == null || title.matches(".*(?:עם |ליד |במקום |אולי |תזכורת |או |לכל |ליום |שנה |תשנה |בכל |בשבוע |בין |\\d).*")) return null;
        if (date == null) return new Reply("באיזה יום לקבוע את " + title + "?", null);
        if (start == null) return new Reply("באיזו שעה מתחיל האירוע ולכמה זמן?", null);
        if (end == null && minutes == null) return new Reply("ההתחלה ב־" + start + ". לכמה זמן או עד איזו שעה?", null);
        return BoardChatController.preview(correct(new Draft(title, date, start, end, weekly)), true);
    }

    Draft correct(Draft proposed) {
        var actualStart = start == null ? proposed.startTime() : start;
        var actualEnd = end == null ? proposed.endTime() : end;
        if (minutes != null) actualEnd = actualStart.plusMinutes(minutes);
        else if (end == null && start != null && !start.equals(proposed.startTime())) {
            actualEnd = start.plusMinutes(ChronoUnit.MINUTES.between(proposed.startTime(), proposed.endTime()));
        }
        String name = title == null ? proposed.title() : title;
        if (title == null && he && !name.isBlank()) {
            for (var turn : chat.turns()) {
                if (!turn.role().equals("user")) continue;
                var words = Pattern.compile("[א-ת]+").matcher(turn.content());
                while (words.find()) {
                    if (words.group().endsWith(name) && words.group().length() == name.length() + 1) name = words.group();
                }
            }
        }
        return new Draft(name, date == null ? proposed.date() : date, actualStart, actualEnd, weekly || proposed.weekly());
    }
}
