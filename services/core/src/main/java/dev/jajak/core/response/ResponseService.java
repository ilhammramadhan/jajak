package dev.jajak.core.response;

import dev.jajak.core.response.ResponseRepository.LiveSurvey;
import dev.jajak.core.rules.Rules;
import dev.jajak.core.rules.Survey.Quota;
import dev.jajak.core.web.ApiException;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ResponseService {
    private final ResponseRepository responses;

    ResponseService(ResponseRepository responses) {
        this.responses = responses;
    }

    /** Keeps unfinished answers, and says which quotas are full by now. */
    @Transactional
    List<String> saveProgress(String slug, String member, Map<String, Object> answers) {
        var live = requireLive(slug);
        var response = responses.lockResponse(live, member);
        if (response.state() == ResponseState.in_progress) {
            responses.save(response.id(), live.version(), ResponseState.in_progress, answers, List.of());
        }
        return responses.fullQuotaIds(live.id(), live.survey().quotas());
    }

    /**
     * The final word on a response, all in one transaction. The matching quota counters stay locked from
     * the moment they're read until the new count is saved, so a quota can't be filled past its limit
     * however many people submit at once.
     */
    @Transactional
    public ResponseState submit(String slug, String member, Map<String, Object> answers) {
        var live = requireLive(slug);
        var response = responses.lockResponse(live, member);
        if (response.state() != ResponseState.in_progress) {
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_RESPONDED");
        }

        var resolved = Rules.resolve(live.survey(), answers);
        var quotas = Rules.matchingQuotas(live.survey(), resolved);
        var quotaIds = quotas.stream().map(Quota::id).toList();
        var counts = responses.lockCounts(live.id(), quotaIds);

        // Quotas come first: someone screened out early hasn't answered everything.
        var isFull = quotas.stream().anyMatch(quota -> counts.get(quota.id()) >= quota.cap());
        if (!isFull) {
            var problems = Rules.check(resolved);
            if (!problems.isEmpty()) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_FAILED", Map.of("problems", problems));
            }
        }
        var state = isFull ? ResponseState.screened_out : ResponseState.completed;
        responses.save(response.id(), live.version(), state, resolved.answers(), quotaIds);
        responses.count(live.id(), quotaIds, state);
        return state;
    }

    private LiveSurvey requireLive(String slug) {
        return responses.lockLive(slug).orElseThrow(ApiException::notFound);
    }
}
