package com.avigail.weeklyboard.web;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.avigail.weeklyboard.service.CalendarEventService;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;

class BoardChatControllerTest {
    final ObjectMapper json = new ObjectMapper();
    final CalendarEventService events = mock(CalendarEventService.class);
    final BoardChatController chat = new BoardChatController(null, events, json, RestClient.builder(), "");
    final UUID user = UUID.randomUUID(), board = UUID.randomUUID();

    private BoardChatController.Chat request(String message, BoardChatController.Draft previous) {
        return new BoardChatController.Chat(LocalDate.of(2026, 12, 28),
            List.of(new BoardChatController.Turn("user", message)), previous);
    }

    @Test void keepsOriginalTitleAndUsesEveningAndCorrectWeekday() {
        var details = new ChatEventDetails(request("צור לי אירוע התעמלות מחר ב־8:00 בערב למשך שעה", null));
        var reply = details.answer();
        assertEquals("התעמלות", reply.draft().title());
        assertEquals(LocalDate.of(2026, 12, 29), reply.draft().date());
        assertEquals(LocalTime.of(20, 0), reply.draft().startTime());
        assertEquals(LocalTime.of(21, 0), reply.draft().endTime());
        assertTrue(reply.text().contains("שלישי"));
        var repeat = new ChatEventDetails(request("תעשה שזה יהיה כל שבוע קבוע", reply.draft())).answer();
        assertTrue(repeat.draft().weekly());
        assertEquals(reply.draft().date(), repeat.draft().date());
        assertEquals(reply.draft().startTime(), repeat.draft().startTime());
    }

    @Test void correctsWrongModelFieldsAndHandlesMorning() {
        var details = new ChatEventDetails(request("תוסיף התעמלות היום ב-8:00 בערב", null));
        var wrong = new BoardChatController.Draft("תעמלות", LocalDate.of(2026, 12, 29),
            LocalTime.of(8, 0), LocalTime.of(9, 0), false);
        var fixed = details.correct(wrong);
        assertEquals("התעמלות", fixed.title());
        assertEquals(LocalDate.of(2026, 12, 28), fixed.date());
        assertEquals(LocalTime.of(20, 0), fixed.startTime());
        assertEquals(LocalTime.of(21, 0), fixed.endTime());
        var morning = new ChatEventDetails(request("צור התעמלות ביום שלישי ב-8:00 בבוקר לחצי שעה", null));
        assertEquals(LocalTime.of(8, 30), morning.answer().draft().endTime());
    }

    @Test void followsUpForMissingTimeAndKeepsDetailsAcrossTurns() {
        var first = request("צור לי התעמלות היום", null);
        var question = new ChatEventDetails(first).answer();
        assertNull(question.draft());
        var conversation = new BoardChatController.Chat(first.today(), List.of(first.turns().getFirst(),
            new BoardChatController.Turn("assistant", question.text()),
            new BoardChatController.Turn("user", "ב-8:00 בערב לחצי שעה")), null);
        var result = new ChatEventDetails(conversation).answer().draft();
        assertEquals("התעמלות", result.title());
        assertEquals(LocalTime.of(20, 30), result.endTime());
        assertNull(new ChatEventDetails(request("מה עושה הפקודה צור אירוע?", null)).answer());
    }

    @Test void helpAndClarificationDoNotTouchCalendar() throws Exception {
        for (String reply : new String[]{"הפקודה מוסיפה אירוע ללוח", "באיזו שעה?"}) {
            var result = chat.resolve(json.createObjectNode().put("action","reply").put("text",reply), user, board, true);
            assertEquals(reply,result.text());
            assertNull(result.draft());
        }
        verifyNoInteractions(events);
    }

    @Test void scheduleReadsOnlyRequestedBoardAndDay() throws Exception {
        var day = LocalDate.of(2026,12,28);
        var result = chat.resolve(json.createObjectNode().put("action","list").put("date",day.toString()), user, board, true);
        verify(events).list(user, board, day, day);
        assertTrue(result.text().contains("אין אירועים"));
    }

    @Test void completeDraftAndInvalidInterval() {
        var plan = json.createObjectNode().put("action","draft").put("title","פגישה").put("date","2026-12-28")
            .put("startTime","12:00").put("endTime","12:30");
        assertEquals("פגישה",chat.resolve(plan,user,board,true).draft().title());
        plan.put("endTime","11:30");
        assertNull(chat.resolve(plan,user,board,true).draft());
    }
}
