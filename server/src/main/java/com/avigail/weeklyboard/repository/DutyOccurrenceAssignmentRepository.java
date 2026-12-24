package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.DutyOccurrenceAssignment;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DutyOccurrenceAssignmentRepository extends JpaRepository<DutyOccurrenceAssignment, UUID> {
    List<DutyOccurrenceAssignment> findAllByEvent_IdInAndOccurrenceDateBetween(
        Collection<UUID> eventIds, LocalDate start, LocalDate end
    );
    Optional<DutyOccurrenceAssignment> findByEvent_IdAndOccurrenceDate(UUID eventId, LocalDate occurrenceDate);
    void deleteAllByAssignedUser_Id(UUID assignedUserId);
    void deleteAllByEvent_Id(UUID eventId);
    void deleteByEvent_IdAndOccurrenceDate(UUID eventId, LocalDate occurrenceDate);
}
