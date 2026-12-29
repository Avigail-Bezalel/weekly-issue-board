package com.avigail.weeklyboard.model;

import jakarta.persistence.*;
import java.time.LocalDate;
import java.util.UUID;

@Entity
@Table(indexes = @Index(columnList = "boardId,weekStart"))
public class BoardSticker {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    public UUID id;
    @Column(nullable = false, name = "boardId") public UUID boardId;
    @Column(nullable = false) public UUID creatorId;
    @Column(nullable = false, name = "weekStart") public LocalDate weekStart;
    @Column(nullable = false) public String symbol;
    public double x;
    public double y;

    protected BoardSticker() {}

    public BoardSticker(UUID boardId, UUID creatorId, LocalDate weekStart, String symbol, double x, double y) {
        this.boardId = boardId;
        this.creatorId = creatorId;
        this.weekStart = weekStart;
        this.symbol = symbol;
        this.x = x;
        this.y = y;
    }
}
