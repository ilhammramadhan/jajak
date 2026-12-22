package dev.jajak.core.response;

import dev.jajak.core.response.ResponseRepository.OpenSurvey;
import dev.jajak.core.response.ResponseRepository.OpenSurveyPage;
import dev.jajak.core.response.ResponseRepository.ResponseRow;
import dev.jajak.core.web.ApiException;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ResponseController {
    record AnswersBody(Map<String, Object> answers) {}

    record Progress(List<String> fullQuotaIds) {}

    record Submitted(ResponseState state) {}

    record ResponsePage(int total, List<ResponseRow> items) {}

    private final ResponseRepository responses;
    private final ResponseService service;

    ResponseController(ResponseRepository responses, ResponseService service) {
        this.responses = responses;
        this.service = service;
    }

    @GetMapping("/open-surveys")
    List<OpenSurvey> listOpenSurveys(@RequestParam(required = false) String memberId) {
        return responses.findOpen(memberId);
    }

    @GetMapping("/open-surveys/{slug}")
    OpenSurveyPage getOpenSurvey(@PathVariable String slug, @RequestParam String memberId) {
        return responses.findOpenPage(slug, memberId).orElseThrow(ApiException::notFound);
    }

    @PutMapping("/open-surveys/{slug}/responses/{memberId}")
    Progress saveProgress(@PathVariable String slug, @PathVariable String memberId, @RequestBody AnswersBody body) {
        return new Progress(service.saveProgress(slug, memberId, body.answers()));
    }

    @PostMapping("/open-surveys/{slug}/responses/{memberId}/submit")
    Submitted submitResponse(@PathVariable String slug, @PathVariable String memberId, @RequestBody AnswersBody body) {
        return new Submitted(service.submit(slug, memberId, body.answers()));
    }

    @GetMapping("/surveys/{id}/responses")
    ResponsePage listResponses(
            @PathVariable String id,
            @RequestParam(required = false) ResponseState state,
            @RequestParam(required = false) String quotaId,
            @RequestParam(defaultValue = "1") @Min(1) int page,
            @RequestParam(required = false) @Min(1) Integer pageSize) {
        return new ResponsePage(
                responses.countResponses(id, state, quotaId),
                responses.findResponses(id, state, quotaId, page, pageSize));
    }
}
