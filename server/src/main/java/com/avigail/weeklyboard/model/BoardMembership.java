package com.avigail.weeklyboard.model;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.util.UUID;

@Entity
@Table(
    name = "board_memberships",
    uniqueConstraints = @UniqueConstraint(name = "uk_membership_user_board", columnNames = {"user_id", "board_id"}),
    indexes = @Index(name = "idx_membership_user", columnList = "user_id")
)
public class BoardMembership {
    @Id
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private AppUser user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Board board;

    protected BoardMembership() {
    }

    public BoardMembership(AppUser user, Board board) {
        this.id = UUID.randomUUID();
        this.user = user;
        this.board = board;
    }

    public UUID getId() { return id; }
    public AppUser getUser() { return user; }
    public Board getBoard() { return board; }
}
