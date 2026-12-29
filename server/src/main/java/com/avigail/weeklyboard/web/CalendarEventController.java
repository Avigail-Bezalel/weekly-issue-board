package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.dto.EventRequest;
import com.avigail.weeklyboard.dto.EventResponse;
import com.avigail.weeklyboard.dto.OccurrenceAssignmentRequest;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.CalendarEventService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/boards/{boardId}/events")
public class CalendarEventController {
    private final CalendarEventService events;

    public record MoveOccurrenceRequest(@NotNull @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate targetDate) {}

    public CalendarEventController(CalendarEventService events) {
        this.events = events;
    }

    @GetMapping
    public List<EventResponse> list(
        @PathVariable UUID boardId,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate start,
        @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate end,
        Authentication authentication
    ) {
        return events.list(principal(authentication).getId(), boardId, start, end);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public EventResponse create(
        @PathVariable UUID boardId,
        @Valid @RequestBody EventRequest request,
        Authentication authentication
    ) {
        return events.create(principal(authentication).getId(), boardId, request);
    }

    @PutMapping("/{eventId}")
    public EventResponse update(
        @PathVariable UUID boardId,
        @PathVariable UUID eventId,
        @Valid @RequestBody EventRequest request,
        Authentication authentication
    ) {
        return events.update(principal(authentication).getId(), boardId, eventId, request);
    }

    @DeleteMapping("/{eventId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
        @PathVariable UUID boardId,
        @PathVariable UUID eventId,
        Authentication authentication
    ) {
        events.delete(principal(authentication).getId(), boardId, eventId);
    }

    @DeleteMapping("/{eventId}/occurrences/{date}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteOccurrence(
        @PathVariable UUID boardId,
        @PathVariable UUID eventId,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @RequestParam(defaultValue = "false") boolean fromThisDay,
        Authentication authentication
    ) {
        events.deleteOccurrence(principal(authentication).getId(), boardId, eventId, date, fromThisDay);
    }

    @PutMapping("/{eventId}/occurrences/{date}/assignee")
    public EventResponse assignOccurrence(
        @PathVariable UUID boardId,
        @PathVariable UUID eventId,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @RequestBody OccurrenceAssignmentRequest request,
        Authentication authentication
    ) {
        return events.assignOccurrence(
            principal(authentication).getId(), boardId, eventId, date, request.assignedUserId()
        );
    }

    @PutMapping("/{eventId}/occurrences/{date}")
    public EventResponse updateOccurrence(
        @PathVariable UUID boardId,
        @PathVariable UUID eventId,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody EventRequest request,
        Authentication authentication
    ) {
        return events.updateOccurrence(principal(authentication).getId(), boardId, eventId, date, request);
    }

    @PutMapping("/{eventId}/occurrences/{date}/move")
    public EventResponse moveOccurrence(
        @PathVariable UUID boardId,
        @PathVariable UUID eventId,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
        @Valid @RequestBody MoveOccurrenceRequest request,
        Authentication authentication
    ) {
        return events.moveOccurrence(principal(authentication).getId(), boardId, eventId, date, request.targetDate());
    }

    private AccountPrincipal principal(Authentication authentication) {
        return (AccountPrincipal) authentication.getPrincipal();
    }
}
