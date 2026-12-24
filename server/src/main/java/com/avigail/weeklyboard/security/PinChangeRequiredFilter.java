package com.avigail.weeklyboard.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

public class PinChangeRequiredFilter extends OncePerRequestFilter {
    private static final Set<String> ALLOWED_PATHS = Set.of(
        "/api/auth/me",
        "/api/auth/change-pin",
        "/api/auth/logout",
        "/api/auth/csrf"
    );

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
            && authentication.getPrincipal() instanceof AccountPrincipal principal
            && principal.isPinChangeRequired()
            && !ALLOWED_PATHS.contains(request.getRequestURI())) {
            response.setStatus(HttpStatus.PRECONDITION_REQUIRED.value());
            response.setContentType("application/json");
            response.getWriter().write("{\"message\":\"Change your initial PIN to continue.\"}");
            return;
        }
        chain.doFilter(request, response);
    }
}
