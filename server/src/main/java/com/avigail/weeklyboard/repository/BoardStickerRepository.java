package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.BoardSticker;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BoardStickerRepository extends JpaRepository<BoardSticker, UUID> {
    List<BoardSticker> findByBoardIdAndWeekStart(UUID boardId, LocalDate weekStart);
}
