package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record ShareBoardEmailRequest(
    @NotBlank @Email @Size(max = 254) String recipient,
    @NotNull LocalDate weekStart,
    @Pattern(regexp = "^(he|en)$") String language,
    boolean hideCreators
) {
    public ShareBoardEmailRequest(String recipient, LocalDate weekStart, String language) {
        this(recipient, weekStart, language, false);
    }
}
