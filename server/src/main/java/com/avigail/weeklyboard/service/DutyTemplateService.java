package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.DutyTemplateResponse;
import com.avigail.weeklyboard.dto.DutyTemplateRequest;
import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.model.CalendarEvent;
import com.avigail.weeklyboard.model.DutyTemplate;
import com.avigail.weeklyboard.repository.AppUserRepository;
import com.avigail.weeklyboard.repository.BoardMembershipRepository;
import com.avigail.weeklyboard.repository.DutyTemplateRepository;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DutyTemplateService {
    private final DutyTemplateRepository templates;
    private final BoardAccessService boardAccess;
    private final AppUserRepository users;
    private final BoardMembershipRepository memberships;

    public DutyTemplateService(DutyTemplateRepository templates, BoardAccessService boardAccess,
                               AppUserRepository users, BoardMembershipRepository memberships) {
        this.templates = templates;
        this.boardAccess = boardAccess;
        this.users = users;
        this.memberships = memberships;
    }

    @Transactional
    public DutyTemplateResponse create(UUID userId, UUID boardId, DutyTemplateRequest request) {
        var board = boardAccess.requireAccess(userId, boardId);
        CalendarEvent.Recurrence recurrence;
        CalendarEvent.Period period = null;
        try {
            recurrence = CalendarEvent.Recurrence.valueOf(request.recurrence().toUpperCase(Locale.ROOT));
            if (request.period() != null) {
                period = CalendarEvent.Period.valueOf(request.period().toUpperCase(Locale.ROOT));
            }
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Invalid duty schedule or period.");
        }
        if (request.startTime() != null && request.endTime() != null
            && !request.endTime().isAfter(request.startTime())) {
            throw new IllegalArgumentException("End time must be after start time.");
        }
        final CalendarEvent.Period selectedPeriod = period;
        var weekday = recurrence == CalendarEvent.Recurrence.WEEKLY ? request.weekday() : null;
        var weekdays = request.weekdays() == null ? List.<java.time.DayOfWeek>of()
            : request.weekdays().stream().distinct().toList();
        if (weekdays.contains(null) || recurrence == CalendarEvent.Recurrence.DAILY
            && weekdays.contains(java.time.DayOfWeek.SATURDAY)) {
            throw new IllegalArgumentException("Choose valid duty days.");
        }
        boolean duplicate = templates.findAllByBoard_IdOrderByKeyAsc(boardId).stream().anyMatch(existing ->
            existing.getTitle().trim().equalsIgnoreCase(request.title().trim())
                && existing.getRecurrence() == recurrence
                && java.util.Objects.equals(existing.getWeekday(), weekday)
                && existing.getWeekdays().equals(weekdays)
                && java.util.Objects.equals(existing.getStartTime(), request.startTime())
                && java.util.Objects.equals(existing.getEndTime(), request.endTime())
                && java.util.Objects.equals(existing.getPeriod(), selectedPeriod)
        );
        if (duplicate) {
            throw new IllegalArgumentException("This duty is already in the list.");
        }
        AppUser assignee = null;
        if (request.defaultAssigneeId() != null) {
            assignee = users.findById(request.defaultAssigneeId())
                .orElseThrow(() -> new IllegalArgumentException("Assigned user not found."));
            if (!assignee.isEnabled() || !memberships.existsByUser_IdAndBoard_Id(assignee.getId(), boardId)) {
                throw new IllegalArgumentException("Assigned user must be an active board member.");
            }
        }
        DutyTemplate template = new DutyTemplate(board, UUID.randomUUID().toString(),
            request.title().trim(), recurrence,
            weekday,
            request.startTime(), request.endTime(), period, assignee);
        template.setWeekdays(weekdays);
        return toResponse(templates.save(template));
    }

    @Transactional(readOnly = true)
    public List<DutyTemplateResponse> list(UUID userId, UUID boardId) {
        boardAccess.requireAccess(userId, boardId);
        return templates.findAllByBoard_IdOrderByKeyAsc(boardId).stream()
            .map(this::toResponse)
            .toList();
    }

    private DutyTemplateResponse toResponse(DutyTemplate template) {
        return new DutyTemplateResponse(
            template.getId(),
            template.getKey(),
            template.getTitle(),
            template.getRecurrence().name().toLowerCase(Locale.ROOT),
            template.getWeekday() == null ? null : template.getWeekday().name().toLowerCase(Locale.ROOT),
            template.getWeekdays(),
            template.getStartTime(),
            template.getEndTime(),
            template.getPeriod() == null
                ? null
                : template.getPeriod().name().toLowerCase(Locale.ROOT),
            template.getDefaultAssignee() == null ? null : template.getDefaultAssignee().getId(),
            template.getDefaultAssignee() == null ? null : template.getDefaultAssignee().getDisplayName()
        );
    }
}
