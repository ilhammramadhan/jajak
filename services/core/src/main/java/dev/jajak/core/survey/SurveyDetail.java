package dev.jajak.core.survey;

import com.fasterxml.jackson.databind.JsonNode;

public record SurveyDetail(SurveyRow survey, JsonNode draft, int revision, boolean hasUnpublishedChanges) {}
