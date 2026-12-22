package dev.jajak.core.survey;

import com.fasterxml.jackson.databind.JsonNode;
import dev.jajak.core.web.ApiException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Surveys for the back office. The BFF checks who may call what. */
@RestController
@RequestMapping("/surveys")
class SurveyController {
    record NewSurvey(String title, JsonNode draft) {}

    record Publish(int revision) {}

    private final SurveyRepository surveys;
    private final SurveyService service;

    SurveyController(SurveyRepository surveys, SurveyService service) {
        this.surveys = surveys;
        this.service = service;
    }

    @GetMapping
    List<SurveyRow> listSurveys() {
        return surveys.findAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    SurveyDetail createSurvey(@RequestBody NewSurvey body) {
        return service.create(body.title(), body.draft());
    }

    @GetMapping("/{id}")
    SurveyDetail getSurvey(@PathVariable String id) {
        return service.get(id);
    }

    @PutMapping("/{id}/draft")
    SurveyDetail saveDraft(@PathVariable String id, @RequestBody JsonNode draft) {
        return service.saveDraft(id, draft);
    }

    @PostMapping("/{id}/publish")
    SurveyDetail publishSurvey(@PathVariable String id, @RequestBody Publish body) {
        return service.publish(id, body.revision());
    }

    @PostMapping("/{id}/close")
    SurveyDetail closeSurvey(@PathVariable String id) {
        return service.close(id);
    }

    @GetMapping("/{id}/versions/{version}")
    JsonNode getVersion(@PathVariable String id, @PathVariable int version) {
        return surveys.findVersion(id, version).orElseThrow(ApiException::notFound);
    }
}
