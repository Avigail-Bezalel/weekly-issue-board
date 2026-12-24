package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.AccountResponse;
import com.avigail.weeklyboard.dto.BoardResponse;
import com.avigail.weeklyboard.dto.CreateUserRequest;
import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.model.Board;
import com.avigail.weeklyboard.model.BoardMembership;
import com.avigail.weeklyboard.repository.AppUserRepository;
import com.avigail.weeklyboard.repository.BoardMembershipRepository;
import com.avigail.weeklyboard.repository.BoardRepository;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AccountService {
    private final AppUserRepository users;
    private final BoardRepository boards;
    private final BoardMembershipRepository memberships;
    private final PasswordEncoder pinEncoder;

    public AccountService(AppUserRepository users, BoardRepository boards,
                          BoardMembershipRepository memberships, PasswordEncoder pinEncoder) {
        this.users = users;
        this.boards = boards;
        this.memberships = memberships;
        this.pinEncoder = pinEncoder;
    }

    @Transactional(readOnly = true)
    public AccountResponse getAccount(UUID userId) {
        AppUser user = findUser(userId);
        if (!user.isEnabled()) {
            throw new BadCredentialsException("This account is disabled.");
        }
        List<BoardResponse> userBoards = memberships.findAllByUser_Id(userId).stream()
            .map(membership -> toBoardResponse(membership.getBoard(), user))
            .toList();
        return toResponse(user, userBoards);
    }

    @Transactional(readOnly = true)
    public List<AccountResponse> listUsers() {
        return users.findAllByOrderByDisplayNameAsc().stream().map(user -> {
            List<BoardResponse> userBoards = memberships.findAllByUser_Id(user.getId()).stream()
                .map(membership -> toBoardResponse(membership.getBoard(), user))
                .toList();
            return toResponse(user, userBoards);
        }).toList();
    }

    @Transactional
    public AccountResponse createUser(CreateUserRequest request) {
        String username = request.username().trim().toLowerCase();
        if (users.existsByUsernameIgnoreCase(username)) {
            throw new IllegalArgumentException("That username is already in use.");
        }
        AppUser user = users.save(new AppUser(
            username,
            request.displayName().trim(),
            pinEncoder.encode(request.initialPin()),
            false,
            true
        ));
        List<Board> grantedBoards = requireBoards(request.boardKeys());
        grantedBoards.forEach(board -> memberships.save(new BoardMembership(user, board)));
        return getAccount(user.getId());
    }

    @Transactional
    public AccountResponse updateBoards(UUID userId, List<String> boardKeys) {
        AppUser user = findUser(userId);
        if (user.isAdmin()) {
            throw new IllegalArgumentException("Administrator board access cannot be changed here.");
        }
        List<Board> grantedBoards = requireBoards(boardKeys == null ? List.of() : boardKeys);
        if (grantedBoards.isEmpty()) {
            memberships.deleteAllByUser_Id(userId);
        } else {
            memberships.deleteAllByUser_IdAndBoard_IdNotIn(
                userId,
                grantedBoards.stream().map(Board::getId).toList()
            );
            for (Board board : grantedBoards) {
                if (!memberships.existsByUser_IdAndBoard_Id(userId, board.getId())) {
                    memberships.save(new BoardMembership(user, board));
                }
            }
        }
        return getAccount(userId);
    }

    @Transactional
    public AccountResponse resetPin(UUID userId, String initialPin) {
        AppUser user = findUser(userId);
        if (user.isAdmin()) {
            throw new IllegalArgumentException("Use the administrator account's own PIN change screen.");
        }
        user.resetPin(pinEncoder.encode(initialPin));
        return getAccount(userId);
    }

    @Transactional
    public AccountResponse setEnabled(UUID userId, boolean enabled, UUID actingAdminId) {
        AppUser user = findUser(userId);
        if (user.getId().equals(actingAdminId)) {
            throw new IllegalArgumentException("You cannot disable your own account.");
        }
        if (user.isAdmin()) {
            throw new IllegalArgumentException("Administrator accounts cannot be disabled here.");
        }
        user.setEnabled(enabled);
        return getAccount(userId);
    }

    @Transactional
    public void changePin(UUID userId, String currentPin, String newPin) {
        AppUser user = findUser(userId);
        if (!user.isEnabled()) {
            throw new BadCredentialsException("This account is disabled.");
        }
        if (!pinEncoder.matches(currentPin, user.getPinHash())) {
            throw new IllegalArgumentException("The current PIN is incorrect.");
        }
        user.changePin(pinEncoder.encode(newPin));
    }

    private List<Board> requireBoards(List<String> keys) {
        return keys.stream().distinct().map(key ->
            boards.findByKey(key).orElseThrow(() -> new NoSuchElementException("Board not found: " + key))
        ).toList();
    }

    private AppUser findUser(UUID userId) {
        return users.findById(userId).orElseThrow(() -> new NoSuchElementException("Account not found."));
    }

    private AccountResponse toResponse(AppUser user, List<BoardResponse> userBoards) {
        return new AccountResponse(
            user.getId(),
            user.getUsername(),
            user.getDisplayName(),
            user.isAdmin(),
            user.isEnabled(),
            user.isPinChangeRequired(),
            userBoards
        );
    }

    private BoardResponse toBoardResponse(Board board, AppUser user) {
        return new BoardResponse(
            board.getId(),
            board.getKey(),
            board.getName(),
            board.isPrivateBoard(),
            board.getOwner().getId().equals(user.getId())
        );
    }
}
