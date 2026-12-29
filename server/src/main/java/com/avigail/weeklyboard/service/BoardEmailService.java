package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.ShareBoardEmailRequest;
import com.avigail.weeklyboard.model.Board;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.time.format.DateTimeFormatter;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class BoardEmailService {
    private final BoardAccessService boardAccess;
    private final CalendarEventService events;
    private final WeeklyBoardPdfService pdf;
    private final ObjectProvider<JavaMailSender> mailSender;
    private final String host;
    private final String from;

    public BoardEmailService(
        BoardAccessService boardAccess,
        CalendarEventService events,
        WeeklyBoardPdfService pdf,
        ObjectProvider<JavaMailSender> mailSender,
        @Value("${spring.mail.host:}") String host,
        @Value("${app.share.mail-from:}") String from
    ) {
        this.boardAccess = boardAccess;
        this.events = events;
        this.pdf = pdf;
        this.mailSender = mailSender;
        this.host = host;
        this.from = from;
    }

    public void send(UUID userId, UUID boardId, ShareBoardEmailRequest request) {
        Board board = boardAccess.requireAccess(userId, boardId);
        JavaMailSender sender = mailSender.getIfAvailable();
        if (host.isBlank() || from.isBlank() || sender == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Email is not configured. Set SMTP_HOST and SMTP_FROM on the server.");
        }

        boolean hebrew = "he".equals(request.language());
        String boardName = board.getName();
        String dateRange = request.weekStart().format(DateTimeFormatter.ISO_DATE) + " – "
            + request.weekStart().plusDays(6).format(DateTimeFormatter.ISO_DATE);
        try {
            byte[] attachment = pdf.render(boardName, request.weekStart(),
                events.list(userId, boardId, request.weekStart(), request.weekStart().plusDays(6)),
                hebrew, request.hideCreators());
            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from);
            helper.setTo(request.recipient().trim());
            helper.setSubject((hebrew ? "לוח שבועי: " : "Weekly board: ") + boardName);
            helper.setText((hebrew ? "מצורף לוח השבוע " : "Attached is the board for ") + dateRange + ".", false);
            helper.addAttachment("weekly-board-" + request.weekStart() + ".pdf",
                new ByteArrayResource(attachment), "application/pdf");
            sender.send(message);
        } catch (MailException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                "The email could not be delivered. Check the SMTP settings and try again.", exception);
        } catch (MessagingException | IOException exception) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR,
                "The board PDF or email could not be prepared.", exception);
        }
    }
}
