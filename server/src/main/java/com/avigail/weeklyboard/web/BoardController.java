package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.dto.BoardResponse;
import com.avigail.weeklyboard.dto.BoardMemberResponse;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.BoardAccessService;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/boards")
public class BoardController {
    private final BoardAccessService boardAccess;

    public BoardController(BoardAccessService boardAccess) {
        this.boardAccess = boardAccess;
    }

    @GetMapping
    public List<BoardResponse> listBoards(Authentication authentication) {
        AccountPrincipal principal = (AccountPrincipal) authentication.getPrincipal();
        return boardAccess.listBoards(principal.getId());
    }

    @GetMapping("/{boardId}/members")
    public List<BoardMemberResponse> listMembers(
        @PathVariable UUID boardId, Authentication authentication
    ) {
        AccountPrincipal principal = (AccountPrincipal) authentication.getPrincipal();
        return boardAccess.listMembers(principal.getId(), boardId);
    }
}
