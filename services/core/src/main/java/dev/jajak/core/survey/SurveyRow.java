package dev.jajak.core.survey;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.List;

/** A survey as the back office sees it. */
public record SurveyRow(
        String id,
        String slug,
        JsonNode title,
        SurveyStatus status,
        int version,
        int completed,
        List<QuotaCount> quotas,
        Instant updatedAt) {

    public enum SurveyStatus { draft, published, closed }

    public record QuotaCount(String id, String label, int cap, int completed, int screenedOut) {}
}
