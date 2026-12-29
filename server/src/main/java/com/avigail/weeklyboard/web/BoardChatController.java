package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.BoardAccessService;
import com.avigail.weeklyboard.service.CalendarEventService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/boards/{boardId}/chat")
public class BoardChatController {
    public record Turn(@Pattern(regexp="user|assistant") @NotNull String role, @NotBlank @Size(max=4000) String content) {}
    public record Chat(@NotNull LocalDate today, @NotEmpty @Size(max=24) List<@Valid @NotNull Turn> turns,
                       @Valid Draft previous) {}
    public record Draft(@NotBlank @Size(max=180) String title, @NotNull LocalDate date,
                        @NotNull LocalTime startTime, @NotNull LocalTime endTime, boolean weekly) {}
    public record Reply(String text, Draft draft) {}
    private final BoardAccessService access;
    private final CalendarEventService events;
    private final ObjectMapper json;
    private final RestClient client;
    private final String key;

    public BoardChatController(BoardAccessService access, CalendarEventService events, ObjectMapper json,
            RestClient.Builder builder, @Value("${GROQ_API_KEY:}") String key) {
        this.access = access;
        this.events = events;
        this.json = json;
        this.key = key;
        this.client = builder.baseUrl("https://api.groq.com/openai/v1").build();
    }

    @PostMapping
    public Reply chat(@PathVariable UUID boardId, @AuthenticationPrincipal AccountPrincipal user,
                      @Valid @RequestBody Chat chat) {
        access.requireAccess(user.getId(), boardId);
        var last = chat.turns().getLast();
        if (!last.role().equals("user")) throw new IllegalArgumentException("Expected a user message");
        var details = new ChatEventDetails(chat);
        var local = details.answer();
        if (local != null) return local;
        if (key.isBlank()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "GROQ_API_KEY missing");
        var messages = new ArrayList<Map<String,String>>();
        messages.add(Map.of("role","system","content","""
            You help with a weekly board. Reply in the user's language. Return one JSON object.
            For help, explanations, ambiguous requests or missing details return {"action":"reply","text":"..."}.
            Explain what a quoted command does without running it. Board supports creating an event, viewing
            the day's schedule, assigning board members in the event form, printing and sharing the week.
            For a day's schedule return {"action":"list","date":"YYYY-MM-DD"}.
            For an explicitly requested event, collect title, date, start and end (or duration).
            Copy the title verbatim from the user's words, including Hebrew prefixes. Never paraphrase it.
            Use the user's local date below. Convert evening hours to 24-hour time. 8:00 בערב is 20:00.
            For weekly repetition use the same date and weekday, with weekly true, without asking about an end date.
            Ask only for missing or ambiguous fields. Remember corrections and pending details across help questions.
            Once complete return {"action":"draft","title":"...","date":"YYYY-MM-DD","startTime":"HH:mm","endTime":"HH:mm","weekly":false}.
            The user saves in the board form. Never claim you saved anything. Today is
            """ + chat.today() + " (" + chat.today().getDayOfWeek() + "). " + details.hints()));
        chat.turns().forEach(t -> messages.add(Map.of("role",t.role(),"content",t.content())));
        JsonNode plan;
        try {
            var answer = client.post().uri("/chat/completions").headers(h -> h.setBearerAuth(key))
                .body(Map.of("model","openai/gpt-oss-20b","messages",messages,"response_format",Map.of("type","json_object")))
                .retrieve().body(JsonNode.class);
            plan = json.readTree(answer.path("choices").path(0).path("message").path("content").asText());
        } catch (Exception ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Model unavailable");
        }
        return resolve(plan, user.getId(), boardId, last.content().matches("(?s).*[א-ת].*"), details);
    }

    Reply resolve(JsonNode plan, UUID user, UUID board, boolean he) {
        return resolve(plan, user, board, he, null);
    }

    Reply resolve(JsonNode plan, UUID user, UUID board, boolean he, ChatEventDetails details) {
        try {
            switch (plan.path("action").asText()) {
                case "list" -> {
                    var day = details != null && details.date != null ? details.date : LocalDate.parse(plan.required("date").asText());
                    var items = events.list(user, board, day, day);
                    var lines = items.stream().map(e -> e.startTime() + "–" + e.endTime() + " " + e.title()).toList();
                    return new Reply(day + "\n" + (lines.isEmpty() ? (he ? "אין אירועים." : "No events.") : String.join("\n",lines)), null);
                }
                case "draft" -> {
                    var draft = new Draft(plan.required("title").asText().strip(), LocalDate.parse(plan.required("date").asText()),
                        LocalTime.parse(plan.required("startTime").asText()), LocalTime.parse(plan.required("endTime").asText()),
                        plan.path("weekly").asBoolean());
                    if (details != null) draft = details.correct(draft);
                    return preview(draft, he);
                }
                case "reply" -> { return new Reply(plan.required("text").asText(), null); }
                default -> throw new IllegalArgumentException();
            }
        } catch (IllegalArgumentException | DateTimeException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Invalid model response");
        }
    }

    static Reply preview(Draft draft, boolean he) {
        if (draft.title().isBlank() || draft.title().length() > 180)
            return new Reply(he ? "מה שם האירוע?" : "What is the event title?", null);
        if (!draft.endTime().isAfter(draft.startTime()))
            return new Reply(he ? "מתי האירוע מסתיים?" : "When does the event end?", null);
        var locale = he ? Locale.forLanguageTag("he-IL") : Locale.ENGLISH;
        var weekday = draft.date().getDayOfWeek().getDisplayName(java.time.format.TextStyle.FULL, locale);
        var repeat = draft.weekly() ? (he ? " · כל שבוע" : " · Weekly") : "";
        var text = (he ? "טיוטה לשמירה: " : "Ready to review: ") + draft.title() + " · " + weekday
            + " \u2066" + draft.date() + " " + draft.startTime() + "–" + draft.endTime() + "\u2069" + repeat;
        return new Reply(text, draft);
    }
}
