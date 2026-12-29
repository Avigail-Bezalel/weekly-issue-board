package com.avigail.weeklyboard.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.avigail.weeklyboard.dto.ShareBoardEmailRequest;
import com.avigail.weeklyboard.dto.EventResponse;
import com.avigail.weeklyboard.model.Board;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Properties;
import java.util.UUID;
import java.util.stream.IntStream;
import org.apache.pdfbox.Loader;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.web.server.ResponseStatusException;

class BoardEmailServiceTest {
    private final BoardAccessService access = mock(BoardAccessService.class);
    private final CalendarEventService events = mock(CalendarEventService.class);
    private final WeeklyBoardPdfService pdf = new WeeklyBoardPdfService();
    private final JavaMailSender sender = mock(JavaMailSender.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<JavaMailSender> senderProvider = mock(ObjectProvider.class);

    @Test
    void sendsSelectedWeekAsPdfAttachment() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID boardId = UUID.randomUUID();
        LocalDate start = LocalDate.parse("2026-12-20");
        when(access.requireAccess(userId, boardId)).thenReturn(new Board("family", "Family Board", false, null));
        when(events.list(userId, boardId, start, start.plusDays(6))).thenReturn(List.of());
        when(senderProvider.getIfAvailable()).thenReturn(sender);
        MimeMessage message = new MimeMessage(Session.getInstance(new Properties()));
        when(sender.createMimeMessage()).thenReturn(message);

        BoardEmailService service = new BoardEmailService(access, events, pdf, senderProvider,
            "smtp.example.com", "sender@example.com");
        service.send(userId, boardId, new ShareBoardEmailRequest("recipient@example.com", start, "en"));

        verify(sender).send(message);
        verify(events).list(userId, boardId, start, start.plusDays(6));
        message.saveChanges();
        assertEquals("recipient@example.com", message.getAllRecipients()[0].toString());
        MimeMultipart parts = (MimeMultipart) message.getContent();
        Part attachment = null;
        for (int index = 0; index < parts.getCount(); index++) {
            Part part = parts.getBodyPart(index);
            if (Part.ATTACHMENT.equals(part.getDisposition())) attachment = part;
        }
        assertTrue(attachment != null);
        assertEquals("weekly-board-2026-12-20.pdf", attachment.getFileName());
        assertTrue(attachment.getContentType().startsWith("application/pdf"));
        try (var document = Loader.loadPDF(attachment.getInputStream().readAllBytes())) {
            assertEquals(1, document.getNumberOfPages());
        }
    }

    @Test
    void refusesToSendWithoutSmtpConfiguration() {
        UUID userId = UUID.randomUUID();
        UUID boardId = UUID.randomUUID();
        when(access.requireAccess(userId, boardId)).thenReturn(new Board("family", "Family Board", false, null));
        BoardEmailService service = new BoardEmailService(access, events, pdf, senderProvider, "", "");

        ResponseStatusException error = assertThrows(ResponseStatusException.class, () ->
            service.send(userId, boardId,
                new ShareBoardEmailRequest("recipient@example.com", LocalDate.parse("2026-12-20"), "en")));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, error.getStatusCode());
        verifyNoInteractions(sender);
    }

    @Test
    void pdfPaginatesManyHebrewEvents() throws Exception {
        UUID boardId = UUID.randomUUID();
        LocalDate start = LocalDate.parse("2026-12-20");
        List<EventResponse> week = IntStream.range(0, 70).mapToObj(index -> new EventResponse(
            UUID.randomUUID(), boardId, "אירוע משפחתי מספר " + index, start,
            LocalTime.of(9, 0), LocalTime.of(10, 0), "morning", null, List.of(), null,
            UUID.randomUUID(), "אמא", null, null, null, start, null, false, List.of(), null, null, null
        )).toList();

        try (var document = Loader.loadPDF(pdf.render("לוח משפחתי", start, week, true))) {
            assertTrue(document.getNumberOfPages() > 1);
        }
    }
}
