package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.model.BoardTask;
import com.avigail.weeklyboard.repository.BoardTaskRepository;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.BoardAccessService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/boards/{boardId}/tasks")
public class BoardTaskController {
    private final BoardAccessService access;
    private final BoardTaskRepository tasks;

    public BoardTaskController(BoardAccessService access, BoardTaskRepository tasks) {
        this.access = access;
        this.tasks = tasks;
    }

    public record Title(@NotBlank @Size(max = 200) String title, UUID assigneeId) {}

    private static final ZoneId ZONE = ZoneId.of("Asia/Jerusalem");

    private LocalDate sunday(LocalDate date) {
        return (date == null ? LocalDate.now(ZONE) : date)
            .with(TemporalAdjusters.previousOrSame(DayOfWeek.SUNDAY));
    }
    public record Status(@NotNull Boolean done) {}

    private BoardTask task(UUID boardId, UUID id, AccountPrincipal user) {
        access.requireAccess(user.getId(), boardId);
        return tasks.findById(id).filter(task -> boardId.equals(task.boardId))
            .orElseThrow(() -> new NoSuchElementException("Task not found."));
    }

    @GetMapping
    public List<BoardTask> list(@PathVariable UUID boardId, @RequestParam(required = false) LocalDate week, @AuthenticationPrincipal AccountPrincipal user) {
        access.requireAccess(user.getId(), boardId);
        LocalDate start = sunday(week);
        return tasks.forWeek(boardId, start, start.atStartOfDay(ZONE).toInstant(),
            start.plusWeeks(1).atStartOfDay(ZONE).toInstant());
    }

    @PostMapping
    public BoardTask add(@PathVariable UUID boardId, @RequestParam(required = false) LocalDate week, @AuthenticationPrincipal AccountPrincipal user,
                         @Valid @RequestBody Title input) {
        access.requireAccess(user.getId(), boardId);
        BoardTask task = new BoardTask();
        task.boardId = boardId;
        task.weekStart = sunday(week);
        task.assigneeId = user.getId();
        if (input.assigneeId() != null) {
            access.requireAccess(input.assigneeId(), boardId);
            task.assigneeId = input.assigneeId();
        }
        task.title = input.title().strip();
        return tasks.save(task);
    }

    @PutMapping("/{id}/title")
    public BoardTask rename(@PathVariable UUID boardId, @PathVariable UUID id, @AuthenticationPrincipal AccountPrincipal user,
                            @Valid @RequestBody Title input) {
        BoardTask task = task(boardId, id, user);
        if (input.assigneeId() != null) {
            access.requireAccess(input.assigneeId(), boardId);
            task.assigneeId = input.assigneeId();
        }
        task.title = input.title().strip();
        return tasks.save(task);
    }

    @PutMapping("/{id}/status")
    public BoardTask mark(@PathVariable UUID boardId, @PathVariable UUID id, @AuthenticationPrincipal AccountPrincipal user,
                          @Valid @RequestBody Status input) {
        BoardTask task = task(boardId, id, user);
        task.done = input.done();
        return tasks.save(task);
    }

    @DeleteMapping("/{id}")
    public void remove(@PathVariable UUID boardId, @PathVariable UUID id, @AuthenticationPrincipal AccountPrincipal user) {
        tasks.delete(task(boardId, id, user));
    }
}
