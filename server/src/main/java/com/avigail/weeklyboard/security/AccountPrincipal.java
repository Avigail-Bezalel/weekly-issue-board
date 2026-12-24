package com.avigail.weeklyboard.security;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

public class AccountPrincipal implements UserDetails {
    private final UUID id;
    private final String username;
    private final String passwordHash;
    private final String displayName;
    private final boolean admin;
    private final boolean enabled;
    private final boolean pinChangeRequired;
    private final Instant lockedUntil;
    private final long sessionVersion;

    public AccountPrincipal(UUID id, String username, String passwordHash, String displayName,
                            boolean admin, boolean enabled, boolean pinChangeRequired, Instant lockedUntil,
                            long sessionVersion) {
        this.id = id;
        this.username = username;
        this.passwordHash = passwordHash;
        this.displayName = displayName;
        this.admin = admin;
        this.enabled = enabled;
        this.pinChangeRequired = pinChangeRequired;
        this.lockedUntil = lockedUntil;
        this.sessionVersion = sessionVersion;
    }

    public UUID getId() { return id; }
    public String getDisplayName() { return displayName; }
    public boolean isAdmin() { return admin; }
    public boolean isPinChangeRequired() { return pinChangeRequired; }
    public long getSessionVersion() { return sessionVersion; }

    @Override public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority(admin ? "ROLE_ADMIN" : "ROLE_USER"));
    }
    @Override public String getPassword() { return passwordHash; }
    @Override public String getUsername() { return username; }
    @Override public boolean isAccountNonExpired() { return true; }
    @Override public boolean isAccountNonLocked() { return lockedUntil == null || !lockedUntil.isAfter(Instant.now()); }
    @Override public boolean isCredentialsNonExpired() { return true; }
    @Override public boolean isEnabled() { return enabled; }
}
