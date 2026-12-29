package com.avigail.weeklyboard.web;

import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.model.Board;
import com.avigail.weeklyboard.model.BoardMembership;
import com.avigail.weeklyboard.model.CalendarEvent;
import com.avigail.weeklyboard.model.DutyOccurrenceAssignment;
import com.avigail.weeklyboard.repository.AppUserRepository;
import com.avigail.weeklyboard.repository.BoardMembershipRepository;
import com.avigail.weeklyboard.repository.BoardRepository;
import com.avigail.weeklyboard.repository.CalendarEventRepository;
import com.avigail.weeklyboard.repository.DutyOccurrenceAssignmentRepository;
import jakarta.servlet.http.Cookie;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = {
    "app.security.pin-pepper=integration-test-pepper-with-at-least-32-bytes",
    "app.bootstrap-admin.username=owner",
    "app.bootstrap-admin.display-name=Test Owner",
    "app.bootstrap-admin.pin=1234",
    "app.bootstrap-family.pin=1234",
    "spring.mail.host=",
    "app.share.mail-from=",
    "spring.datasource.url=jdbc:h2:mem:authentication-flow;DB_CLOSE_DELAY=-1;MODE=PostgreSQL",
    "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
class AuthenticationFlowTest {
    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AppUserRepository users;

    @Autowired
    private BoardRepository boards;

    @Autowired
    private BoardMembershipRepository memberships;

    @Autowired
    private CalendarEventRepository events;

    @Autowired
    private DutyOccurrenceAssignmentRepository assignments;

    @Test
    void invitedUserMustChangePinAndSeesOnlyGrantedBoards() throws Exception {
        mockMvc.perform(get("/api/boards"))
            .andExpect(status().isUnauthorized());

        CsrfSession adminCsrf = csrfSession();
        MvcResult adminLogin = login("owner", "1234", adminCsrf);
        MockHttpSession adminSession = sessionFrom(adminLogin);

        mockMvc.perform(post("/api/boards/{boardId}/share-email", boardId(adminSession))
                .session(adminSession)
                .cookie(adminCsrf.cookie())
                .header("X-XSRF-TOKEN", adminCsrf.token())
                .contentType("application/json")
                .content("""
                    {"recipient":"recipient@example.com","weekStart":"2026-12-20","language":"en"}
                    """))
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.message").value(
                "Email is not configured. Set SMTP_HOST and SMTP_FROM on the server."));

        mockMvc.perform(post("/api/admin/users")
                .session(adminSession)
                .cookie(adminCsrf.cookie())
                .header("X-XSRF-TOKEN", adminCsrf.token())
                .contentType("application/json")
                .content("""
                    {
                      "username": "family-user",
                      "displayName": "Family User",
                      "initialPin": "4567",
                      "boardKeys": ["family"]
                    }
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.username").value("family-user"));

        CsrfSession userCsrf = csrfSession();
        MvcResult userLogin = login("family-user", "4567", userCsrf);
        MockHttpSession userSession = sessionFrom(userLogin);

        JsonNode user = objectMapper.readTree(userLogin.getResponse().getContentAsString());
        org.junit.jupiter.api.Assertions.assertTrue(user.get("pinChangeRequired").asBoolean());

        mockMvc.perform(get("/api/boards").session(userSession))
            .andExpect(status().isPreconditionRequired());

        mockMvc.perform(post("/api/auth/change-pin")
                .session(userSession)
                .cookie(userCsrf.cookie())
                .header("X-XSRF-TOKEN", userCsrf.token())
                .contentType("application/json")
                .content("""
                    {
                      "currentPin": "4567",
                      "newPin": "6789"
                    }
                    """))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pinChangeRequired").value(false));

        mockMvc.perform(get("/api/boards").session(userSession))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$", hasSize(1)))
            .andExpect(jsonPath("$[0].key").value("family"));

        String weeklyDutyId = createDuty(
            userSession, userCsrf, boardId(userSession), "Weekly duty", "2026-12-23", "weekly"
        );
        String boardId = boardId(userSession);
        String occurrencePath = "/api/boards/{boardId}/events/{eventId}/occurrences/{date}";
        String occurrenceEdit = """
            {"title":"Edited duty","date":"2026-12-30","startTime":"09:00","endTime":"10:00","period":"morning"}
            """;
        mockMvc.perform(put(occurrencePath, boardId, weeklyDutyId, "2026-12-30")
                .session(adminSession)
                .cookie(adminCsrf.cookie())
                .header("X-XSRF-TOKEN", adminCsrf.token())
                .contentType("application/json")
                .content(occurrenceEdit))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.message").value("You can only change events that you created."));
        mockMvc.perform(put(occurrencePath, boardId, weeklyDutyId, "2026-12-30")
                .session(userSession)
                .cookie(userCsrf.cookie())
                .header("X-XSRF-TOKEN", userCsrf.token())
                .contentType("application/json")
                .content(occurrenceEdit))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.title").value("Edited duty"));
        JsonNode members = objectMapper.readTree(mockMvc.perform(get("/api/boards/{boardId}/members", boardId)
                .session(userSession))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString());
        List<String> usernames = new ArrayList<>();
        members.forEach(member -> usernames.add(member.get("username").asText()));
        org.junit.jupiter.api.Assertions.assertTrue(usernames.containsAll(List.of(
            "dad", "mom", "yael", "ayala", "david", "yehudit", "yosef"
        )));
        JsonNode yael = findMember(members, "יעל");
        String yaelId = yael.get("id").asText();
        org.junit.jupiter.api.Assertions.assertEquals("yael", yael.get("username").asText());
        String ayalaId = findMember(members, "אילה").get("id").asText();
        String yehuditId = findMember(members, "יהודית").get("id").asText();

        mockMvc.perform(put(
                    "/api/boards/{boardId}/events/{eventId}/occurrences/{date}/assignee",
                    boardId, weeklyDutyId, "2026-12-23")
                .session(userSession)
                .cookie(userCsrf.cookie())
                .header("X-XSRF-TOKEN", userCsrf.token())
                .contentType("application/json")
                .content(objectMapper.createObjectNode().put("assignedUserId", yaelId).toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.assignedUserName").value("יעל"));

        JsonNode templates = objectMapper.readTree(mockMvc.perform(
                    get("/api/boards/{boardId}/duty-templates", boardId).session(userSession))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString());
        org.junit.jupiter.api.Assertions.assertEquals(7, templates.size());
        org.junit.jupiter.api.Assertions.assertEquals(
            "יהודית", findTemplate(templates, "wash-friday").get("defaultAssigneeName").asText()
        );

        CsrfSession seededUserCsrf = csrfSession();
        MvcResult seededLogin = login("yosef", "1234", seededUserCsrf);
        JsonNode seededAccount = objectMapper.readTree(seededLogin.getResponse().getContentAsString());
        org.junit.jupiter.api.Assertions.assertTrue(seededAccount.get("pinChangeRequired").asBoolean());
        org.junit.jupiter.api.Assertions.assertEquals(1, seededAccount.get("boards").size());
        org.junit.jupiter.api.Assertions.assertEquals("family", seededAccount.get("boards").get(0).get("key").asText());

        createDuty(userSession, userCsrf, boardId, "Daily duty", "2026-12-20", "daily");
        mockMvc.perform(post("/api/boards/{boardId}/events", boardId)
                .session(userSession)
                .cookie(userCsrf.cookie())
                .header("X-XSRF-TOKEN", userCsrf.token())
                .contentType("application/json")
                .content(objectMapper.createObjectNode()
                    .put("title", "One-time event")
                    .put("date", "2026-12-24")
                    .put("startTime", "11:00")
                    .put("endTime", "12:00")
                    .put("period", "lunch")
                    .set("participantIds", objectMapper.createArrayNode().add(ayalaId).add(yehuditId))
                    .toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.participants", hasSize(2)))
            .andExpect(jsonPath("$.participants[0].displayName").value("אילה"))
            .andExpect(jsonPath("$.participants[1].displayName").value("יהודית"));

        JsonNode firstWeek = listEvents(userSession, boardId, "2026-12-21", "2026-12-27");
        org.junit.jupiter.api.Assertions.assertEquals(8, firstWeek.size());
        org.junit.jupiter.api.Assertions.assertEquals(2, findEvent(firstWeek, "One-time event").get("participants").size());
        assertDutyDates(firstWeek, "Daily duty", List.of(
            "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24",
            "2026-12-25", "2026-12-27"
        ));
        assertDutyDates(firstWeek, "Weekly duty", List.of("2026-12-23"));
        assertDutyDates(firstWeek, "One-time event", List.of("2026-12-24"));
        org.junit.jupiter.api.Assertions.assertEquals(
            "יעל", findEvent(firstWeek, "Weekly duty").get("assignedUserName").asText()
        );

        JsonNode followingWeek = listEvents(userSession, boardId, "2026-12-28", "2027-01-03");
        org.junit.jupiter.api.Assertions.assertEquals(7, followingWeek.size());
        assertDutyDates(followingWeek, "Edited duty", List.of("2026-12-30"));
        assertDutyDates(followingWeek, "One-time event", List.of());
        org.junit.jupiter.api.Assertions.assertTrue(findEvent(followingWeek, "Edited duty").get("assignedUserName").isNull());

        var scheduledEvent = objectMapper.createObjectNode()
            .put("title", "Range event")
            .put("date", "2026-12-26")
            .put("startTime", "09:00")
            .put("endTime", "10:00")
            .put("period", "morning")
            .put("duty", false)
            .put("recurrence", "range")
            .put("endDate", "2026-12-29");
        scheduledEvent.putArray("weekdays").add("SATURDAY").add("MONDAY").add("TUESDAY");
        var createEvent = post("/api/boards/{boardId}/events", boardId)
            .session(userSession)
            .cookie(userCsrf.cookie())
            .header("X-XSRF-TOKEN", userCsrf.token())
            .contentType("application/json");
        mockMvc.perform(createEvent.content(scheduledEvent.toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.endDate").value("2026-12-29"));
        mockMvc.perform(createEvent.content(scheduledEvent.put("endDate", "2026-12-25").toString()))
            .andExpect(status().isBadRequest());
        scheduledEvent.remove("endDate");
        mockMvc.perform(createEvent.content(scheduledEvent.put("title", "Weekly event")
            .put("recurrence", "weekly").toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.duty").value(false));

        scheduledEvent.put("duty", true).put("title", "Range duty")
            .put("recurrence", "range").put("endDate", "2026-12-29").put("assignedUserId", yaelId);
        mockMvc.perform(createEvent.content(scheduledEvent.toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.duty").value(true));
        scheduledEvent.remove(List.of("recurrence", "endDate", "weekdays"));
        String singleDutyId = objectMapper.readTree(mockMvc.perform(
                createEvent.content(scheduledEvent.put("title", "Single duty").toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.duty").value(true))
            .andReturn().getResponse().getContentAsString()).get("id").asText();
        mockMvc.perform(put("/api/boards/{boardId}/events/{eventId}/occurrences/{date}/assignee",
                boardId, singleDutyId, "2026-12-26")
                .session(userSession)
                .cookie(userCsrf.cookie())
                .header("X-XSRF-TOKEN", userCsrf.token())
                .contentType("application/json")
                .content(objectMapper.createObjectNode().put("assignedUserId", ayalaId).toString()))
            .andExpect(status().isOk());

        firstWeek = listEvents(userSession, boardId, "2026-12-21", "2026-12-27");
        followingWeek = listEvents(userSession, boardId, "2026-12-28", "2027-01-03");
        assertDutyDates(firstWeek, "Range event", List.of("2026-12-26"));
        assertDutyDates(followingWeek, "Range event", List.of("2026-12-28", "2026-12-29"));
        assertDutyDates(followingWeek, "Range duty", List.of("2026-12-28", "2026-12-29"));
        assertDutyDates(followingWeek, "Single duty", List.of());
        org.junit.jupiter.api.Assertions.assertEquals(ayalaId, findEvent(firstWeek, "Single duty").get("assignedUserId").asText());
        org.junit.jupiter.api.Assertions.assertEquals(yaelId, findEvent(followingWeek, "Range duty").get("assignedUserId").asText());
        assertDutyDates(firstWeek, "Weekly event", List.of("2026-12-26"));
        assertDutyDates(followingWeek, "Weekly event", List.of("2026-12-28", "2026-12-29", "2027-01-02"));

        mockMvc.perform(delete("/api/boards/{boardId}/events/{eventId}/occurrences/{date}",
                boardId, weeklyDutyId, "2026-12-30")
                .param("fromThisDay", "true")
                .session(userSession)
                .cookie(userCsrf.cookie())
                .header("X-XSRF-TOKEN", userCsrf.token()))
            .andExpect(status().isNoContent());
        firstWeek = listEvents(userSession, boardId, "2026-12-21", "2026-12-27");
        assertDutyDates(firstWeek, "Weekly duty", List.of("2026-12-23"));
        org.junit.jupiter.api.Assertions.assertEquals(yaelId, findEvent(firstWeek, "Weekly duty").get("assignedUserId").asText());
        assertDutyDates(listEvents(userSession, boardId, "2026-12-28", "2027-01-03"), "Weekly duty", List.of());
        assertDutyDates(listEvents(userSession, boardId, "2026-12-28", "2027-01-03"), "Edited duty", List.of());
        assertDutyDates(listEvents(userSession, boardId, "2027-01-04", "2027-01-10"), "Weekly duty", List.of());

        mockMvc.perform(delete("/api/boards/{boardId}/events/{eventId}/occurrences/{date}",
                boardId, findEvent(firstWeek, "Range event").get("id").asText(), "2026-12-28")
                .param("fromThisDay", "true")
                .session(userSession)
                .cookie(userCsrf.cookie())
                .header("X-XSRF-TOKEN", userCsrf.token()))
            .andExpect(status().isNoContent());
        assertDutyDates(listEvents(userSession, boardId, "2026-12-21", "2026-12-27"), "Range event", List.of("2026-12-26"));
        assertDutyDates(listEvents(userSession, boardId, "2026-12-28", "2027-01-03"), "Range event", List.of());
    }

    @Test
    @Transactional
    void overlappingEventsSaveAndAnEditClearsBothWarnings() throws Exception {
        CsrfSession csrf = csrfSession();
        MockHttpSession session = sessionFrom(login("owner", "1234", csrf));
        String boardId = boards.findByKey("private").orElseThrow().getId().toString();
        String date = "2027-03-01";
        String path = "/api/boards/{boardId}/events";
        var first = objectMapper.createObjectNode()
            .put("title", "First").put("date", date).put("period", "morning")
            .put("startTime", "09:00").put("endTime", "10:00");
        var second = first.deepCopy().put("title", "Second").put("color", "#228844");
        mockMvc.perform(post(path, boardId).session(session).cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token()).contentType("application/json").content(first.toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.conflict").doesNotExist());
        MvcResult created = mockMvc.perform(post(path, boardId).session(session).cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token()).contentType("application/json").content(second.toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.color").value("#228844"))
            .andExpect(jsonPath("$.conflict.title").value("First"))
            .andExpect(jsonPath("$.conflict.userName").value("Test Owner"))
            .andReturn();
        String id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText();
        JsonNode day = listEvents(session, boardId, date, date);
        assertEquals("Second", findEvent(day, "First").at("/conflict/title").asText());
        assertEquals("First", findEvent(day, "Second").at("/conflict/title").asText());

        var edit = put(path + "/{id}", boardId, id).session(session).cookie(csrf.cookie())
            .header("X-XSRF-TOKEN", csrf.token()).contentType("application/json");
        second.put("startTime", "10:00").put("endTime", "11:00");
        mockMvc.perform(edit.content(second.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.conflict").doesNotExist());
        day = listEvents(session, boardId, date, date);
        assertTrue(findEvent(day, "First").get("conflict").isNull());
        assertTrue(findEvent(day, "Second").get("conflict").isNull());

        second.put("startTime", "09:30");
        mockMvc.perform(edit.content(second.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.conflict.title").value("First"));
    }

    @Test
    @Transactional
    void recurringEventsCheckSharedUsersAndOccurrenceOverrides() throws Exception {
        CsrfSession csrf = csrfSession();
        MockHttpSession session = sessionFrom(login("owner", "1234", csrf));
        AppUser owner = users.findByUsernameIgnoreCase("owner").orElseThrow();
        Board board = boards.save(new Board("test-overlap", "Overlap test", false, owner));
        AppUser yael = users.findByUsernameIgnoreCase("yael").orElseThrow();
        AppUser dad = users.findByUsernameIgnoreCase("dad").orElseThrow();
        memberships.save(new BoardMembership(owner, board));
        memberships.save(new BoardMembership(yael, board));
        memberships.save(new BoardMembership(dad, board));
        LocalDate date = LocalDate.of(2027, 3, 1);
        CalendarEvent duty = events.save(new CalendarEvent(
            board, dad, "Duty", date, LocalTime.of(9, 0), LocalTime.of(10, 0),
            CalendarEvent.Period.MORNING, CalendarEvent.Recurrence.WEEKLY, yael, null
        ));
        var excluded = new DutyOccurrenceAssignment(duty, date, yael);
        excluded.exclude();
        assignments.save(excluded);
        String path = "/api/boards/{boardId}/events";
        var request = objectMapper.createObjectNode()
            .put("title", "Other duty").put("date", date.toString()).put("period", "morning")
            .put("startTime", "09:30").put("endTime", "10:30").put("recurrence", "weekly").put("duty", true)
            .put("assignedUserId", dad.getId().toString());
        mockMvc.perform(post(path, board.getId()).session(session).cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token()).contentType("application/json").content(request.toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.conflict").doesNotExist());
        request.put("title", "Shared event").put("duty", false).remove("assignedUserId");
        request.putArray("participantIds").add(yael.getId().toString());
        MvcResult saved = mockMvc.perform(post(path, board.getId()).session(session).cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token()).contentType("application/json").content(request.toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.conflict.date").value(date.plusWeeks(1).toString()))
            .andExpect(jsonPath("$.conflict.userName").value(yael.getDisplayName()))
            .andReturn();
        String id = objectMapper.readTree(saved.getResponse().getContentAsString()).get("id").asText();
        request.put("startTime", "10:00").put("endTime", "11:00");
        mockMvc.perform(put(path + "/{id}/occurrences/{date}", board.getId(), id, date.plusWeeks(1))
                .session(session).cookie(csrf.cookie()).header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json").content(request.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.conflict").doesNotExist());
        String nextDate = date.plusWeeks(1).toString();
        JsonNode nextWeek = listEvents(session, board.getId().toString(), nextDate, nextDate);
        assertTrue(findEvent(nextWeek, "Duty").get("conflict").isNull());
        String laterDate = date.plusWeeks(2).toString();
        JsonNode laterWeek = listEvents(session, board.getId().toString(), laterDate, laterDate);
        assertEquals("Duty", findEvent(laterWeek, "Shared event").at("/conflict/title").asText());
    }

    @Test
    @Transactional
    void ownerCanManageDisableAndDeleteUsersWithoutLosingUnrelatedBoardData() throws Exception {
        CsrfSession csrf = csrfSession();
        MockHttpSession ownerSession = sessionFrom(login("owner", "1234", csrf));
        String username = "managed-" + UUID.randomUUID().toString().substring(0, 8);
        MvcResult created = mockMvc.perform(post("/api/admin/users")
                .session(ownerSession)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content(objectMapper.createObjectNode()
                    .put("username", username)
                    .put("displayName", "Managed User")
                    .put("initialPin", "4567")
                    .set("boardKeys", objectMapper.createArrayNode().add("family"))
                    .toString()))
            .andExpect(status().isOk())
            .andReturn();
        UUID userId = UUID.fromString(
            objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asText()
        );

        mockMvc.perform(put("/api/admin/users/{userId}/status", userId)
                .session(ownerSession)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content("{\"enabled\":false}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.enabled").value(false));
        mockMvc.perform(put("/api/admin/users/{userId}/status", userId)
                .session(ownerSession)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content("{\"enabled\":true}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.enabled").value(true));

        String updatedUsername = username + "-updated";
        mockMvc.perform(put("/api/admin/users/{userId}", userId)
                .session(ownerSession)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content(objectMapper.createObjectNode()
                    .put("username", updatedUsername)
                    .put("displayName", "Updated User")
                    .put("admin", true)
                    .toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.username").value(updatedUsername))
            .andExpect(jsonPath("$.displayName").value("Updated User"))
            .andExpect(jsonPath("$.admin").value(true));
        mockMvc.perform(put("/api/admin/users/{userId}/pin", userId)
                .session(ownerSession)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content("{\"initialPin\":\"9876\"}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pinChangeRequired").value(true));
        mockMvc.perform(put("/api/admin/users/{userId}/boards", userId)
                .session(ownerSession)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content("{\"boardKeys\":[]}"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.boards").isEmpty());

        AppUser user = users.findById(userId).orElseThrow();
        AppUser owner = users.findByUsernameIgnoreCase("owner").orElseThrow();
        Board family = boards.findByKey("family").orElseThrow();
        CalendarEvent createdEvent = events.save(new CalendarEvent(
            family, user, "Delete with user", LocalDate.of(2026, 12, 24),
            LocalTime.of(9, 0), LocalTime.of(10, 0), CalendarEvent.Period.MORNING,
            null, user, null
        ));
        CalendarEvent retainedEvent = events.save(new CalendarEvent(
            family, owner, "Keep event", LocalDate.of(2026, 12, 25),
            LocalTime.of(9, 0), LocalTime.of(10, 0), CalendarEvent.Period.MORNING,
            null, user, null
        ));
        retainedEvent.setParticipantIds(List.of(userId));
        LocalDate assignmentDate = LocalDate.of(2026, 12, 25);
        assignments.save(new DutyOccurrenceAssignment(retainedEvent, assignmentDate, user));
        Board ownedBoard = boards.save(new Board(
            "owned-" + UUID.randomUUID().toString().substring(0, 8), "User-owned board", false, user
        ));

        mockMvc.perform(delete("/api/admin/users/{userId}", userId)
                .session(ownerSession)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token()))
            .andExpect(status().isNoContent());

        org.junit.jupiter.api.Assertions.assertTrue(users.findById(userId).isEmpty());
        org.junit.jupiter.api.Assertions.assertTrue(events.findById(createdEvent.getId()).isEmpty());
        CalendarEvent retained = events.findById(retainedEvent.getId()).orElseThrow();
        org.junit.jupiter.api.Assertions.assertNull(retained.getDefaultAssignee());
        org.junit.jupiter.api.Assertions.assertTrue(retained.getParticipantIds().isEmpty());
        org.junit.jupiter.api.Assertions.assertTrue(
            assignments.findByEvent_IdAndOccurrenceDate(retainedEvent.getId(), assignmentDate).isEmpty()
        );
        org.junit.jupiter.api.Assertions.assertEquals(owner.getId(),
            boards.findById(ownedBoard.getId()).orElseThrow().getOwner().getId());
        org.junit.jupiter.api.Assertions.assertTrue(
            memberships.existsByUser_IdAndBoard_Id(owner.getId(), ownedBoard.getId())
        );
    }

    private String createDuty(
        MockHttpSession session, CsrfSession csrf, String boardId, String title, String startDate, String recurrence
    ) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/boards/{boardId}/events", boardId)
                .session(session)
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content(objectMapper.createObjectNode()
                    .put("title", title)
                    .put("date", startDate)
                    .put("startTime", "09:00")
                    .put("endTime", "10:00")
                    .put("period", "morning")
                    .put("recurrence", recurrence)
                    .toString()))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.recurrence").value(recurrence))
            .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("id").asText();
    }

    private String boardId(MockHttpSession session) throws Exception {
        return objectMapper.readTree(mockMvc.perform(get("/api/boards").session(session))
            .andReturn().getResponse().getContentAsString()).get(0).get("id").asText();
    }

    private JsonNode findMember(JsonNode members, String displayName) {
        for (JsonNode member : members) {
            if (member.get("displayName").asText().equals(displayName)) {
                return member;
            }
        }
        throw new AssertionError("Board member not found: " + displayName);
    }

    private JsonNode findTemplate(JsonNode templates, String key) {
        for (JsonNode template : templates) {
            if (template.get("key").asText().equals(key)) {
                return template;
            }
        }
        throw new AssertionError("Duty template not found: " + key);
    }

    private JsonNode findEvent(JsonNode events, String title) {
        for (JsonNode event : events) {
            if (event.get("title").asText().equals(title)) {
                return event;
            }
        }
        throw new AssertionError("Calendar event not found: " + title);
    }

    private JsonNode listEvents(
        MockHttpSession session, String boardId, String start, String end
    ) throws Exception {
        String response = mockMvc.perform(get("/api/boards/{boardId}/events", boardId)
                .param("start", start)
                .param("end", end)
                .session(session))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(response);
    }

    private void assertDutyDates(JsonNode events, String title, List<String> expectedDates) {
        List<String> actualDates = new ArrayList<>();
        events.forEach(event -> {
            if (event.get("title").asText().equals(title)) {
                actualDates.add(event.get("date").asText());
            }
        });
        org.junit.jupiter.api.Assertions.assertEquals(expectedDates, actualDates);
    }

    private CsrfSession csrfSession() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/auth/csrf"))
            .andExpect(status().isOk())
            .andReturn();
        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        Cookie cookie = result.getResponse().getCookie("XSRF-TOKEN");
        if (cookie == null) {
            throw new IllegalStateException("The CSRF endpoint did not return its cookie.");
        }
        return new CsrfSession(body.get("token").asText(), cookie);
    }

    private MvcResult login(String username, String pin, CsrfSession csrf) throws Exception {
        return mockMvc.perform(post("/api/auth/login")
                .cookie(csrf.cookie())
                .header("X-XSRF-TOKEN", csrf.token())
                .contentType("application/json")
                .content(objectMapper.createObjectNode()
                    .put("username", username)
                    .put("pin", pin)
                    .toString()))
            .andExpect(status().isOk())
            .andReturn();
    }

    private MockHttpSession sessionFrom(MvcResult result) {
        if (!(result.getRequest().getSession(false) instanceof MockHttpSession session)) {
            throw new IllegalStateException("The login endpoint did not create an authenticated session.");
        }
        return session;
    }

    private record CsrfSession(String token, Cookie cookie) {
    }
}
