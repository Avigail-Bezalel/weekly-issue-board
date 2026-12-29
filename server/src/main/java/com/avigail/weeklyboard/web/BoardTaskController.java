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

    public static class Title {
        @NotBlank @Size(max = 200) public String title;
        public Boolean recurring;
        private UUID assigneeId;
        private boolean assigneeSpecified;

        public void setAssigneeId(UUID assigneeId) {
            this.assigneeId = assigneeId;
            this.assigneeSpecified = true;
        }
    }

    private void applyTitleAndAssignee(BoardTask task, Title input) {
        if (input.assigneeSpecified) {
            if (input.assigneeId != null) access.requireAccess(input.assigneeId, task.boardId);
            task.assigneeId = input.assigneeId;
        }
        if (input.recurring != null) task.recurring = input.recurring;
        task.title = input.title.strip();
    }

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

    @GetMapping("/titles")
    public List<String> titles(@PathVariable UUID boardId, @AuthenticationPrincipal AccountPrincipal user) {
        access.requireAccess(user.getId(), boardId);
        return tasks.titles(boardId);
    }

    @PostMapping
    public BoardTask add(@PathVariable UUID boardId, @RequestParam(required = false) LocalDate week, @AuthenticationPrincipal AccountPrincipal user,
                         @Valid @RequestBody Title input) {
        access.requireAccess(user.getId(), boardId);
        BoardTask task = new BoardTask();
        task.boardId = boardId;
        task.weekStart = sunday(week);
        task.recurring = Boolean.TRUE.equals(input.recurring);
        applyTitleAndAssignee(task, input);
        return tasks.save(task);
    }

    @PutMapping("/{id}/title")
    public BoardTask rename(@PathVariable UUID boardId, @PathVariable UUID id, @AuthenticationPrincipal AccountPrincipal user,
                            @Valid @RequestBody Title input) {
        BoardTask task = task(boardId, id, user);
        applyTitleAndAssignee(task, input);
        return tasks.save(task);
    }

    @org.springframework.transaction.annotation.Transactional
    @PutMapping("/{id}/status")
    public BoardTask mark(@PathVariable UUID boardId, @PathVariable UUID id, @RequestParam(required = false) LocalDate week, @AuthenticationPrincipal AccountPrincipal user,
                          @Valid @RequestBody Status input) {
        BoardTask task = task(boardId, id, user);
        if (Boolean.TRUE.equals(task.recurring)) {
            LocalDate start = sunday(week);
            if (input.done()) task.completedWeeks.add(start);
            else task.completedWeeks.remove(start);
        } else task.done = input.done();
        return tasks.save(task);
    }

    @DeleteMapping("/{id}")
    public void remove(@PathVariable UUID boardId, @PathVariable UUID id, @AuthenticationPrincipal AccountPrincipal user) {
        BoardTask task = task(boardId, id, user);
        task.removed = true;
        tasks.save(task);
    }
}
