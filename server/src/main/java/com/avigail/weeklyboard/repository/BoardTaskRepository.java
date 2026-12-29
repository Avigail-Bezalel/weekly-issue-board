package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.BoardTask;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardTaskRepository extends JpaRepository<BoardTask, UUID> {
    @org.springframework.data.jpa.repository.Query("""
        select t from BoardTask t where t.boardId = :boardId and
        (t.removed is null or t.removed = false) and
        ((t.recurring = true and t.weekStart <= :week) or t.weekStart = :week or (t.weekStart is null and t.createdAt >= :start and t.createdAt < :end))
        order by t.createdAt
        """)
    List<BoardTask> forWeek(UUID boardId, java.time.LocalDate week, java.time.Instant start, java.time.Instant end);
    @org.springframework.data.jpa.repository.Query("select distinct t.title from BoardTask t where t.boardId = :boardId order by t.title")
    List<String> titles(UUID boardId);
}
