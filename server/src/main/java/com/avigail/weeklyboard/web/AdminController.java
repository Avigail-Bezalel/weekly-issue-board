package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.dto.AccountResponse;
import com.avigail.weeklyboard.dto.BoardResponse;
import com.avigail.weeklyboard.dto.CreateUserRequest;
import com.avigail.weeklyboard.dto.CreateBoardRequest;
import com.avigail.weeklyboard.dto.ResetPinRequest;
import com.avigail.weeklyboard.dto.UpdateUserBoardsRequest;
import com.avigail.weeklyboard.dto.UpdateUserProfileRequest;
import com.avigail.weeklyboard.dto.UpdateUserStatusRequest;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.AccountService;
import com.avigail.weeklyboard.service.BoardAccessService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.ResponseStatus;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AccountService accounts;
    private final BoardAccessService boardAccess;

    public AdminController(AccountService accounts, BoardAccessService boardAccess) {
        this.accounts = accounts;
        this.boardAccess = boardAccess;
    }

    @GetMapping("/boards")
    public List<BoardResponse> listBoards(Authentication authentication) {
        return boardAccess.listAllBoards(principal(authentication).getId());
    }

    @PostMapping("/boards")
    @ResponseStatus(HttpStatus.CREATED)
    public BoardResponse createBoard(@Valid @RequestBody CreateBoardRequest request,
                                     Authentication authentication) {
        return boardAccess.createBoard(principal(authentication).getId(), request.name());
    }

    @GetMapping("/users")
    public List<AccountResponse> listUsers() {
        return accounts.listUsers();
    }

    @PostMapping("/users")
    public AccountResponse createUser(@Valid @RequestBody CreateUserRequest request) {
        return accounts.createUser(request);
    }

    @PutMapping("/users/{userId}")
    public AccountResponse updateUser(
        @PathVariable UUID userId,
        @Valid @RequestBody UpdateUserProfileRequest request,
        Authentication authentication
    ) {
        return accounts.updateProfile(userId, request, principal(authentication).getId());
    }

    @PutMapping("/users/{userId}/boards")
    public AccountResponse updateUserBoards(
        @PathVariable UUID userId,
        @Valid @RequestBody UpdateUserBoardsRequest request
    ) {
        return accounts.updateBoards(userId, request.boardKeys());
    }

    @PutMapping("/users/{userId}/pin")
    public AccountResponse resetPin(
        @PathVariable UUID userId,
        @Valid @RequestBody ResetPinRequest request,
        Authentication authentication
    ) {
        return accounts.resetPin(userId, request.initialPin(), principal(authentication).getId());
    }

    @DeleteMapping("/users/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable UUID userId, Authentication authentication) {
        accounts.deleteUser(userId, principal(authentication).getId());
    }

    @PutMapping("/users/{userId}/status")
    public AccountResponse updateUserStatus(
        @PathVariable UUID userId,
        @Valid @RequestBody UpdateUserStatusRequest request,
        Authentication authentication
    ) {
        return accounts.setEnabled(userId, request.enabled(), principal(authentication).getId());
    }

    private AccountPrincipal principal(Authentication authentication) {
        return (AccountPrincipal) authentication.getPrincipal();
    }
}
