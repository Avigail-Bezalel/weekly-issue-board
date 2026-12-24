package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.List;
import java.util.UUID;

public record DutyTemplateRequest(
    @NotBlank @Size(max = 180) String title,
    @NotNull String recurrence,
    DayOfWeek weekday,
    List<DayOfWeek> weekdays,
    LocalTime startTime,
    LocalTime endTime,
    String period,
    UUID defaultAssigneeId
) {}
