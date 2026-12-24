package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record LoginRequest(
    @NotBlank @Size(max = 30) String username,
    @NotBlank @Pattern(regexp = "^\\d{4}$") String pin
) {
}
