package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.dto.DutyTemplateResponse;
import com.avigail.weeklyboard.dto.DutyTemplateRequest;
import jakarta.validation.Valid;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.DutyTemplateService;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/boards/{boardId}/duty-templates")
public class DutyTemplateController {
    private final DutyTemplateService templates;

    public DutyTemplateController(DutyTemplateService templates) {
        this.templates = templates;
    }

    @GetMapping
    public List<DutyTemplateResponse> list(
        @PathVariable UUID boardId, Authentication authentication
    ) {
        AccountPrincipal principal = (AccountPrincipal) authentication.getPrincipal();
        return templates.list(principal.getId(), boardId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public DutyTemplateResponse create(@PathVariable UUID boardId,
        @Valid @RequestBody DutyTemplateRequest request, Authentication authentication) {
        AccountPrincipal principal = (AccountPrincipal) authentication.getPrincipal();
        return templates.create(principal.getId(), boardId, request);
    }
}
