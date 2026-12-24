package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.List;

public record UpdateUserBoardsRequest(List<@NotBlank String> boardKeys) {
}
