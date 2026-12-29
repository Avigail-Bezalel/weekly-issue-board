package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.AccountResponse;
import com.avigail.weeklyboard.dto.BoardResponse;
import com.avigail.weeklyboard.dto.CreateUserRequest;
import com.avigail.weeklyboard.dto.UpdateUserProfileRequest;
import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.model.Board;
import com.avigail.weeklyboard.model.BoardMembership;
import com.avigail.weeklyboard.model.CalendarEvent;
import com.avigail.weeklyboard.repository.AppUserRepository;
import com.avigail.weeklyboard.repository.BoardMembershipRepository;
import com.avigail.weeklyboard.repository.BoardRepository;
import com.avigail.weeklyboard.repository.CalendarEventRepository;
import com.avigail.weeklyboard.repository.DutyOccurrenceAssignmentRepository;
import com.avigail.weeklyboard.repository.DutyTemplateRepository;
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
    private final CalendarEventRepository events;
    private final DutyTemplateRepository dutyTemplates;
    private final DutyOccurrenceAssignmentRepository assignments;
    private final PasswordEncoder pinEncoder;

    public AccountService(AppUserRepository users, BoardRepository boards,
                          BoardMembershipRepository memberships, CalendarEventRepository events,
                          DutyTemplateRepository dutyTemplates,
                          DutyOccurrenceAssignmentRepository assignments, PasswordEncoder pinEncoder) {
        this.users = users;
        this.boards = boards;
        this.memberships = memberships;
        this.events = events;
        this.dutyTemplates = dutyTemplates;
        this.assignments = assignments;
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
        removeParticipantAssignmentsWithoutBoardAccess(userId);
        return getManagedAccount(userId);
    }

    @Transactional
    public AccountResponse updateProfile(UUID userId, UpdateUserProfileRequest request, UUID actingAdminId) {
        AppUser user = findUser(userId);
        String username = request.username().trim().toLowerCase();
        if (users.findByUsernameIgnoreCase(username)
            .filter(existing -> !existing.getId().equals(userId)).isPresent()) {
            throw new IllegalArgumentException("That username is already in use.");
        }
        if (userId.equals(actingAdminId)
            && (!user.getUsername().equals(username) || user.isAdmin() != request.admin())) {
            throw new IllegalArgumentException("You cannot change your own username or administrator role.");
        }
        if (user.isAdmin() && user.isEnabled() && !request.admin()
            && users.countByAdminTrueAndEnabledTrue() <= 1) {
            throw new IllegalArgumentException("You cannot remove the last enabled administrator.");
        }
        user.updateProfile(username, request.displayName().trim(), request.admin());
        return getManagedAccount(userId);
    }

    @Transactional
    public AccountResponse resetPin(UUID userId, String initialPin, UUID actingAdminId) {
        AppUser user = findUser(userId);
        if (userId.equals(actingAdminId)) {
            throw new IllegalArgumentException("Use your own PIN change screen.");
        }
        user.resetPin(pinEncoder.encode(initialPin));
        return getManagedAccount(userId);
    }

    @Transactional
    public AccountResponse setEnabled(UUID userId, boolean enabled, UUID actingAdminId) {
        AppUser user = findUser(userId);
        if (user.getId().equals(actingAdminId)) {
            throw new IllegalArgumentException("You cannot disable your own account.");
        }
        if (user.isAdmin() && user.isEnabled() && !enabled && users.countByAdminTrueAndEnabledTrue() <= 1) {
            throw new IllegalArgumentException("You cannot disable the last enabled administrator.");
        }
        user.setEnabled(enabled);
        if (!enabled) {
            removeParticipantAssignments(userId);
        }
        return getManagedAccount(userId);
    }

    @Transactional
    public void deleteUser(UUID userId, UUID actingAdminId) {
        if (userId.equals(actingAdminId)) {
            throw new IllegalArgumentException("You cannot delete your own account.");
        }
        AppUser user = findUser(userId);
        if (user.isAdmin() && user.isEnabled() && users.countByAdminTrueAndEnabledTrue() <= 1) {
            throw new IllegalArgumentException("You cannot delete the last enabled administrator.");
        }

        AppUser actingAdmin = findUser(actingAdminId);
        boards.findAllByOwner_Id(userId).forEach(board -> {
            board.setOwner(actingAdmin);
            if (!memberships.existsByUser_IdAndBoard_Id(actingAdminId, board.getId())) {
                memberships.save(new BoardMembership(actingAdmin, board));
            }
        });

        List<CalendarEvent> createdEvents = events.findAllByCreator_Id(userId);
        createdEvents.forEach(event -> assignments.deleteAllByEvent_Id(event.getId()));
        assignments.deleteAllByAssignedUser_Id(userId);
        events.findAllByDefaultAssignee_Id(userId).forEach(event -> event.setDefaultAssignee(null));
        dutyTemplates.findAllByDefaultAssignee_Id(userId)
            .forEach(template -> template.setDefaultAssignee(null));
        removeParticipantAssignments(userId);
        memberships.deleteAllByUser_Id(userId);
        events.deleteAll(createdEvents);
        users.flush();
        users.delete(user);
    }

    private void removeParticipantAssignments(UUID userId) {
        events.findAllByParticipantId(userId).forEach(event -> event.setParticipantIds(
            event.getParticipantIds().stream().filter(participantId -> !participantId.equals(userId)).toList()
        ));
    }

    private void removeParticipantAssignmentsWithoutBoardAccess(UUID userId) {
        events.findAllByParticipantId(userId).stream()
            .filter(event -> !memberships.existsByUser_IdAndBoard_Id(userId, event.getBoard().getId()))
            .forEach(event -> event.setParticipantIds(
                event.getParticipantIds().stream().filter(participantId -> !participantId.equals(userId)).toList()
            ));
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

    private AccountResponse getManagedAccount(UUID userId) {
        AppUser user = findUser(userId);
        List<BoardResponse> userBoards = memberships.findAllByUser_Id(userId).stream()
            .map(membership -> toBoardResponse(membership.getBoard(), user))
            .toList();
        return toResponse(user, userBoards);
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
