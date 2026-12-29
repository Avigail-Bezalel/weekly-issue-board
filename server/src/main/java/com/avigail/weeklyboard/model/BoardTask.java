package com.avigail.weeklyboard.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
public class BoardTask {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    public UUID id;
    @Column(nullable = false) public UUID boardId;
    @Column(nullable = false, length = 200) public String title;
    public java.time.LocalDate weekStart;
    public UUID assigneeId;
    public Boolean recurring;
    public Boolean removed;
    @ElementCollection(fetch = FetchType.EAGER)
    public java.util.Set<java.time.LocalDate> completedWeeks = new java.util.HashSet<>();
    public boolean done;
    @Column(nullable = false) public Instant createdAt = Instant.now();
}
