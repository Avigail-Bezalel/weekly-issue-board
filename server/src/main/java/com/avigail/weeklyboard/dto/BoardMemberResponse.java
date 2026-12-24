package com.avigail.weeklyboard.dto;

import java.util.UUID;

public record BoardMemberResponse(UUID id, String displayName, String username) {
}
