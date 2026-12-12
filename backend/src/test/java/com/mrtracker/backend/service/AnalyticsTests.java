package com.mrtracker.backend.service;

import com.mrtracker.backend.model.Action;
import com.mrtracker.backend.model.ActionOutcomes;
import com.mrtracker.backend.repository.EventRepo;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AnalyticsTests {
    private static final Instant START = Instant.parse("2024-01-01T00:00:00Z");
    private static final Instant END = Instant.parse("2024-01-12T23:59:59.999Z");
    private final EventRepo repo = mock(EventRepo.class);
    private final ActionService actions = mock(ActionService.class);
    private final EventService events = new EventService(repo, actions);

    private Action action(boolean active) {
        Action action = new Action();
        action.setId("a");
        action.setActive(active);
        action.setActiveFromDate(START);
        when(actions.getDailyActions()).thenReturn(List.of(action));
        return action;
    }

    @Test
    void deactivationKeepsSameDayCompletionWithoutAddingLaterMisses() {
        var action = action(true);
        ActionService.setActivity(action, false, START);
        when(repo.getOutcomes(START, END)).thenReturn(Map.of("a",
                new ActionOutcomes(Set.of("2024-01-01"), Set.of())));
        assertEquals(new EventService.Completion(1, 1), events.getCompletion(START, END).get("a"));
    }

    @Test
    void scheduleExcludesGapsAndPreservesEarlierMissedDays() {
        var action = action(true);
        ActionService.setActivity(action, false, START.plus(2, ChronoUnit.DAYS));
        ActionService.setActivity(action, false, START.plus(3, ChronoUnit.DAYS));
        ActionService.setActivity(action, true, START.plus(5, ChronoUnit.DAYS));
        ActionService.setActivity(action, false, START.plus(7, ChronoUnit.DAYS));
        assertEquals(2, action.getInactivePeriods().size());
        assertEquals(new EventService.Completion(0, 4), events.getCompletion(START, END).get("a"));
    }

    @Test
    void legacyInactiveActionsHaveOnlyRecordedOutcomesUntilReactivated() {
        var action = action(false);
        when(repo.getOutcomes(START, END)).thenReturn(Map.of("a",
                new ActionOutcomes(Set.of("2024-01-01"), Set.of("2024-01-02"))));
        assertEquals(new EventService.Completion(1, 2), events.getCompletion(START, END).get("a"));
        ActionService.setActivity(action, true, START.plus(10, ChronoUnit.DAYS));
        assertEquals(new EventService.Completion(1, 4), events.getCompletion(START, END).get("a"));
    }

    @Test
    void sameDayToggleDoesNotCreateGap() {
        var action = action(true);
        ActionService.setActivity(action, false, START);
        ActionService.setActivity(action, true, START);
        assertTrue(action.getInactivePeriods().isEmpty());
        assertTrue(ActionService.isScheduled(action, START));
    }

    @Test
    void acceptsLeapYearAndRejectsReversedOrOversizedRanges() {
        action(true);
        assertThrows(IllegalArgumentException.class, () -> events.getOutcomes(END, START));
        assertThrows(IllegalArgumentException.class, () -> events.getOutcomes(START, START.plus(366, ChronoUnit.DAYS)));
        verifyNoInteractions(repo);
        assertEquals(366, events.getCompletion(START, Instant.parse("2024-12-31T23:59:59.999Z")).get("a").total());
    }
}
