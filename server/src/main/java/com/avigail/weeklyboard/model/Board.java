package com.avigail.weeklyboard.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.util.UUID;

@Entity
@Table(name = "boards", indexes = @Index(name = "idx_boards_key", columnList = "board_key", unique = true))
public class Board {
    @Id
    private UUID id;

    @Column(name = "board_key", nullable = false, length = 40)
    private String key;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(nullable = false)
    private boolean privateBoard;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private AppUser owner;

    protected Board() {
    }

    public Board(String key, String name, boolean privateBoard, AppUser owner) {
        this.id = UUID.randomUUID();
        this.key = key;
        this.name = name;
        this.privateBoard = privateBoard;
        this.owner = owner;
    }

    public UUID getId() { return id; }
    public String getKey() { return key; }
    public String getName() { return name; }
    public boolean isPrivateBoard() { return privateBoard; }
    public AppUser getOwner() { return owner; }
    public void setOwner(AppUser owner) { this.owner = owner; }
}
