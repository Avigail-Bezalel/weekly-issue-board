package com.avigail.weeklyboard.web;

import com.avigail.weeklyboard.dto.AccountResponse;
import com.avigail.weeklyboard.dto.ChangePinRequest;
import com.avigail.weeklyboard.dto.LoginRequest;
import com.avigail.weeklyboard.security.AccountPrincipal;
import com.avigail.weeklyboard.service.AccountService;
import com.avigail.weeklyboard.service.AuthenticationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthenticationService authenticationService;
    private final AuthenticationManager authenticationManager;
    private final AccountService accounts;
    private final SecurityContextRepository securityContextRepository;

    public AuthController(
        AuthenticationService authenticationService,
        AuthenticationManager authenticationManager,
        AccountService accounts,
        SecurityContextRepository securityContextRepository
    ) {
        this.authenticationService = authenticationService;
        this.authenticationManager = authenticationManager;
        this.accounts = accounts;
        this.securityContextRepository = securityContextRepository;
    }

    @GetMapping("/csrf")
    public Map<String, String> csrf(CsrfToken csrfToken) {
        return Map.of("token", csrfToken.getToken());
    }

    @PostMapping("/login")
    public ResponseEntity<AccountResponse> login(
        @Valid @RequestBody LoginRequest request,
        HttpServletRequest servletRequest,
        HttpServletResponse servletResponse
    ) {
        AuthenticationService.LoginResult result = authenticationService.login(request);
        if (!result.authenticated()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        if (servletRequest.getSession(false) != null) {
            servletRequest.changeSessionId();
        }
        saveAuthentication(result.authentication(), servletRequest, servletResponse);
        AccountPrincipal principal = (AccountPrincipal) result.authentication().getPrincipal();
        return ResponseEntity.ok(accounts.getAccount(principal.getId()));
    }

    @GetMapping("/me")
    public AccountResponse me(Authentication authentication) {
        return accounts.getAccount(principal(authentication).getId());
    }

    @PostMapping("/change-pin")
    public AccountResponse changePin(
        @Valid @RequestBody ChangePinRequest request,
        Authentication currentAuthentication,
        HttpServletRequest servletRequest,
        HttpServletResponse servletResponse
    ) {
        AccountPrincipal currentPrincipal = principal(currentAuthentication);
        accounts.changePin(currentPrincipal.getId(), request.currentPin(), request.newPin());
        Authentication updatedAuthentication = authenticationManager.authenticate(
            org.springframework.security.authentication.UsernamePasswordAuthenticationToken
                .unauthenticated(currentPrincipal.getUsername(), request.newPin())
        );
        saveAuthentication(updatedAuthentication, servletRequest, servletResponse);
        return accounts.getAccount(currentPrincipal.getId());
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
        Authentication authentication,
        HttpServletRequest request,
        HttpServletResponse response
    ) {
        new SecurityContextLogoutHandler().logout(request, response, authentication);
        securityContextRepository.saveContext(SecurityContextHolder.createEmptyContext(), request, response);
        return ResponseEntity.noContent().build();
    }

    private void saveAuthentication(
        Authentication authentication,
        HttpServletRequest request,
        HttpServletResponse response
    ) {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, request, response);
    }

    private AccountPrincipal principal(Authentication authentication) {
        if (authentication == null || !(authentication.getPrincipal() instanceof AccountPrincipal principal)) {
            throw new BadCredentialsException("A signed-in account is required.");
        }
        return principal;
    }
}
