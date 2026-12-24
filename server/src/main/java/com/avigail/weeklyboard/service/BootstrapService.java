package com.avigail.weeklyboard.service;

import com.avigail.weeklyboard.model.AppUser;
import com.avigail.weeklyboard.model.Board;
import com.avigail.weeklyboard.model.BoardMembership;
import com.avigail.weeklyboard.model.CalendarEvent;
import com.avigail.weeklyboard.model.DutyTemplate;
import com.avigail.weeklyboard.repository.AppUserRepository;
import com.avigail.weeklyboard.repository.BoardMembershipRepository;
import com.avigail.weeklyboard.repository.BoardRepository;
import com.avigail.weeklyboard.repository.DutyTemplateRepository;
import com.avigail.weeklyboard.repository.CalendarEventRepository;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class BootstrapService {
    private static final Pattern USERNAME_PATTERN = Pattern.compile("^[a-zA-Z0-9._-]{3,30}$");
    private static final Pattern PIN_PATTERN = Pattern.compile("^\\d{4}$");

    private final AppUserRepository users;
    private final BoardRepository boards;
    private final BoardMembershipRepository memberships;
    private final DutyTemplateRepository dutyTemplates;
    private final CalendarEventRepository events;
    private final PasswordEncoder pinEncoder;
    private final String adminUsername;
    private final String adminDisplayName;
    private final String adminPin;
    private final String familyPin;

    public BootstrapService(
        AppUserRepository users,
        BoardRepository boards,
        BoardMembershipRepository memberships,
        DutyTemplateRepository dutyTemplates,
        CalendarEventRepository events,
        PasswordEncoder pinEncoder,
        @Value("${app.bootstrap-admin.username:}") String adminUsername,
        @Value("${app.bootstrap-admin.display-name:}") String adminDisplayName,
        @Value("${app.bootstrap-admin.pin:}") String adminPin,
        @Value("${app.bootstrap-family.pin:}") String familyPin
    ) {
        this.users = users;
        this.boards = boards;
        this.memberships = memberships;
        this.dutyTemplates = dutyTemplates;
        this.events = events;
        this.pinEncoder = pinEncoder;
        this.adminUsername = adminUsername.trim().toLowerCase();
        this.adminDisplayName = adminDisplayName.trim();
        this.adminPin = adminPin;
        this.familyPin = familyPin;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void initializeOwnerAndBoards() {
        AppUser owner = users.findFirstByAdminTrueOrderByUsernameAsc().orElseGet(this::createInitialAdmin);
        Board family = boards.findByKey("family").orElseGet(
            () -> boards.save(new Board("family", "Matityahu Family Board", false, owner))
        );
        Board privateBoard = boards.findByKey("private").orElseGet(
            () -> boards.save(new Board("private", "Private Board", true, owner))
        );
        ensureMembership(owner, family);
        ensureMembership(owner, privateBoard);
        ensureFamilyUsers(family);
        ensureDutyTemplates(family);
        updateExistingFamilyDuties(family);
    }

    private void ensureFamilyUsers(Board family) {
        List<MemberSeed> seeds = List.of(
            new MemberSeed("dad", "אבא"),
            new MemberSeed("mom", "אמא"),
            new MemberSeed("yael", "יעל"),
            new MemberSeed("ayala", "אילה"),
            new MemberSeed("david", "דוד"),
            new MemberSeed("yehudit", "יהודית"),
            new MemberSeed("yosef", "יוסף")
        );
        boolean hasMissingAccounts = seeds.stream().anyMatch(seed -> !users.existsByUsernameIgnoreCase(seed.username()));
        if (hasMissingAccounts && !PIN_PATTERN.matcher(familyPin).matches()) {
            throw new IllegalStateException(
                "Set APP_BOOTSTRAP_FAMILY_PIN to a temporary four-digit PIN before creating the family accounts."
            );
        }
        for (MemberSeed seed : seeds) {
            AppUser member = users.findByUsernameIgnoreCase(seed.username()).orElseGet(() -> users.save(new AppUser(
                seed.username(),
                seed.displayName(),
                pinEncoder.encode(familyPin),
                false,
                true
            )));
            ensureMembership(member, family);
        }
    }

    private void ensureDutyTemplates(Board family) {
        ensureDutyTemplate(family, "yosef-pickup", "מי לוקח את יוסף",
            CalendarEvent.Recurrence.DAILY, null, LocalTime.of(16, 0), LocalTime.of(16, 30),
            CalendarEvent.Period.LUNCH, null);
        ensureDutyTemplate(family, "vegetables-tuesday", "ירקות מליפנר",
            CalendarEvent.Recurrence.WEEKLY, DayOfWeek.TUESDAY, null, null, null, null);
        ensureDutyTemplate(family, "eggs-wednesday", "ביצים",
            CalendarEvent.Recurrence.WEEKLY, DayOfWeek.WEDNESDAY, null, null, null, null);
        ensureDutyTemplate(family, "wash-friday", "שטיפה",
            CalendarEvent.Recurrence.WEEKLY, DayOfWeek.FRIDAY, LocalTime.of(13, 0), LocalTime.of(14, 0),
            CalendarEvent.Period.LUNCH, requireSeedUser("yehudit"));
        ensureDutyTemplate(family, "wash-motzaei-shabbat", "שטיפה",
            CalendarEvent.Recurrence.WEEKLY, DayOfWeek.SATURDAY, LocalTime.of(20, 0),
            LocalTime.of(21, 0), CalendarEvent.Period.EVENING, requireSeedUser("ayala"));
        ensureDutyTemplate(family, "ironing", "גיהוץ",
            CalendarEvent.Recurrence.WEEKLY, null, null, null, null, null);
        ensureDutyTemplate(family, "hang-laundry", "תליית כביסה",
            CalendarEvent.Recurrence.WEEKLY, null, null, null, null, null);
    }

    private void updateExistingFamilyDuties(Board family) {
        dutyTemplates.findByBoard_IdAndKey(family.getId(), "yosef-pickup")
            .ifPresent(template -> template.setSchedule(LocalTime.of(16, 0), LocalTime.of(16, 30),
                CalendarEvent.Period.LUNCH));
        dutyTemplates.findByBoard_IdAndKey(family.getId(), "wash-friday")
            .ifPresent(template -> template.setSchedule(LocalTime.of(13, 0), LocalTime.of(14, 0),
                CalendarEvent.Period.LUNCH));
        dutyTemplates.findByBoard_IdAndKey(family.getId(), "yosef-pickup-friday")
            .ifPresent(dutyTemplates::delete);
        dutyTemplates.findByBoard_IdAndKey(family.getId(), "wash-motzaei-shabbat")
            .ifPresent(template -> template.setSchedule(LocalTime.of(20, 0), LocalTime.of(21, 0),
                CalendarEvent.Period.EVENING));

        List<CalendarEvent> familyEvents = events.findAllByBoard_Id(family.getId());
        boolean fridayPickupExists = familyEvents.stream().anyMatch(other ->
            other.getRecurrence() == CalendarEvent.Recurrence.WEEKLY
                && (other.getDescription().equals("מי לוקחת את יוסף")
                    || other.getDescription().equals("מי לוקח את יוסף"))
                && other.getEventDate().getDayOfWeek() == DayOfWeek.FRIDAY);
        for (CalendarEvent event : familyEvents) {
            if (event.getRecurrence() == CalendarEvent.Recurrence.DAILY
                && event.getDescription().equals("מי לוקח את יוסף")
                && event.getStartTime().equals(LocalTime.of(16, 0))
                && event.getEndTime().equals(LocalTime.of(16, 30))) {
                if (event.getPeriod() != CalendarEvent.Period.LUNCH) {
                    event.update(event.getDescription(), event.getEventDate(), event.getStartTime(),
                        event.getEndTime(), CalendarEvent.Period.LUNCH, event.getRecurrence(),
                        event.getDefaultAssignee(), event.getColor());
                }
                event.setSkipFriday(true);
                if (!fridayPickupExists) {
                    LocalDate friday = event.getEventDate().with(TemporalAdjusters.nextOrSame(DayOfWeek.FRIDAY));
                    events.save(new CalendarEvent(family, event.getCreator(), "מי לוקח את יוסף", friday,
                        LocalTime.of(12, 0), LocalTime.of(12, 30), CalendarEvent.Period.LUNCH,
                        CalendarEvent.Recurrence.WEEKLY, null, null));
                    fridayPickupExists = true;
                }
            }
            if (event.getRecurrence() == CalendarEvent.Recurrence.WEEKLY
                && event.getEventDate().getDayOfWeek() == DayOfWeek.FRIDAY
                && (event.getDescription().equals("מי לוקחת את יוסף")
                    || event.getDescription().equals("מי לוקח את יוסף"))
                && (!event.getStartTime().equals(LocalTime.of(12, 0))
                    || !event.getEndTime().equals(LocalTime.of(12, 30))
                    || !event.getDescription().equals("מי לוקח את יוסף")
                    || event.getPeriod() != CalendarEvent.Period.LUNCH)) {
                event.update("מי לוקח את יוסף", event.getEventDate(), LocalTime.of(12, 0),
                    LocalTime.of(12, 30), CalendarEvent.Period.LUNCH, event.getRecurrence(),
                    event.getDefaultAssignee(), event.getColor());
            }
            if (event.getRecurrence() == CalendarEvent.Recurrence.WEEKLY
                && event.getEventDate().getDayOfWeek() == DayOfWeek.SATURDAY
                && event.getDescription().contains("שטיפה")
                && (event.getDescription().contains("אילה")
                    || event.getDescription().contains("איילה")
                    || event.getDefaultAssignee() != null
                        && event.getDefaultAssignee().getUsername().equals("ayala"))
                && (!event.getStartTime().equals(LocalTime.of(20, 0))
                    || !event.getEndTime().equals(LocalTime.of(21, 0))
                    || event.getPeriod() != CalendarEvent.Period.EVENING)) {
                event.update(event.getDescription(), event.getEventDate(), LocalTime.of(20, 0),
                    LocalTime.of(21, 0), CalendarEvent.Period.EVENING, event.getRecurrence(),
                    event.getDefaultAssignee(), event.getColor());
            }
            if (event.getRecurrence() == CalendarEvent.Recurrence.WEEKLY
                && event.getEventDate().getDayOfWeek() == DayOfWeek.FRIDAY
                && event.getDescription().contains("שטיפה")
                && (event.getDescription().contains("יהודית")
                    || event.getDefaultAssignee() != null
                        && event.getDefaultAssignee().getUsername().equals("yehudit"))
                && (!event.getStartTime().equals(LocalTime.of(13, 0))
                    || !event.getEndTime().equals(LocalTime.of(14, 0))
                    || event.getPeriod() != CalendarEvent.Period.LUNCH)) {
                event.update(event.getDescription(), event.getEventDate(), LocalTime.of(13, 0),
                    LocalTime.of(14, 0), CalendarEvent.Period.LUNCH, event.getRecurrence(),
                    event.getDefaultAssignee(), event.getColor());
            }
        }
    }

    private AppUser requireSeedUser(String username) {
        return users.findByUsernameIgnoreCase(username)
            .orElseThrow(() -> new IllegalStateException("Could not find seeded family user " + username + "."));
    }

    private void ensureDutyTemplate(
        Board board,
        String key,
        String title,
        CalendarEvent.Recurrence recurrence,
        DayOfWeek weekday,
        LocalTime startTime,
        LocalTime endTime,
        CalendarEvent.Period period,
        AppUser defaultAssignee
    ) {
        if (dutyTemplates.findByBoard_IdAndKey(board.getId(), key).isEmpty()) {
            dutyTemplates.save(new DutyTemplate(
                board, key, title, recurrence, weekday, startTime, endTime, period, defaultAssignee
            ));
        }
    }

    private AppUser createInitialAdmin() {
        if (!USERNAME_PATTERN.matcher(adminUsername).matches()
            || adminDisplayName.isBlank()
            || !PIN_PATTERN.matcher(adminPin).matches()) {
            throw new IllegalStateException(
                "Set APP_BOOTSTRAP_ADMIN_USERNAME, APP_BOOTSTRAP_ADMIN_DISPLAY_NAME, and a four-digit "
                    + "APP_BOOTSTRAP_ADMIN_PIN before starting with an empty database."
            );
        }
        if (users.existsByUsernameIgnoreCase(adminUsername)) {
            throw new IllegalStateException("The bootstrap administrator username is already assigned.");
        }
        return users.save(new AppUser(
            adminUsername,
            adminDisplayName,
            pinEncoder.encode(adminPin),
            true,
            false
        ));
    }

    private void ensureMembership(AppUser user, Board board) {
        if (!memberships.existsByUser_IdAndBoard_Id(user.getId(), board.getId())) {
            memberships.save(new BoardMembership(user, board));
        }
    }

    private record MemberSeed(String username, String displayName) {
    }
}
