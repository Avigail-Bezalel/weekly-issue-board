package com.avigail.weeklyboard.web;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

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
                .content("""
                    {
                      "title": "One-time event",
                      "date": "2026-12-24",
                      "startTime": "11:00",
                      "endTime": "12:00",
                      "period": "lunch"
                    }
                    """))
            .andExpect(status().isCreated());

        JsonNode firstWeek = listEvents(userSession, boardId, "2026-12-21", "2026-12-27");
        org.junit.jupiter.api.Assertions.assertEquals(8, firstWeek.size());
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
        assertDutyDates(followingWeek, "Weekly duty", List.of("2026-12-30"));
        assertDutyDates(followingWeek, "One-time event", List.of());
        org.junit.jupiter.api.Assertions.assertTrue(findEvent(followingWeek, "Weekly duty").get("assignedUserName").isNull());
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
