package com.avigail.weeklyboard.dto;

import java.time.LocalTime;
import java.time.DayOfWeek;
import java.util.List;
import java.util.UUID;

public record DutyTemplateResponse(
    UUID id,
    String key,
    String title,
    String recurrence,
    String weekday,
    List<DayOfWeek> weekdays,
    LocalTime startTime,
    LocalTime endTime,
    String period,
    UUID defaultAssigneeId,
    String defaultAssigneeName
) {
}
