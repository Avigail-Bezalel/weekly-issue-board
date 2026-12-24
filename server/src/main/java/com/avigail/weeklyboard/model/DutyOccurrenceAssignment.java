package com.avigail.weeklyboard.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.UUID;

@Entity
@Table(
    name = "duty_occurrence_assignments",
    uniqueConstraints = @UniqueConstraint(
        name = "uk_duty_assignment_event_date",
        columnNames = {"event_id", "occurrence_date"}
    )
)
public class DutyOccurrenceAssignment {
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private CalendarEvent event;

    @Column(name = "occurrence_date", nullable = false)
    private LocalDate occurrenceDate;

    @ManyToOne(fetch = FetchType.LAZY)
    private AppUser assignedUser;

    private Boolean excluded;

    @Column(length = 180)
    private String overrideTitle;
    private LocalTime overrideStartTime;
    private LocalTime overrideEndTime;
    @Column(length = 10)
    private String overridePeriod;
    @Column(length = 7)
    private String overrideColor;

    protected DutyOccurrenceAssignment() {
    }

    public DutyOccurrenceAssignment(CalendarEvent event, LocalDate occurrenceDate, AppUser assignedUser) {
        this.id = UUID.randomUUID();
        this.event = event;
        this.occurrenceDate = occurrenceDate;
        this.assignedUser = assignedUser;
    }

    public AppUser getAssignedUser() { return assignedUser; }
    public CalendarEvent getEvent() { return event; }
    public LocalDate getOccurrenceDate() { return occurrenceDate; }

    public void assign(AppUser user) {
        this.assignedUser = user;
    }

    public boolean isExcluded() { return Boolean.TRUE.equals(excluded); }
    public void exclude() { this.excluded = true; }
    public String getOverrideTitle() { return overrideTitle; }
    public LocalTime getOverrideStartTime() { return overrideStartTime; }
    public LocalTime getOverrideEndTime() { return overrideEndTime; }
    public String getOverridePeriod() { return overridePeriod; }
    public String getOverrideColor() { return overrideColor; }
    public void overrideDetails(String title, LocalTime startTime, LocalTime endTime,
                                String period, String color, AppUser assignee) {
        this.overrideTitle = title;
        this.overrideStartTime = startTime;
        this.overrideEndTime = endTime;
        this.overridePeriod = period;
        this.overrideColor = color;
        this.assignedUser = assignee;
    }
}
