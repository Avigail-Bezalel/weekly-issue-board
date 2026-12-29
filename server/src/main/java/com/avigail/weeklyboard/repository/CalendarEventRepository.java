package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.CalendarEvent;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CalendarEventRepository extends JpaRepository<CalendarEvent, UUID> {
    List<CalendarEvent> findAllByBoard_Id(UUID boardId);
    List<CalendarEvent> findAllByCreator_Id(UUID creatorId);
    List<CalendarEvent> findAllByDefaultAssignee_Id(UUID assigneeId);
    @Query("select distinct event from CalendarEvent event join event.participantIds participantId "
        + "where participantId = :userId")
    List<CalendarEvent> findAllByParticipantId(@Param("userId") UUID userId);
    @Query("""
        select distinct event from CalendarEvent event
        left join fetch event.participantIds
        where event.board.id = :boardId
          and (:end is null or event.eventDate <= :end)
          and (event.eventDate >= :start
               or (event.recurrence is not null and (event.endDate is null or event.endDate >= :start)))
        """)
    List<CalendarEvent> findScheduledEvents(
        @Param("boardId") UUID boardId, @Param("start") LocalDate start, @Param("end") LocalDate end
    );
    Optional<CalendarEvent> findByIdAndBoard_Id(UUID id, UUID boardId);
}
