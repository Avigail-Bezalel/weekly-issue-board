package com.avigail.weeklyboard.dto;

import java.util.UUID;

public record BoardResponse(UUID id, String key, String name, boolean privateBoard, boolean owner) {
}
