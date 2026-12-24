package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.EventRequest;
import com.avigail.weeklyboard.dto.EventResponse;
import com.avigail.weeklyboard.model.DutyOccurrenceAssignment;
import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.model.Board;
import com.avigail.weeklyboard.model.CalendarEvent;
import com.avigail.weeklyboard.repository.AppUserRepository;
import com.avigail.weeklyboard.repository.BoardMembershipRepository;
import com.avigail.weeklyboard.repository.CalendarEventRepository;
import com.avigail.weeklyboard.repository.DutyOccurrenceAssignmentRepository;
import java.time.LocalDate;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CalendarEventService {
    private final CalendarEventRepository events;
    private final DutyOccurrenceAssignmentRepository assignments;
    private final AppUserRepository users;
    private final BoardMembershipRepository memberships;
    private final BoardAccessService boardAccess;

    public CalendarEventService(
        CalendarEventRepository events,
        DutyOccurrenceAssignmentRepository assignments,
        AppUserRepository users,
        BoardMembershipRepository memberships,
        BoardAccessService boardAccess
    ) {
        this.events = events;
        this.assignments = assignments;
        this.users = users;
        this.memberships = memberships;
        this.boardAccess = boardAccess;
    }

    @Transactional(readOnly = true)
    public List<EventResponse> list(UUID userId, UUID boardId, LocalDate start, LocalDate end) {
        if (end.isBefore(start) || end.isAfter(start.plusDays(6))) {
            throw new IllegalArgumentException("The requested date range must be one calendar week or less.");
        }
        boardAccess.requireAccess(userId, boardId);
        List<EventOccurrence> occurrences = new ArrayList<>();
        events.findAllByBoard_IdAndRecurrenceIsNullAndEventDateBetweenOrderByEventDateAscStartTimeAsc(
                boardId, start, end)
            .forEach(event -> occurrences.add(new EventOccurrence(event, event.getEventDate())));
        events.findAllByBoard_IdAndRecurrenceIsNotNullAndEventDateLessThanEqualOrderByEventDateAscStartTimeAsc(
                boardId, end)
            .forEach(event -> addOccurrences(occurrences, event, start, end));

        List<UUID> eventIds = occurrences.stream()
            .map(occurrence -> occurrence.event().getId())
            .distinct()
            .toList();
        Map<OccurrenceKey, DutyOccurrenceAssignment> assignmentByOccurrence = new HashMap<>();
        if (!eventIds.isEmpty()) {
            assignments.findAllByEvent_IdInAndOccurrenceDateBetween(eventIds, start, end)
                .forEach(assignment -> assignmentByOccurrence.put(
                    new OccurrenceKey(assignment.getEvent().getId(), assignment.getOccurrenceDate()),
                    assignment
                ));
        }

        return occurrences.stream()
            .filter(occurrence -> {
                DutyOccurrenceAssignment assignment = assignmentByOccurrence.get(
                    new OccurrenceKey(occurrence.event().getId(), occurrence.date()));
                return assignment == null || !assignment.isExcluded();
            })
            .sorted(Comparator.comparing(EventOccurrence::date)
                .thenComparing(occurrence -> occurrence.event().getStartTime()))
            .map(occurrence -> {
                DutyOccurrenceAssignment assignment = assignmentByOccurrence.get(
                    new OccurrenceKey(occurrence.event().getId(), occurrence.date())
                );
                AppUser assignedUser = assignment == null
                    ? occurrence.event().getDefaultAssignee()
                    : assignment.getAssignedUser();
                return toResponse(occurrence.event(), occurrence.date(), assignedUser, assignment);
            })
            .toList();
    }

    @Transactional
    public EventResponse create(UUID userId, UUID boardId, EventRequest request) {
        AppUser creator = requireUser(userId);
        Board board = boardAccess.requireAccess(userId, boardId);
        validateTimes(request.startTime(), request.endTime());
        AppUser assignee = requireAssignee(request.assignedUserId(), boardId);
        CalendarEvent event = new CalendarEvent(
            board,
            creator,
            request.title().trim(),
            request.date(),
            request.startTime(),
            request.endTime(),
            parsePeriod(request.period()),
            parseRecurrence(request.recurrence()),
            assignee,
            request.color()
        );
        event.setWeekdays(validateWeekdays(request.weekdays(), event.getRecurrence()));
        return toResponse(events.save(event));
    }

    @Transactional
    public EventResponse update(UUID userId, UUID boardId, UUID eventId, EventRequest request) {
        CalendarEvent event = requireEvent(boardId, eventId, userId);
        validateTimes(request.startTime(), request.endTime());
        CalendarEvent.Recurrence recurrence = parseRecurrence(request.recurrence());
        AppUser assignee = requireAssignee(request.assignedUserId(), boardId);
        if (!event.getEventDate().equals(request.date()) || event.getRecurrence() != recurrence
            || request.weekdays() != null && !event.getWeekdays().equals(request.weekdays().stream().distinct().toList())) {
            assignments.deleteAllByEvent_Id(eventId);
        }
        event.update(
            request.title().trim(),
            request.date(),
            request.startTime(),
            request.endTime(),
            parsePeriod(request.period()),
            recurrence,
            assignee,
            request.color()
        );
        event.setWeekdays(validateWeekdays(request.weekdays(), recurrence));
        return toResponse(event);
    }

    @Transactional
    public EventResponse updateOccurrence(UUID userId, UUID boardId, UUID eventId,
                                          LocalDate date, EventRequest request) {
        boardAccess.requireAccess(userId, boardId);
        CalendarEvent event = events.findByIdAndBoard_Id(eventId, boardId)
            .orElseThrow(() -> new NoSuchElementException("Event not found."));
        if (!isOccurrence(event, date)) {
            throw new IllegalArgumentException("The selected date is not part of this duty.");
        }
        validateTimes(request.startTime(), request.endTime());
        AppUser assignee = requireAssignee(request.assignedUserId(), boardId);
        DutyOccurrenceAssignment assignment = assignments.findByEvent_IdAndOccurrenceDate(eventId, date)
            .orElseGet(() -> new DutyOccurrenceAssignment(event, date, assignee));
        if (assignment.isExcluded()) {
            throw new IllegalArgumentException("This duty was removed on the selected date.");
        }
        assignment.overrideDetails(request.title().trim(), request.startTime(), request.endTime(),
            parsePeriod(request.period()).name(), request.color(), assignee);
        assignments.save(assignment);
        return toResponse(event, date, assignee, assignment);
    }

    @Transactional
    public void delete(UUID userId, UUID boardId, UUID eventId) {
        CalendarEvent event = requireEvent(boardId, eventId, userId);
        assignments.deleteAllByEvent_Id(eventId);
        events.delete(event);
    }

    @Transactional
    public void deleteOccurrence(UUID userId, UUID boardId, UUID eventId, LocalDate date) {
        CalendarEvent event = requireEvent(boardId, eventId, userId);
        if (!isOccurrence(event, date)) {
            throw new IllegalArgumentException("The selected date is not part of this duty.");
        }
        DutyOccurrenceAssignment assignment = assignments.findByEvent_IdAndOccurrenceDate(eventId, date)
            .orElseGet(() -> new DutyOccurrenceAssignment(event, date, null));
        assignment.exclude();
        assignments.save(assignment);
    }

    @Transactional
    public EventResponse assignOccurrence(
        UUID userId, UUID boardId, UUID eventId, LocalDate date, UUID assignedUserId
    ) {
        boardAccess.requireAccess(userId, boardId);
        CalendarEvent event = events.findByIdAndBoard_Id(eventId, boardId)
            .orElseThrow(() -> new NoSuchElementException("Event not found."));
        if (!isOccurrence(event, date)) {
            throw new IllegalArgumentException("The selected date is not part of this duty.");
        }
        if (assignments.findByEvent_IdAndOccurrenceDate(eventId, date)
            .map(DutyOccurrenceAssignment::isExcluded).orElse(false)) {
            throw new IllegalArgumentException("This duty was removed on the selected date.");
        }
        AppUser assignee = requireAssignee(assignedUserId, boardId);
        DutyOccurrenceAssignment assignment = assignments.findByEvent_IdAndOccurrenceDate(eventId, date)
            .orElseGet(() -> new DutyOccurrenceAssignment(event, date, assignee));
        assignment.assign(assignee);
        assignments.save(assignment);
        return toResponse(event, date, assignee, assignment);
    }

    private CalendarEvent requireEvent(UUID boardId, UUID eventId, UUID userId) {
        boardAccess.requireAccess(userId, boardId);
        CalendarEvent event = events.findByIdAndBoard_Id(eventId, boardId)
            .orElseThrow(() -> new NoSuchElementException("Event not found."));
        if (!event.getCreator().getId().equals(userId)) {
            throw new AccessDeniedException("You can only change events that you created.");
        }
        return event;
    }

    private AppUser requireUser(UUID userId) {
        return users.findById(userId).orElseThrow(() -> new NoSuchElementException("Account not found."));
    }

    private AppUser requireAssignee(UUID assigneeId, UUID boardId) {
        if (assigneeId == null) {
            return null;
        }
        AppUser assignee = requireUser(assigneeId);
        if (!assignee.isEnabled() || !memberships.existsByUser_IdAndBoard_Id(assigneeId, boardId)) {
            throw new IllegalArgumentException("The assigned user must be an active member of this board.");
        }
        return assignee;
    }

    private void validateTimes(LocalTime start, LocalTime end) {
        if (!end.isAfter(start)) {
            throw new IllegalArgumentException("End time must be after start time.");
        }
    }

    private CalendarEvent.Period parsePeriod(String period) {
        try {
            return CalendarEvent.Period.valueOf(period.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("The time-of-day section is not supported.");
        }
    }

    private CalendarEvent.Recurrence parseRecurrence(String recurrence) {
        if (recurrence == null) {
            return null;
        }
        try {
            return CalendarEvent.Recurrence.valueOf(recurrence.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("The recurrence schedule is not supported.");
        }
    }

    private List<DayOfWeek> validateWeekdays(List<DayOfWeek> weekdays, CalendarEvent.Recurrence recurrence) {
        if (recurrence == null) return List.of();
        if (weekdays == null || weekdays.isEmpty()) return List.of();
        if (weekdays.contains(null) || (recurrence == CalendarEvent.Recurrence.DAILY
            && weekdays.contains(DayOfWeek.SATURDAY))) {
            throw new IllegalArgumentException("Choose valid days; daily duties do not run on Saturday.");
        }
        return weekdays.stream().distinct().toList();
    }

    private void addOccurrences(
        List<EventOccurrence> occurrences, CalendarEvent event, LocalDate start, LocalDate end
    ) {
        LocalDate occurrence = event.getEventDate().isAfter(start) ? event.getEventDate() : start;
        while (!occurrence.isAfter(end)) {
            if (isOccurrence(event, occurrence)) occurrences.add(new EventOccurrence(event, occurrence));
            occurrence = occurrence.plusDays(1);
        }
    }

    private boolean isOccurrence(CalendarEvent event, LocalDate date) {
        if (event.getRecurrence() == null || date.isBefore(event.getEventDate())) {
            return false;
        }
        if (!event.getWeekdays().isEmpty()) {
            return event.getWeekdays().contains(date.getDayOfWeek())
                && !(event.isSkipFriday() && date.getDayOfWeek() == DayOfWeek.FRIDAY);
        }
        return event.getRecurrence() == CalendarEvent.Recurrence.DAILY
            ? date.getDayOfWeek() != DayOfWeek.SATURDAY
                && !(event.isSkipFriday() && date.getDayOfWeek() == DayOfWeek.FRIDAY)
            : event.getEventDate().getDayOfWeek() == date.getDayOfWeek();
    }

    private EventResponse toResponse(CalendarEvent event) {
        return toResponse(event, event.getEventDate(), event.getDefaultAssignee());
    }

    private EventResponse toResponse(CalendarEvent event, LocalDate occurrenceDate) {
        return toResponse(event, occurrenceDate, event.getDefaultAssignee());
    }

    private EventResponse toResponse(CalendarEvent event, LocalDate occurrenceDate, AppUser assignedUser) {
        return toResponse(event, occurrenceDate, assignedUser, null);
    }

    private EventResponse toResponse(CalendarEvent event, LocalDate occurrenceDate, AppUser assignedUser,
                                     DutyOccurrenceAssignment assignment) {
        boolean overridden = assignment != null && assignment.getOverrideTitle() != null;
        return new EventResponse(
            event.getId(),
            event.getBoard().getId(),
            overridden ? assignment.getOverrideTitle() : event.getDescription(),
            occurrenceDate,
            overridden ? assignment.getOverrideStartTime() : event.getStartTime(),
            overridden ? assignment.getOverrideEndTime() : event.getEndTime(),
            overridden ? assignment.getOverridePeriod().toLowerCase(Locale.ROOT)
                : event.getPeriod().name().toLowerCase(Locale.ROOT),
            event.getRecurrence() == null
                ? null
                : event.getRecurrence().name().toLowerCase(Locale.ROOT),
            event.getWeekdays(),
            overridden ? assignment.getOverrideColor() : event.getColor(),
            event.getCreator().getId(),
            event.getCreator().getDisplayName(),
            assignedUser == null ? null : assignedUser.getId(),
            assignedUser == null ? null : assignedUser.getDisplayName(),
            event.getDefaultAssignee() == null ? null : event.getDefaultAssignee().getId(),
            event.getEventDate(),
            event.getCreatedAt(),
            event.getUpdatedAt()
        );
    }

    private record EventOccurrence(CalendarEvent event, LocalDate date) {
    }

    private record OccurrenceKey(UUID eventId, LocalDate date) {
    }
}
