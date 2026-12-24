package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.dto.ShareBoardEmailRequest;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.BoardEmailService;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/boards/{boardId}/share-email")
public class BoardEmailController {
    private final BoardEmailService email;

    public BoardEmailController(BoardEmailService email) {
        this.email = email;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void send(
        @PathVariable UUID boardId,
        @Valid @RequestBody ShareBoardEmailRequest request,
        Authentication authentication
    ) {
        AccountPrincipal principal = (AccountPrincipal) authentication.getPrincipal();
        email.send(principal.getId(), boardId, request);
    }
}
