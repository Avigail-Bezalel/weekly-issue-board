package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.model.BoardSticker;
import com.avigail.weeklyboard.repository.BoardStickerRepository;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.BoardAccessService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;

@RestController
@RequestMapping("/api/boards/{boardId}/stickers/{week}")
public class BoardStickerController {
    private final BoardAccessService access;
    private final BoardStickerRepository stickers;

    public BoardStickerController(BoardAccessService access, BoardStickerRepository stickers) {
        this.access = access;
        this.stickers = stickers;
    }

    public record Placement(@NotNull @Pattern(regexp = "smile|heart|like|star|flower|sun") String symbol,
                            @NotNull @DecimalMin("0") @DecimalMax("1") Double x,
                            @NotNull @DecimalMin("0") @DecimalMax("1") Double y) {}

    public record Position(@NotNull @DecimalMin("0") @DecimalMax("1") Double x,
                           @NotNull @DecimalMin("0") @DecimalMax("1") Double y) {}

    private BoardSticker requireSticker(UUID boardId, LocalDate week, UUID id, AccountPrincipal user) {
        access.requireAccess(user.getId(), boardId);
        return stickers.findById(id).filter(item -> boardId.equals(item.boardId) && week.equals(item.weekStart))
            .orElseThrow(() -> new NoSuchElementException("Sticker not found."));
    }

    @Transactional
    @PatchMapping("/{id}")
    public BoardSticker move(@PathVariable UUID boardId, @PathVariable LocalDate week, @PathVariable UUID id,
                             @AuthenticationPrincipal AccountPrincipal user, @Valid @RequestBody Position position) {
        BoardSticker sticker = requireSticker(boardId, week, id, user);
        sticker.x = position.x();
        sticker.y = position.y();
        return sticker;
    }

    @Transactional
    @DeleteMapping("/{id}")
    public void delete(@PathVariable UUID boardId, @PathVariable LocalDate week, @PathVariable UUID id,
                       @AuthenticationPrincipal AccountPrincipal user) {
        stickers.delete(requireSticker(boardId, week, id, user));
    }

    @GetMapping
    public List<BoardSticker> list(@PathVariable UUID boardId, @PathVariable LocalDate week,
                                  @AuthenticationPrincipal AccountPrincipal user) {
        access.requireAccess(user.getId(), boardId);
        return stickers.findByBoardIdAndWeekStart(boardId, week);
    }

    @PostMapping
    public BoardSticker place(@PathVariable UUID boardId, @PathVariable LocalDate week,
                              @AuthenticationPrincipal AccountPrincipal user, @Valid @RequestBody Placement placement) {
        access.requireAccess(user.getId(), boardId);
        return stickers.save(new BoardSticker(boardId, user.getId(), week, placement.symbol(), placement.x(), placement.y()));
    }
}
