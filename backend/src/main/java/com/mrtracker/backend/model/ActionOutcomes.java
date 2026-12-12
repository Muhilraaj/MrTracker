package com.mrtracker.backend.model;

import java.util.HashSet;
import java.util.Set;

/** Distinct UTC calendar dates only, without event IDs, timestamps or pending records. */
public record ActionOutcomes(Set<String> completed, Set<String> cancelled) {
    public ActionOutcomes() {
        this(new HashSet<>(), new HashSet<>());
    }
}
