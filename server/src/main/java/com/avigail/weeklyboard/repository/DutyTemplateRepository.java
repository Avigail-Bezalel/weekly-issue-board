package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.DutyTemplate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DutyTemplateRepository extends JpaRepository<DutyTemplate, UUID> {
    List<DutyTemplate> findAllByBoard_IdOrderByKeyAsc(UUID boardId);
    List<DutyTemplate> findAllByDefaultAssignee_Id(UUID assigneeId);
    Optional<DutyTemplate> findByBoard_IdAndKey(UUID boardId, String key);
}
