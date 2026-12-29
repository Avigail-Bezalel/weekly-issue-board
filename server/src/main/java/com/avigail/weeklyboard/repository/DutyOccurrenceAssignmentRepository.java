package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.DutyOccurrenceAssignment;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DutyOccurrenceAssignmentRepository extends JpaRepository<DutyOccurrenceAssignment, UUID> {
    @Query("""
        select assignment from DutyOccurrenceAssignment assignment
        where assignment.event.id in :eventIds and assignment.occurrenceDate >= :start
          and (:end is null or assignment.occurrenceDate <= :end)
        """)
    List<DutyOccurrenceAssignment> findScheduledAssignments(
        @Param("eventIds") Collection<UUID> eventIds, @Param("start") LocalDate start, @Param("end") LocalDate end
    );
    Optional<DutyOccurrenceAssignment> findByEvent_IdAndOccurrenceDate(UUID eventId, LocalDate occurrenceDate);
    void deleteAllByAssignedUser_Id(UUID assignedUserId);
    void deleteAllByEvent_Id(UUID eventId);
    void deleteAllByEvent_IdAndOccurrenceDateGreaterThanEqual(UUID eventId, LocalDate date);
    void deleteByEvent_IdAndOccurrenceDate(UUID eventId, LocalDate occurrenceDate);
}
