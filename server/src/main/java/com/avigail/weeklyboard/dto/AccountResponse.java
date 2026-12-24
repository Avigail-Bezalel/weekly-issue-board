package com.avigail.weeklyboard.dto;

import java.util.List;
import java.util.UUID;

public record AccountResponse(
    UUID id,
    String username,
    String displayName,
    boolean admin,
    boolean enabled,
    boolean pinChangeRequired,
    List<BoardResponse> boards
) {
}
