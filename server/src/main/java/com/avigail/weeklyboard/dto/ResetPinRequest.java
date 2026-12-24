package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record ResetPinRequest(@NotBlank @Pattern(regexp = "^\\d{4}$") String initialPin) {
}
