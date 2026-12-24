package com.avigail.weeklyboard.dto;

import jakarta.validation.constraints.NotNull;
import java.util.List;

public record UpdateUserBoardsRequest(@NotNull List<String> boardKeys) {
}
