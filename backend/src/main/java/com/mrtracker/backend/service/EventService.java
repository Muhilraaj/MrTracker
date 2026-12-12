package com.mrtracker.backend.service;

import com.mrtracker.backend.model.Event;
import com.mrtracker.backend.model.ActionOutcomes;
import com.mrtracker.backend.repository.EventRepo;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class EventService {

    private final EventRepo eventRepo;
    private final ActionService actionService;


    public EventService(EventRepo eventRepo, ActionService actionService) {
        this.eventRepo = eventRepo;
        this.actionService = actionService;
    }


    public List<Event> getAllEvents() {
        return eventRepo.findAll();
    }


    public Map<String,List<Event>> getEventsByDate(Instant startOfDay,Instant endOfDay) {
        return eventRepo.getEvents(startOfDay,endOfDay);
    }

    public Map<String, ActionOutcomes> getOutcomes(Instant start, Instant end) {
        if (start.isAfter(end) || ChronoUnit.DAYS.between(start.truncatedTo(ChronoUnit.DAYS), end) >= 366) {
            throw new IllegalArgumentException("Select a range of 1 to 366 days");
        }
        return eventRepo.getOutcomes(start, end);
    }

    public record Completion(int completed, int total) {}

    // Only the two counts per action are needed for the previous period's comparison.
    public Map<String, Completion> getCompletion(Instant start, Instant end) {
        var outcomes = getOutcomes(start, end);
        var result = new HashMap<String, Completion>();
        for (var action : actionService.getDailyActions()) {
            var firstDay = action.getActiveFromDate().truncatedTo(ChronoUnit.DAYS);
            if (firstDay.isAfter(end)) continue;
            if (firstDay.isBefore(start)) firstDay = start.truncatedTo(ChronoUnit.DAYS);
            var events = outcomes.getOrDefault(action.getId(), new ActionOutcomes());
            int completed = 0;
            int total = 0;
            for (var day = firstDay; !day.isAfter(end); day = day.plus(1, ChronoUnit.DAYS)) {
                String date = day.atOffset(ZoneOffset.UTC).toLocalDate().toString();
                boolean done = events.completed().contains(date);
                if (done) completed++;
                if (done || events.cancelled().contains(date) || ActionService.isScheduled(action, day)) total++;
            }
            if (total > 0) result.put(action.getId(), new Completion(completed, total));
        }
        return result;
    }

    public void postEvent(Event event){
        Instant requestedEventDate = event.getEventDate() != null ? event.getEventDate() : Instant.now();
        Instant normalizedEventDate = requestedEventDate
                .atOffset(ZoneOffset.UTC)
                .toLocalDate()
                .atStartOfDay()
                .toInstant(ZoneOffset.UTC);
        event.setEventDate(normalizedEventDate);
        event.setUpdatedDate(Instant.now());
        eventRepo.upsert(event);
    }
}
