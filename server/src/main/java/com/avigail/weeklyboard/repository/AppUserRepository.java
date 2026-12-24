package com.avigail.weeklyboard.repository;

import com.avigail.weeklyboard.model.AppUser;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppUserRepository extends JpaRepository<AppUser, UUID> {
    Optional<AppUser> findByUsernameIgnoreCase(String username);
    boolean existsByUsernameIgnoreCase(String username);
    List<AppUser> findAllByOrderByDisplayNameAsc();
    Optional<AppUser> findFirstByAdminTrueOrderByUsernameAsc();
    long countByAdminTrueAndEnabledTrue();
}
