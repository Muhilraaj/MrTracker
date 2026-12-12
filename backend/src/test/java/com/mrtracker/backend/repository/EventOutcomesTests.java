package com.mrtracker.backend.repository;

import org.bson.Document;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;

import java.time.Instant;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.*;

class EventOutcomesTests {
    @Test
    void groupsUtcDaysByActionAndStatusWithoutReturningEventDocuments() {
        var mongo = mock(MongoTemplate.class);
        var pipeline = ArgumentCaptor.forClass(Aggregation.class);
        var groups = List.of(
                new Document("_id", new Document("actionId", "a").append("status", 30))
                        .append("days", List.of("2024-02-29", "2024-03-01")),
                new Document("_id", new Document("actionId", "a").append("status", 10))
                        .append("days", List.of("2024-03-02")));
        when(mongo.aggregate(pipeline.capture(), eq("events"), eq(Document.class)))
                .thenReturn(new AggregationResults<>(groups, new Document()));

        var results = new EventRepositoryCustomImpl(mongo).getOutcomes(
                Instant.parse("2024-02-01T00:00:00Z"), Instant.parse("2024-03-31T23:59:59Z"));
        assertEquals(Set.of("2024-02-29", "2024-03-01"), results.get("a").completed());
        assertEquals(Set.of("2024-03-02"), results.get("a").cancelled());
        var stages = pipeline.getValue().toPipeline(Aggregation.DEFAULT_CONTEXT);
        var group = stages.getLast().get("$group", Document.class);
        assertEquals(new Document("actionId", "$actionId").append("status", "$status"), group.get("_id"));
        assertEquals(new Document("$addToSet", "$day"), group.get("days"));
    }
}
