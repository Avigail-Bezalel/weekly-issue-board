package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.DayOfWeek;
import java.util.List;
import java.util.UUID;

public record EventRequest(
    @NotBlank @Size(max = 180) String title,
    @NotNull LocalDate date,
    @NotNull LocalTime startTime,
    @NotNull LocalTime endTime,
    @Pattern(regexp = "^(?i:MORNING|LUNCH|EVENING)$") String period,
    @Pattern(regexp = "^(?i:DAILY|WEEKLY|RANGE)$") String recurrence,
    LocalDate endDate,
    Boolean duty,
    UUID assignedUserId,
    @Pattern(regexp = "^#[0-9a-fA-F]{6}$") String color,
    List<DayOfWeek> weekdays,
    @Size(max = 50) List<@NotNull UUID> participantIds
) {
}
