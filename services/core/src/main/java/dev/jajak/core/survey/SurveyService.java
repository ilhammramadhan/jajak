package dev.jajak.core.survey;

import com.fasterxml.jackson.databind.JsonNode;
import dev.jajak.core.rules.Survey;
import dev.jajak.core.web.ApiException;
import dev.jajak.core.web.Json;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SurveyService {
    private final SurveyRepository surveys;
    private final Json json;

    SurveyService(SurveyRepository surveys, Json json) {
        this.surveys = surveys;
        this.json = json;
    }

    SurveyDetail get(String id) {
        return surveys.find(id).orElseThrow(ApiException::notFound);
    }

    @Transactional
    SurveyDetail create(String title, JsonNode draft) {
        requireReadable(draft);
        var slug = title.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        return get(surveys.create(slug.isEmpty() ? "survey" : slug, draft));
    }

    @Transactional
    SurveyDetail saveDraft(String id, JsonNode draft) {
        requireReadable(draft);
        if (!surveys.saveDraft(id, draft)) throw ApiException.notFound();
        return get(id);
    }

    /** The BFF has checked the draft at this revision; a newer one has to be checked again first. */
    @Transactional
    public SurveyDetail publish(String id, int revision) {
        int current = surveys.lockRevision(id).orElseThrow(ApiException::notFound);
        if (current != revision) throw new ApiException(HttpStatus.CONFLICT, "DRAFT_CHANGED");
        surveys.publish(id);
        return get(id);
    }

    @Transactional
    SurveyDetail close(String id) {
        if (!surveys.close(id)) throw new ApiException(HttpStatus.CONFLICT, "NOT_PUBLISHED");
        return get(id);
    }

    /** A draft may be incomplete, but the rules have to be able to read it once it's published. */
    private void requireReadable(JsonNode draft) {
        try {
            var survey = json.convert(draft, Survey.class);
            if (survey.pages() != null && survey.quotas() != null) return;
        } catch (IllegalArgumentException e) {
            // Falls through to the same answer.
        }
        throw new ApiException(HttpStatus.BAD_REQUEST, "BAD_REQUEST");
    }
}
