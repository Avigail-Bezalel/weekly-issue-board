package com.avigail.weeklyboard.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@Entity
@Table(
    name = "duty_templates",
    uniqueConstraints = @UniqueConstraint(
        name = "uk_duty_template_board_key",
        columnNames = {"board_id", "template_key"}
    )
)
public class DutyTemplate {
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Board board;

    @Column(name = "template_key", nullable = false, length = 40)
    private String key;

    @Column(nullable = false, length = 180)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private CalendarEvent.Recurrence recurrence;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private DayOfWeek weekday;

    @Column(length = 80)
    private String weekdays;

    private LocalTime startTime;
    private LocalTime endTime;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private CalendarEvent.Period period;

    @ManyToOne(fetch = FetchType.LAZY)
    private AppUser defaultAssignee;

    protected DutyTemplate() {
    }

    public DutyTemplate(
        Board board,
        String key,
        String title,
        CalendarEvent.Recurrence recurrence,
        DayOfWeek weekday,
        LocalTime startTime,
        LocalTime endTime,
        CalendarEvent.Period period,
        AppUser defaultAssignee
    ) {
        this.id = UUID.randomUUID();
        this.board = board;
        this.key = key;
        this.title = title;
        this.recurrence = recurrence;
        this.weekday = weekday;
        this.startTime = startTime;
        this.endTime = endTime;
        this.period = period;
        this.defaultAssignee = defaultAssignee;
    }

    public UUID getId() { return id; }
    public Board getBoard() { return board; }
    public String getKey() { return key; }
    public String getTitle() { return title; }
    public CalendarEvent.Recurrence getRecurrence() { return recurrence; }
    public DayOfWeek getWeekday() { return weekday; }
    public List<DayOfWeek> getWeekdays() {
        return weekdays == null || weekdays.isBlank() ? List.of()
            : Arrays.stream(weekdays.split(",")).map(DayOfWeek::valueOf).toList();
    }
    public void setWeekdays(List<DayOfWeek> days) {
        weekdays = days == null || days.isEmpty() ? null
            : days.stream().distinct().map(DayOfWeek::name).collect(java.util.stream.Collectors.joining(","));
    }
    public LocalTime getStartTime() { return startTime; }
    public LocalTime getEndTime() { return endTime; }
    public CalendarEvent.Period getPeriod() { return period; }
    public AppUser getDefaultAssignee() { return defaultAssignee; }
    public void setDefaultAssignee(AppUser defaultAssignee) { this.defaultAssignee = defaultAssignee; }
    public void setSchedule(LocalTime startTime, LocalTime endTime, CalendarEvent.Period period) {
        this.startTime = startTime;
        this.endTime = endTime;
        this.period = period;
    }
}
