package com.mrtracker.backend.controller;


import com.mrtracker.backend.model.Event;
import com.mrtracker.backend.model.ActionOutcomes;
import com.mrtracker.backend.service.EventService;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/events")
public class EventController {

    private final EventService eventService;

    public EventController(EventService eventService){
        this.eventService = eventService;
    }

    // 🟢 Get all events
    @GetMapping
    public List<Event> getEvents() {
        return eventService.getAllEvents();
    }

    @GetMapping("/range")
    public Map<String,List<Event>> getEventsByDate(@RequestParam Instant startDate,@RequestParam Instant endDate) {
        return eventService.getEventsByDate(startDate,endDate);
    }

    @GetMapping("/outcomes")
    public Map<String, ActionOutcomes> getOutcomes(@RequestParam Instant startDate, @RequestParam Instant endDate) {
        return eventService.getOutcomes(startDate, endDate);
    }

    @GetMapping("/completion")
    public Map<String, EventService.Completion> getCompletion(@RequestParam Instant startDate, @RequestParam Instant endDate) {
        return eventService.getCompletion(startDate, endDate);
    }

    @PostMapping
    public void postEvent(@RequestBody Event event){
        eventService.postEvent(event);
    }
}
