package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.BoardResponse;
import com.avigail.weeklyboard.dto.BoardMemberResponse;
import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.model.Board;
import com.avigail.weeklyboard.model.BoardMembership;
import com.avigail.weeklyboard.repository.BoardMembershipRepository;
import com.avigail.weeklyboard.repository.BoardRepository;
import com.avigail.weeklyboard.repository.AppUserRepository;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.AccessDeniedException;

@Service
public class BoardAccessService {
    private final AppUserRepository users;
    private final BoardRepository boards;
    private final BoardMembershipRepository memberships;

    public BoardAccessService(AppUserRepository users, BoardRepository boards, BoardMembershipRepository memberships) {
        this.users = users;
        this.boards = boards;
        this.memberships = memberships;
    }

    @Transactional(readOnly = true)
    public List<BoardResponse> listBoards(UUID userId) {
        AppUser user = requireUser(userId);
        if (!user.isEnabled()) {
            throw new AccessDeniedException("This account is disabled.");
        }
        return memberships.findAllByUser_Id(userId).stream()
            .map(membership -> toResponse(membership.getBoard(), user))
            .toList();
    }

    @Transactional(readOnly = true)
    public List<BoardMemberResponse> listMembers(UUID userId, UUID boardId) {
        requireAccess(userId, boardId);
        return memberships.findAllByBoard_Id(boardId).stream()
            .map(BoardMembership::getUser)
            .filter(AppUser::isEnabled)
            .sorted(java.util.Comparator.comparing(AppUser::getDisplayName))
            .map(member -> new BoardMemberResponse(
                member.getId(), member.getDisplayName(), member.getUsername()
            ))
            .toList();
    }

    @Transactional(readOnly = true)
    public Board requireAccess(UUID userId, UUID boardId) {
        AppUser user = requireUser(userId);
        Board board = boards.findById(boardId).orElseThrow(() -> new NoSuchElementException("Board not found."));
        if (!user.isEnabled() || !memberships.existsByUser_IdAndBoard_Id(userId, boardId)) {
            throw new SecurityException("You do not have access to this board.");
        }
        return board;
    }

    @Transactional(readOnly = true)
    public List<Board> requireKnownBoards(List<String> keys) {
        return keys.stream().distinct().map(key ->
            boards.findByKey(key).orElseThrow(() -> new NoSuchElementException("Board not found: " + key))
        ).toList();
    }

    @Transactional(readOnly = true)
    public List<BoardResponse> listAllBoards(UUID userId) {
        AppUser user = requireUser(userId);
        return boards.findAllByOrderByNameAsc().stream()
            .map(board -> toResponse(board, user))
            .toList();
    }

    @Transactional
    public BoardResponse createBoard(UUID userId, String name) {
        AppUser user = requireUser(userId);
        if (!user.isEnabled() || !user.isAdmin()) {
            throw new AccessDeniedException("Only an administrator can create boards.");
        }
        String boardName = name.trim();
        if (boards.existsByNameIgnoreCase(boardName)) {
            throw new IllegalArgumentException("A board with this name already exists.");
        }
        Board board = boards.save(new Board(UUID.randomUUID().toString(), boardName, false, user));
        memberships.save(new BoardMembership(user, board));
        return toResponse(board, user);
    }

    private AppUser requireUser(UUID userId) {
        return users.findById(userId).orElseThrow(() -> new NoSuchElementException("Account not found."));
    }

    private BoardResponse toResponse(Board board, AppUser user) {
        return new BoardResponse(
            board.getId(),
            board.getKey(),
            board.getName(),
            board.isPrivateBoard(),
            board.getOwner().getId().equals(user.getId())
        );
    }
}
