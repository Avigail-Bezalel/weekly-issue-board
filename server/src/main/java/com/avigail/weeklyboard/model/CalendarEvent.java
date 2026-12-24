package com.avigail.weeklyboard.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.DayOfWeek;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "calendar_events")
public class CalendarEvent {
    public enum Period {
        MORNING, LUNCH, EVENING
    }

    public enum Recurrence {
        DAILY, WEEKLY
    }

    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Board board;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private AppUser creator;

    @ManyToOne(fetch = FetchType.LAZY)
    private AppUser defaultAssignee;

    @Column(nullable = false, length = 180)
    private String description;

    @Column(nullable = false)
    private LocalDate eventDate;

    @Column(nullable = false)
    private LocalTime startTime;

    @Column(nullable = false)
    private LocalTime endTime;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Period period;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private Recurrence recurrence;

    @Column(length = 7)
    private String color;

    private Boolean skipFriday;

    @Column(length = 80)
    private String weekdays;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant updatedAt;

    @Version
    private long version;

    protected CalendarEvent() {
    }

    public CalendarEvent(Board board, AppUser creator, String description, LocalDate eventDate,
                         LocalTime startTime, LocalTime endTime, Period period, Recurrence recurrence,
                         AppUser defaultAssignee, String color) {
        this.id = UUID.randomUUID();
        this.board = board;
        this.creator = creator;
        this.createdAt = Instant.now();
        update(description, eventDate, startTime, endTime, period, recurrence, defaultAssignee, color);
    }

    public void update(String description, LocalDate eventDate, LocalTime startTime,
                       LocalTime endTime, Period period, Recurrence recurrence, AppUser defaultAssignee, String color) {
        this.description = description;
        this.eventDate = eventDate;
        this.startTime = startTime;
        this.endTime = endTime;
        this.period = period;
        this.recurrence = recurrence;
        this.defaultAssignee = defaultAssignee;
        this.color = color;
        this.updatedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public Board getBoard() { return board; }
    public AppUser getCreator() { return creator; }
    public AppUser getDefaultAssignee() { return defaultAssignee; }
    public void setDefaultAssignee(AppUser defaultAssignee) { this.defaultAssignee = defaultAssignee; }
    public String getDescription() { return description; }
    public LocalDate getEventDate() { return eventDate; }
    public LocalTime getStartTime() { return startTime; }
    public LocalTime getEndTime() { return endTime; }
    public Period getPeriod() { return period; }
    public Recurrence getRecurrence() { return recurrence; }
    public String getColor() { return color; }
    public boolean isSkipFriday() { return Boolean.TRUE.equals(skipFriday); }
    public void setSkipFriday(boolean skipFriday) { this.skipFriday = skipFriday; }
    public List<DayOfWeek> getWeekdays() {
        return weekdays == null || weekdays.isBlank() ? List.of()
            : Arrays.stream(weekdays.split(",")).map(DayOfWeek::valueOf).toList();
    }
    public void setWeekdays(List<DayOfWeek> weekdays) {
        this.weekdays = weekdays == null || weekdays.isEmpty() ? null
            : weekdays.stream().distinct().map(DayOfWeek::name).collect(java.util.stream.Collectors.joining(","));
    }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
