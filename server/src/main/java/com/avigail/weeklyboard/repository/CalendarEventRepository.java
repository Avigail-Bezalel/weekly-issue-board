package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.CalendarEvent;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CalendarEventRepository extends JpaRepository<CalendarEvent, UUID> {
    List<CalendarEvent> findAllByBoard_Id(UUID boardId);
    List<CalendarEvent> findAllByCreator_Id(UUID creatorId);
    List<CalendarEvent> findAllByDefaultAssignee_Id(UUID assigneeId);
    List<CalendarEvent> findAllByBoard_IdAndRecurrenceIsNullAndEventDateBetweenOrderByEventDateAscStartTimeAsc(
        UUID boardId, LocalDate start, LocalDate end
    );
    List<CalendarEvent> findAllByBoard_IdAndRecurrenceIsNotNullAndEventDateLessThanEqualOrderByEventDateAscStartTimeAsc(
        UUID boardId, LocalDate end
    );
    Optional<CalendarEvent> findByIdAndBoard_Id(UUID id, UUID boardId);
}
