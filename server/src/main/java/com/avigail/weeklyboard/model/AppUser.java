package com.avigail.weeklyboard.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "app_users", indexes = @Index(name = "idx_app_users_username", columnList = "username", unique = true))
public class AppUser {
    @Id
    private UUID id;

    @Column(nullable = false, length = 30)
    private String username;

    @Column(nullable = false, length = 80)
    private String displayName;

    @Column(nullable = false, length = 255)
    private String pinHash;

    @Column(nullable = false)
    private boolean admin;

    @Column(nullable = false)
    private boolean enabled;

    @Column(nullable = false)
    private boolean pinChangeRequired;

    @Column(nullable = false)
    private int failedLoginAttempts;

    private Instant lockedUntil;

    @Version
    private long version;

    @Column(nullable = false)
    private long sessionVersion;

    protected AppUser() {
    }

    public AppUser(String username, String displayName, String pinHash, boolean admin, boolean pinChangeRequired) {
        this.id = UUID.randomUUID();
        this.username = username;
        this.displayName = displayName;
        this.pinHash = pinHash;
        this.admin = admin;
        this.enabled = true;
        this.pinChangeRequired = pinChangeRequired;
        this.failedLoginAttempts = 0;
    }

    public UUID getId() { return id; }
    public String getUsername() { return username; }
    public String getDisplayName() { return displayName; }
    public String getPinHash() { return pinHash; }
    public boolean isAdmin() { return admin; }
    public boolean isEnabled() { return enabled; }
    public boolean isPinChangeRequired() { return pinChangeRequired; }
    public int getFailedLoginAttempts() { return failedLoginAttempts; }
    public Instant getLockedUntil() { return lockedUntil; }
    public long getVersion() { return version; }
    public long getSessionVersion() { return sessionVersion; }

    public void updateProfile(String username, String displayName, boolean admin) {
        if (!this.username.equals(username) || this.admin != admin) {
            this.sessionVersion++;
        }
        this.username = username;
        this.displayName = displayName;
        this.admin = admin;
    }

    public void changePin(String pinHash) {
        this.pinHash = pinHash;
        this.pinChangeRequired = false;
        this.failedLoginAttempts = 0;
        this.lockedUntil = null;
        this.sessionVersion++;
    }

    public void resetPin(String pinHash) {
        this.pinHash = pinHash;
        this.pinChangeRequired = true;
        this.failedLoginAttempts = 0;
        this.lockedUntil = null;
        this.sessionVersion++;
    }

    public void recordFailedLogin(Instant now) {
        this.failedLoginAttempts++;
        if (this.failedLoginAttempts >= 5) {
            this.failedLoginAttempts = 0;
            this.lockedUntil = now.plusSeconds(15 * 60);
        }
    }

    public void recordSuccessfulLogin() {
        this.failedLoginAttempts = 0;
        this.lockedUntil = null;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
        if (!enabled) {
            this.failedLoginAttempts = 0;
            this.lockedUntil = null;
        }
        this.sessionVersion++;
    }
}
