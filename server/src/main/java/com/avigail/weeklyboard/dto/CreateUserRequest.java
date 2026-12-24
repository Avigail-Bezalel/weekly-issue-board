package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

public record CreateUserRequest(
    @NotBlank @Pattern(regexp = "^[a-zA-Z0-9._-]{3,30}$") String username,
    @NotBlank @Size(max = 80) String displayName,
    @NotBlank @Pattern(regexp = "^\\d{4}$") String initialPin,
    @NotEmpty List<@NotBlank String> boardKeys
) {
}
