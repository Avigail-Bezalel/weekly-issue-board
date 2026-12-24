package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.LoginRequest;
import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.repository.AppUserRepository;
import java.time.Instant;
import java.util.Optional;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthenticationService {
    public record LoginResult(Authentication authentication, boolean authenticated) {
    }

    private final AppUserRepository users;
    private final AuthenticationManager authenticationManager;
    private final PasswordEncoder pinEncoder;
    private final String dummyPinHash;

    public AuthenticationService(
        AppUserRepository users,
        AuthenticationManager authenticationManager,
        PasswordEncoder pinEncoder
    ) {
        this.users = users;
        this.authenticationManager = authenticationManager;
        this.pinEncoder = pinEncoder;
        this.dummyPinHash = pinEncoder.encode("0000");
    }

    @Transactional
    public LoginResult login(LoginRequest request) {
        String username = request.username().trim();
        Optional<AppUser> account = users.findByUsernameIgnoreCase(username);
        if (account.isPresent() && account.get().getLockedUntil() != null
            && account.get().getLockedUntil().isAfter(Instant.now())) {
            return new LoginResult(null, false);
        }

        try {
            Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(username, request.pin())
            );
            account.ifPresent(user -> user.recordSuccessfulLogin());
            return new LoginResult(authentication, true);
        } catch (AuthenticationException exception) {
            if (account.isPresent()) {
                AppUser user = account.get();
                if (user.getLockedUntil() == null || !user.getLockedUntil().isAfter(Instant.now())) {
                    user.recordFailedLogin(Instant.now());
                }
            } else {
                pinEncoder.matches(request.pin(), dummyPinHash);
            }
            return new LoginResult(null, false);
        }
    }
}
