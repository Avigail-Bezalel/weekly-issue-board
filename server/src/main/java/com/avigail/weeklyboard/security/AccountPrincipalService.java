package com.avigail.weeklyboard.security;

import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.repository.AppUserRepository;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class AccountPrincipalService implements UserDetailsService {
    private final AppUserRepository users;

    public AccountPrincipalService(AppUserRepository users) {
        this.users = users;
    }

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        AppUser user = users.findByUsernameIgnoreCase(username.trim())
            .orElseThrow(() -> new UsernameNotFoundException("Invalid username or PIN"));
        return new AccountPrincipal(
            user.getId(),
            user.getUsername(),
            user.getPinHash(),
            user.getDisplayName(),
            user.isAdmin(),
            user.isEnabled(),
            user.isPinChangeRequired(),
            user.getLockedUntil(),
            user.getSessionVersion()
        );
    }
}
