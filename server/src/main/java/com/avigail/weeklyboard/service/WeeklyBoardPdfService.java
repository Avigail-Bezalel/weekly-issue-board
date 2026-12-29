package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.dto.EventResponse;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.font.LineBreakMeasurer;
import java.awt.font.TextAttribute;
import java.awt.font.TextLayout;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.text.AttributedString;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.graphics.image.JPEGFactory;
import org.apache.pdfbox.pdmodel.graphics.image.PDImageXObject;
import org.springframework.stereotype.Service;

@Service
public class WeeklyBoardPdfService {
    private static final int WIDTH = 1240;
    private static final int HEIGHT = 1754;
    private static final int MARGIN = 80;
    private static final Font TITLE_FONT = new Font(Font.SANS_SERIF, Font.BOLD, 38);
    private static final Font DAY_FONT = new Font(Font.SANS_SERIF, Font.BOLD, 27);
    private static final Font EVENT_FONT = new Font(Font.SANS_SERIF, Font.PLAIN, 22);
    private static final Font META_FONT = new Font(Font.SANS_SERIF, Font.PLAIN, 18);

    public byte[] render(String boardName, LocalDate start, List<EventResponse> events, boolean hebrew)
        throws IOException {
        return render(boardName, start, events, hebrew, false);
    }

    public byte[] render(String boardName, LocalDate start, List<EventResponse> events, boolean hebrew,
                         boolean hideCreators) throws IOException {
        LocalDate end = start.plusDays(6);
        List<BufferedImage> images = new ArrayList<>();
        Page page = new Page(boardName, start, end, hebrew, hideCreators, 1);
        for (int dayIndex = 0; dayIndex < 7; dayIndex++) {
            LocalDate date = start.plusDays(dayIndex);
            List<EventResponse> dayEvents = events.stream()
                .filter(event -> event.date().equals(date))
                .toList();
            if (page.y + 120 > HEIGHT - MARGIN) {
                images.add(page.finish());
                page = new Page(boardName, start, end, hebrew, hideCreators, images.size() + 1);
            }
            page.dayHeading(date);
            if (dayEvents.isEmpty()) {
                page.emptyDay();
            }
            for (EventResponse event : dayEvents) {
                int eventHeight = page.eventHeight(event);
                if (page.y + eventHeight > HEIGHT - MARGIN) {
                    images.add(page.finish());
                    page = new Page(boardName, start, end, hebrew, hideCreators, images.size() + 1);
                    page.dayHeading(date);
                }
                page.event(event);
            }
            page.y += 22;
        }
        images.add(page.finish());

        try (PDDocument document = new PDDocument(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            for (BufferedImage image : images) {
                PDPage pdfPage = new PDPage(PDRectangle.A4);
                document.addPage(pdfPage);
                PDImageXObject pdfImage = JPEGFactory.createFromImage(document, image, 0.85f);
                try (PDPageContentStream stream = new PDPageContentStream(document, pdfPage)) {
                    stream.drawImage(pdfImage, 0, 0, PDRectangle.A4.getWidth(), PDRectangle.A4.getHeight());
                }
            }
            document.save(output);
            return output.toByteArray();
        }
    }

    private static final class Page {
        private final BufferedImage image = new BufferedImage(WIDTH, HEIGHT, BufferedImage.TYPE_INT_RGB);
        private final Graphics2D graphics = image.createGraphics();
        private final boolean hebrew;
        private final boolean hideCreators;
        private int y;

        private Page(String boardName, LocalDate start, LocalDate end, boolean hebrew, boolean hideCreators, int number) {
            this.hebrew = hebrew;
            this.hideCreators = hideCreators;
            graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, WIDTH, HEIGHT);
            graphics.setColor(new Color(45, 67, 142));
            draw(boardName, TITLE_FONT, MARGIN, 112);
            graphics.setColor(new Color(86, 97, 117));
            String range = start.format(DateTimeFormatter.ISO_DATE) + " – " + end.format(DateTimeFormatter.ISO_DATE);
            draw((hebrew ? "השבוע: " : "Week: ") + range, META_FONT, MARGIN, 152);
            draw((hebrew ? "עמוד " : "Page ") + number, META_FONT, MARGIN, HEIGHT - 42);
            graphics.setColor(new Color(217, 224, 239));
            graphics.setStroke(new BasicStroke(2));
            graphics.drawLine(MARGIN, 172, WIDTH - MARGIN, 172);
            y = 211;
        }

        private void dayHeading(LocalDate date) {
            Locale locale = hebrew ? Locale.forLanguageTag("he") : Locale.ENGLISH;
            String heading = date.getDayOfWeek().getDisplayName(TextStyle.FULL, locale)
                + " · " + date.format(DateTimeFormatter.ISO_DATE);
            graphics.setColor(new Color(240, 243, 250));
            graphics.fillRoundRect(MARGIN, y - 31, WIDTH - MARGIN * 2, 48, 10, 10);
            graphics.setColor(new Color(34, 48, 81));
            draw(heading, DAY_FONT, MARGIN + 17, y + 2);
            y += 66;
        }

        private void emptyDay() {
            graphics.setColor(new Color(112, 121, 137));
            draw(hebrew ? "אין אירועים" : "No events", META_FONT, MARGIN + 18, y);
            y += 37;
        }

        private int eventHeight(EventResponse event) {
            return 58 + titleLines(event.title()).size() * 30 + participantLines(event).size() * 20;
        }

        private void event(EventResponse event) {
            graphics.setColor(new Color(44, 56, 83));
            String time = event.startTime() + "–" + event.endTime();
            String period = switch (event.period()) {
                case "morning" -> hebrew ? "בוקר" : "Morning";
                case "lunch" -> hebrew ? "צהריים" : "Afternoon";
                default -> hebrew ? "ערב" : "Evening";
            };
            draw(period + " · " + time, META_FONT, MARGIN + 18, y);
            y += 31;
            for (TextLayout line : titleLines(event.title())) {
                draw(line, MARGIN + 18, y);
                y += 30;
            }
            String creator = hideCreators || event.creatorName() == null ? "" : event.creatorName();
            String assignee = event.assignedUserName() == null ? ""
                : (hebrew ? "אחראי/ת: " : "Assigned: ") + event.assignedUserName();
            String byline = String.join(" · ", List.of(creator, assignee).stream().filter(s -> !s.isBlank()).toList());
            graphics.setColor(new Color(105, 114, 132));
            draw(byline, META_FONT, MARGIN + 18, y);
            y += 27;
            for (TextLayout line : participantLines(event)) {
                draw(line, MARGIN + 18, y);
                y += 20;
            }
        }

        private List<TextLayout> titleLines(String text) {
            return wrappedLines(text, EVENT_FONT);
        }

        private List<TextLayout> participantLines(EventResponse event) {
            if (event.participants().isEmpty()) {
                return List.of();
            }
            String names = String.join(", ",
                event.participants().stream().map(participant -> participant.displayName()).toList());
            return wrappedLines((hebrew ? "משתתפים: " : "Participants: ") + names, META_FONT);
        }

        private List<TextLayout> wrappedLines(String text, Font font) {
            AttributedString attributed = new AttributedString(text.isBlank() ? " " : text);
            attributed.addAttribute(TextAttribute.FONT, font);
            var iterator = attributed.getIterator();
            LineBreakMeasurer measurer = new LineBreakMeasurer(iterator, graphics.getFontRenderContext());
            List<TextLayout> lines = new ArrayList<>();
            while (measurer.getPosition() < iterator.getEndIndex()) {
                lines.add(measurer.nextLayout(WIDTH - MARGIN * 2 - 36));
            }
            return lines;
        }

        private void draw(String text, Font font, int x, int baseline) {
            if (text.isEmpty()) return;
            draw(new TextLayout(text, font, graphics.getFontRenderContext()), x, baseline);
        }

        private void draw(TextLayout line, int x, int baseline) {
            float position = hebrew ? WIDTH - x - line.getAdvance() : x;
            line.draw(graphics, position, baseline);
        }

        private BufferedImage finish() {
            graphics.dispose();
            return image;
        }
    }
}
