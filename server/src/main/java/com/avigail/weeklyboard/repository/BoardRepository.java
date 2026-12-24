package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.Board;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardRepository extends JpaRepository<Board, UUID> {
    Optional<Board> findByKey(String key);
    boolean existsByNameIgnoreCase(String name);
    List<Board> findAllByOrderByNameAsc();
    List<Board> findAllByOwner_Id(UUID ownerId);
}
