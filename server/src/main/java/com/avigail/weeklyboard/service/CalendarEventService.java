package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.EventRequest;
import com.avigail.weeklyboard.dto.EventParticipantResponse;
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
import java.time.temporal.TemporalAdjusters;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.TreeSet;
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
        List<Schedule> schedules = loadSchedules(boardId, start, end);
        Map<UUID, AppUser> participantsById = loadParticipants(schedules.stream()
            .map(schedule -> schedule.event().getParticipantIds())
            .flatMap(List::stream)
            .distinct()
            .toList());

        return start.datesUntil(end.plusDays(1))
            .flatMap(date -> {
                List<EventOccurrence> day = schedules.stream()
                    .map(schedule -> schedule.on(date))
                    .filter(Objects::nonNull)
                    .sorted(Comparator.comparing(EventOccurrence::startTime))
                    .toList();
                return day.stream().map(occurrence -> {
                    EventResponse.Conflict conflict = day.stream()
                        .map(other -> occurrence.conflictWith(other, participantsById))
                        .filter(Objects::nonNull)
                        .findFirst().orElse(null);
                    return toResponse(occurrence, participantsById, conflict);
                });
            })
            .toList();
    }

    private List<Schedule> loadSchedules(UUID boardId, LocalDate start, LocalDate end) {
        List<CalendarEvent> scheduled = events.findScheduledEvents(boardId, start, end);
        Map<UUID, Map<LocalDate, DutyOccurrenceAssignment>> overrides = new HashMap<>();
        if (!scheduled.isEmpty()) {
            List<UUID> ids = scheduled.stream().map(CalendarEvent::getId).toList();
            for (DutyOccurrenceAssignment assignment : assignments.findScheduledAssignments(ids, start, end)) {
                overrides.computeIfAbsent(assignment.getEvent().getId(), id -> new HashMap<>())
                    .put(assignment.getOccurrenceDate(), assignment);
            }
        }
        return scheduled.stream()
            .map(event -> new Schedule(event, overrides.getOrDefault(event.getId(), Map.of())))
            .toList();
    }

    @Transactional
    public EventResponse create(UUID userId, UUID boardId, EventRequest request) {
        AppUser creator = requireUser(userId);
        Board board = boardAccess.requireAccess(userId, boardId);
        validateTimes(request.startTime(), request.endTime());
        AppUser assignee = requireAssignee(request.assignedUserId(), boardId);
        List<UUID> participantIds = requireParticipants(request.participantIds(), boardId);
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
        applySchedule(event, request);
        event.setParticipantIds(participantIds);
        return savedResponse(events.save(event), null);
    }

    @Transactional
    public EventResponse update(UUID userId, UUID boardId, UUID eventId, EventRequest request) {
        CalendarEvent event = requireEvent(boardId, eventId, userId);
        validateTimes(request.startTime(), request.endTime());
        CalendarEvent.Recurrence recurrence = parseRecurrence(request.recurrence());
        AppUser assignee = requireAssignee(request.assignedUserId(), boardId);
        List<UUID> participantIds = requireParticipants(request.participantIds(), boardId);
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
        applySchedule(event, request);
        event.setParticipantIds(participantIds);
        return savedResponse(event, null);
    }

    @Transactional
    public EventResponse moveOccurrence(UUID userId, UUID boardId, UUID eventId,
                                        LocalDate sourceDate, LocalDate targetDate) {
        AppUser creator = requireUser(userId);
        Board board = boardAccess.requireAccess(userId, boardId);
        CalendarEvent original = events.findByIdAndBoard_Id(eventId, boardId)
            .orElseThrow(() -> new NoSuchElementException("Event not found."));
        if (original.getRecurrence() == null) {
            throw new IllegalArgumentException("Use the event update operation for a one-time event.");
        }
        if (!isOccurrence(original, sourceDate) || sourceDate.equals(targetDate)) {
            throw new IllegalArgumentException("The selected occurrence cannot be moved.");
        }

        DutyOccurrenceAssignment override = assignments.findByEvent_IdAndOccurrenceDate(eventId, sourceDate)
            .orElse(null);
        if (override != null && override.isExcluded()) {
            throw new IllegalArgumentException("This duty was removed on the selected date.");
        }

        String title = override != null && override.getOverrideTitle() != null
            ? override.getOverrideTitle() : original.getDescription();
        LocalTime startTime = override != null && override.getOverrideStartTime() != null
            ? override.getOverrideStartTime() : original.getStartTime();
        LocalTime endTime = override != null && override.getOverrideEndTime() != null
            ? override.getOverrideEndTime() : original.getEndTime();
        String period = override != null && override.getOverridePeriod() != null
            ? override.getOverridePeriod() : original.getPeriod().name();
        String color = override != null && override.getOverrideColor() != null
            ? override.getOverrideColor() : original.getColor();
        AppUser assignee = override != null && override.getAssignedUser() != null
            ? override.getAssignedUser() : original.getDefaultAssignee();

        CalendarEvent moved = new CalendarEvent(
            board, creator, title, targetDate, startTime, endTime,
            CalendarEvent.Period.valueOf(period), null, assignee, color
        );
        moved.setSchedule(null, original.isDuty());
        moved.setParticipantIds(original.getParticipantIds());
        moved = events.save(moved);

        DutyOccurrenceAssignment exclusion = override != null
            ? override : new DutyOccurrenceAssignment(original, sourceDate, assignee);
        exclusion.exclude();
        assignments.save(exclusion);

        return savedResponse(moved, null);
    }

    @Transactional
    public EventResponse updateOccurrence(UUID userId, UUID boardId, UUID eventId,
                                          LocalDate date, EventRequest request) {
        CalendarEvent event = requireEvent(boardId, eventId, userId);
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
        return savedResponse(event, date);
    }

    @Transactional
    public void delete(UUID userId, UUID boardId, UUID eventId) {
        CalendarEvent event = requireEvent(boardId, eventId, userId);
        assignments.deleteAllByEvent_Id(eventId);
        events.delete(event);
    }

    @Transactional
    public void deleteOccurrence(UUID userId, UUID boardId, UUID eventId, LocalDate date, boolean fromThisDay) {
        CalendarEvent event = requireEvent(boardId, eventId, userId);
        if (!isOccurrence(event, date)) {
            throw new IllegalArgumentException("The selected date is not part of this duty.");
        }
        if (fromThisDay) {
            // Every supported schedule repeats within seven days.
            if (date.minusDays(7).datesUntil(date).noneMatch(day -> isOccurrence(event, day))) {
                delete(userId, boardId, eventId);
            } else {
                event.stopBefore(date);
                assignments.deleteAllByEvent_IdAndOccurrenceDateGreaterThanEqual(eventId, date);
            }
            return;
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
        if (event.isDuty() && event.getRecurrence() == null && event.getEventDate().equals(date)) {
            event.setDefaultAssignee(requireAssignee(assignedUserId, boardId));
            return savedResponse(event, date);
        }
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
        return savedResponse(event, date);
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

    private List<UUID> requireParticipants(List<UUID> participantIds, UUID boardId) {
        if (participantIds == null || participantIds.isEmpty()) {
            return List.of();
        }
        List<UUID> distinctIds = participantIds.stream().distinct().toList();
        Map<UUID, AppUser> selectedUsers = loadParticipants(distinctIds);
        for (UUID participantId : distinctIds) {
            AppUser participant = selectedUsers.get(participantId);
            if (participant == null || !participant.isEnabled()
                || !memberships.existsByUser_IdAndBoard_Id(participantId, boardId)) {
                throw new IllegalArgumentException("Each selected user must be an active member of this board.");
            }
        }
        return distinctIds;
    }

    private Map<UUID, AppUser> loadParticipants(List<UUID> participantIds) {
        Map<UUID, AppUser> participantsById = new HashMap<>();
        if (!participantIds.isEmpty()) {
            users.findAllById(participantIds).forEach(participant ->
                participantsById.put(participant.getId(), participant));
        }
        return participantsById;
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

    private void applySchedule(CalendarEvent event, EventRequest request) {
        boolean range = event.getRecurrence() == CalendarEvent.Recurrence.RANGE;
        if ((range && request.endDate() == null)
            || (request.endDate() != null && request.endDate().isBefore(request.date()))) {
            throw new IllegalArgumentException("The end date must be on or after the start date.");
        }
        if (event.getRecurrence() == null && request.endDate() != null) {
            throw new IllegalArgumentException("An end date requires a recurring event.");
        }
        event.setSchedule(request.endDate(), request.duty());
        List<DayOfWeek> weekdays = event.getRecurrence() == null
            ? List.of() : validateWeekdays(request.weekdays(), event.getRecurrence());
        if (request.endDate() != null && !weekdays.isEmpty() && weekdays.stream().noneMatch(day ->
            !request.date().with(TemporalAdjusters.nextOrSame(day)).isAfter(request.endDate()))) {
            throw new IllegalArgumentException("Choose at least one weekday within the date range.");
        }
        event.setWeekdays(weekdays);
    }

    private List<DayOfWeek> validateWeekdays(List<DayOfWeek> weekdays, CalendarEvent.Recurrence recurrence) {
        if (weekdays == null || weekdays.isEmpty()) return List.of();
        if (weekdays.stream().anyMatch(java.util.Objects::isNull) || (recurrence == CalendarEvent.Recurrence.DAILY
            && weekdays.contains(DayOfWeek.SATURDAY))) {
            throw new IllegalArgumentException("Choose valid days; daily duties do not run on Saturday.");
        }
        return weekdays.stream().distinct().toList();
    }

    private static boolean isOccurrence(CalendarEvent event, LocalDate date) {
        if (event.getRecurrence() == null || date.isBefore(event.getEventDate())
            || (event.getEndDate() != null && date.isAfter(event.getEndDate()))) {
            return false;
        }
        if (event.getRecurrence() == CalendarEvent.Recurrence.RANGE) {
            return event.getWeekdays().isEmpty() || event.getWeekdays().contains(date.getDayOfWeek());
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

    private EventResponse savedResponse(CalendarEvent event, LocalDate occurrenceDate) {
        boolean series = occurrenceDate == null && event.getRecurrence() != null;
        LocalDate start = occurrenceDate == null ? event.getEventDate() : occurrenceDate;
        List<Schedule> schedules = loadSchedules(event.getBoard().getId(), start, series ? event.getEndDate() : start);
        Schedule saved = schedules.stream().filter(schedule -> schedule.event().getId().equals(event.getId()))
            .findFirst().orElseThrow();
        Map<UUID, AppUser> participants = loadParticipants(event.getParticipantIds());
        EventResponse.Conflict conflict = schedules.stream()
            .filter(other -> !other.event().getId().equals(event.getId()))
            .map(other -> saved.firstConflict(other, start, series, participants))
            .filter(Objects::nonNull)
            .min(Comparator.comparing(EventResponse.Conflict::date)).orElse(null);
        EventOccurrence response = new EventOccurrence(event, start,
            occurrenceDate == null ? null : saved.overrides().get(start));
        return toResponse(response, participants, conflict);
    }

    private EventResponse toResponse(EventOccurrence occurrence, Map<UUID, AppUser> participantsById,
                                     EventResponse.Conflict conflict) {
        CalendarEvent event = occurrence.event();
        DutyOccurrenceAssignment assignment = occurrence.assignment();
        AppUser assignedUser = occurrence.assignedUser();
        boolean overridden = occurrence.overridden();
        return new EventResponse(
            event.getId(),
            event.getBoard().getId(),
            occurrence.title(),
            occurrence.date(),
            occurrence.startTime(),
            occurrence.endTime(),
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
            event.getEndDate(),
            event.isDuty(),
            event.getParticipantIds().stream()
                .map(participantId -> {
                    AppUser participant = participantsById.get(participantId);
                    if (participant == null) {
                        throw new IllegalStateException("Event references a participant that no longer exists.");
                    }
                    return new EventParticipantResponse(participantId, participant.getDisplayName());
                })
                .toList(),
            conflict,
            event.getCreatedAt(),
            event.getUpdatedAt()
        );
    }

    private record Schedule(CalendarEvent event, Map<LocalDate, DutyOccurrenceAssignment> overrides) {
        EventOccurrence on(LocalDate date) {
            boolean scheduled = event.getRecurrence() == null
                ? date.equals(event.getEventDate()) : isOccurrence(event, date);
            if (!scheduled) return null;
            DutyOccurrenceAssignment assignment = overrides.get(date);
            if (assignment != null && assignment.isExcluded()) return null;
            return new EventOccurrence(event, date, assignment);
        }

        EventResponse.Conflict firstConflict(Schedule other, LocalDate start, boolean series,
                                             Map<UUID, AppUser> participants) {
            if (!series || other.event.getRecurrence() == null) {
                LocalDate date = series ? other.event.getEventDate() : start;
                return conflictOn(other, date, participants);
            }

            // A full week covers every repeating pattern. Recheck on and after each exception
            // so an excluded or rescheduled occurrence cannot hide a later overlap.
            LocalDate first = other.event.getEventDate().isAfter(start) ? other.event.getEventDate() : start;
            Set<LocalDate> dates = new TreeSet<>();
            dates.add(first);
            dates.addAll(overrides.keySet());
            dates.addAll(other.overrides.keySet());
            for (LocalDate date : dates) {
                if (date.isBefore(first)) continue;
                for (int offset = 0; offset <= 7; offset++) {
                    EventResponse.Conflict conflict = conflictOn(other, date.plusDays(offset), participants);
                    if (conflict != null) return conflict;
                }
            }
            return null;
        }

        private EventResponse.Conflict conflictOn(Schedule other, LocalDate date, Map<UUID, AppUser> participants) {
            EventOccurrence current = on(date);
            EventOccurrence candidate = other.on(date);
            return current == null || candidate == null ? null : current.conflictWith(candidate, participants);
        }
    }

    private record EventOccurrence(CalendarEvent event, LocalDate date, DutyOccurrenceAssignment assignment) {
        boolean overridden() {
            return assignment != null && assignment.getOverrideTitle() != null;
        }

        String title() {
            return overridden() ? assignment.getOverrideTitle() : event.getDescription();
        }

        LocalTime startTime() {
            return overridden() ? assignment.getOverrideStartTime() : event.getStartTime();
        }

        LocalTime endTime() {
            return overridden() ? assignment.getOverrideEndTime() : event.getEndTime();
        }

        AppUser assignedUser() {
            return assignment == null ? event.getDefaultAssignee() : assignment.getAssignedUser();
        }

        private Set<UUID> userIds() {
            Set<UUID> ids = new LinkedHashSet<>(event.getParticipantIds());
            if (assignedUser() != null) ids.add(assignedUser().getId());
            if (!event.isDuty() || ids.isEmpty()) ids.add(event.getCreator().getId());
            return ids;
        }

        EventResponse.Conflict conflictWith(EventOccurrence other, Map<UUID, AppUser> participants) {
            if (event.getId().equals(other.event.getId())
                || !startTime().isBefore(other.endTime()) || !other.startTime().isBefore(endTime())) {
                return null;
            }
            Set<UUID> shared = userIds();
            shared.retainAll(other.userIds());
            if (shared.isEmpty()) return null;
            UUID id = shared.iterator().next();
            AppUser user = participants.get(id);
            if (user == null) user = id.equals(event.getCreator().getId()) ? event.getCreator() : assignedUser();
            return new EventResponse.Conflict(date, user.getDisplayName(), other.title());
        }
    }
}
