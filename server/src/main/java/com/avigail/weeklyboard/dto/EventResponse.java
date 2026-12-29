package com.avigail.weeklyboard.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.DayOfWeek;
import java.util.List;
import java.util.UUID;

public record EventResponse(
    UUID id,
    UUID boardId,
    String title,
    LocalDate date,
    LocalTime startTime,
    LocalTime endTime,
    String period,
    String recurrence,
    List<DayOfWeek> weekdays,
    String color,
    UUID creatorId,
    String creatorName,
    UUID assignedUserId,
    String assignedUserName,
    UUID seriesAssigneeId,
    LocalDate seriesStartDate,
    LocalDate endDate,
    boolean duty,
    List<EventParticipantResponse> participants,
    Conflict conflict,
    Instant createdAt,
    Instant updatedAt
) {
    public record Conflict(LocalDate date, String userName, String title) {
    }
}
