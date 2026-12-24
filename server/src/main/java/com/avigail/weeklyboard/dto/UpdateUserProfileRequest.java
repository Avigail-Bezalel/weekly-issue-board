package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UpdateUserProfileRequest(
    @NotBlank @Pattern(regexp = "^[a-zA-Z0-9._-]{3,30}$") String username,
    @NotBlank @Size(max = 80) String displayName,
    @NotNull Boolean admin
) {
}
