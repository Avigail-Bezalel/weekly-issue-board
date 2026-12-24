package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.BoardMembership;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardMembershipRepository extends JpaRepository<BoardMembership, UUID> {
    List<BoardMembership> findAllByUser_Id(UUID userId);
    List<BoardMembership> findAllByBoard_Id(UUID boardId);
    boolean existsByUser_IdAndBoard_Id(UUID userId, UUID boardId);
    void deleteAllByUser_IdAndBoard_IdNotIn(UUID userId, List<UUID> boardIds);
    void deleteAllByUser_Id(UUID userId);
}
