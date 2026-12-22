package dev.jajak.core.response;

import com.fasterxml.jackson.databind.JsonNode;
import dev.jajak.core.rules.Survey;
import dev.jajak.core.survey.SurveyRepository;
import dev.jajak.core.web.Json;
import io.swagger.v3.oas.annotations.media.Schema;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class ResponseRepository {
    record OpenSurvey(
            String slug, JsonNode title, JsonNode summary, int minutes, @Schema(nullable = true) ResponseState state) {}

    record OpenSurveyPage(
            String slug,
            JsonNode version,
            List<String> fullQuotaIds,
            JsonNode answers,
            @Schema(nullable = true) ResponseState state) {}

    record ResponseRow(
            String id,
            String respondent,
            int version,
            ResponseState state,
            JsonNode answers,
            List<String> quotaLabels,
            Instant updatedAt) {}

    /** The version members can answer right now. */
    record LiveSurvey(String id, int version, Survey survey) {}

    record MemberResponse(long id, ResponseState state) {}

    /** The member's answers to the live version, or unfinished ones to an older version. */
    private static final String OPEN = """
              from survey s
              join survey_version v on v.survey_id = s.id and v.version = s.live_version
              left join response r on r.survey_id = s.id and r.member_id = :member
                                  and (r.version = s.live_version or r.state = 'in_progress')
             where s.status = 'published'
            """;

    private final JdbcClient db;
    private final Json json;
    private final SurveyRepository surveys;

    ResponseRepository(JdbcClient db, Json json, SurveyRepository surveys) {
        this.db = db;
        this.json = json;
        this.surveys = surveys;
    }

    List<OpenSurvey> findOpen(String member) {
        return db.sql("select s.slug, v.content, r.state " + OPEN + " order by s.created_at desc, s.id")
                .param("member", member)
                .query((rs, n) -> {
                    var content = json.read(rs.getString("content"));
                    return new OpenSurvey(
                            rs.getString("slug"),
                            content.get("title"),
                            content.get("summary"),
                            content.get("minutes").asInt(),
                            state(rs));
                })
                .list();
    }

    Optional<OpenSurveyPage> findOpenPage(String slug, String member) {
        return db.sql("""
                        select s.slug, v.survey_id, v.version, v.content, v.published_at, r.state,
                               coalesce(r.answers, '{}') as answers
                        """ + OPEN + " and s.slug = :slug")
                .param("member", member)
                .param("slug", slug)
                .query((rs, n) -> {
                    var survey = json.read(rs.getString("content"), Survey.class);
                    return new OpenSurveyPage(
                            rs.getString("slug"),
                            surveys.toVersion(rs),
                            fullQuotaIds(rs.getString("survey_id"), survey.quotas()),
                            json.read(rs.getString("answers")),
                            state(rs));
                })
                .optional();
    }

    /** Holds off publishing and closing until the transaction ends. Other submits can go ahead. */
    Optional<LiveSurvey> lockLive(String slug) {
        return db.sql("""
                        select s.id, v.version, v.content
                          from survey s
                          join survey_version v on v.survey_id = s.id and v.version = s.live_version
                         where s.slug = :slug and s.status = 'published'
                           for share of s
                        """)
                .param("slug", slug)
                .query((rs, n) -> new LiveSurvey(
                        rs.getString("id"), rs.getInt("version"), json.read(rs.getString("content"), Survey.class)))
                .optional();
    }

    /** Finds or starts the member's response and locks it, so a double click can't submit twice. */
    MemberResponse lockResponse(LiveSurvey live, String member) {
        db.sql("""
                insert into response (survey_id, version, member_id, state) values (:survey, :version, :member, 'in_progress')
                on conflict do nothing
                """)
                .param("survey", live.id())
                .param("version", live.version())
                .param("member", member)
                .update();
        return db.sql("""
                        select id, state from response
                         where survey_id = :survey and member_id = :member
                           and (version = :version or state = 'in_progress')
                           for update
                        """)
                .param("survey", live.id())
                .param("version", live.version())
                .param("member", member)
                .query(MemberResponse.class)
                .single();
    }

    void save(long id, int version, ResponseState state, Map<String, Object> answers, Collection<String> quotaIds) {
        db.sql("""
                update response
                   set version = :version, state = :state, answers = :answers::jsonb, quota_ids = :quotas, updated_at = now()
                 where id = :id
                """)
                .param("id", id)
                .param("version", version)
                .param("state", state.name())
                .param("answers", json.write(answers))
                .param("quotas", quotaIds.toArray(String[]::new))
                .update();
    }

    /**
     * How many have completed each quota, locked until the transaction ends. Always locking in the
     * same order means two submits that share quotas wait for each other instead of deadlocking.
     */
    Map<String, Integer> lockCounts(String surveyId, Collection<String> quotaIds) {
        return db
                .sql("""
                        select quota_id, completed from quota_counter
                         where survey_id = :survey and quota_id = any(:quotas)
                         order by quota_id
                           for update
                        """)
                .param("survey", surveyId)
                .param("quotas", quotaIds.toArray(String[]::new))
                .query((rs, n) -> Map.entry(rs.getString("quota_id"), rs.getInt("completed")))
                .list()
                .stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    void count(String surveyId, Collection<String> quotaIds, ResponseState state) {
        var column = state == ResponseState.completed ? "completed" : "screened_out";
        db.sql("update quota_counter set %1$s = %1$s + 1 where survey_id = :survey and quota_id = any(:quotas)".formatted(column))
                .param("survey", surveyId)
                .param("quotas", quotaIds.toArray(String[]::new))
                .update();
    }

    List<String> fullQuotaIds(String surveyId, List<Survey.Quota> quotas) {
        var counts = db.sql("select quota_id, completed from quota_counter where survey_id = :survey")
                .param("survey", surveyId)
                .query((rs, n) -> Map.entry(rs.getString("quota_id"), rs.getInt("completed")))
                .list()
                .stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        return quotas.stream().filter(q -> counts.getOrDefault(q.id(), 0) >= q.cap()).map(Survey.Quota::id).toList();
    }

    int countResponses(String surveyId, ResponseState state, String quotaId) {
        return db.sql("select count(*) from response r " + MATCHING)
                .param("survey", surveyId)
                .param("state", state == null ? null : state.name())
                .param("quota", quotaId)
                .query(Integer.class)
                .single();
    }

    private static final String MATCHING = """
             where r.survey_id = :survey
               and (:state::text is null or r.state = :state)
               and (:quota::text is null or :quota = any(r.quota_ids))
            """;

    /** Newest first. Without a page size, all of them. */
    List<ResponseRow> findResponses(String surveyId, ResponseState state, String quotaId, int page, Integer pageSize) {
        return db.sql("""
                        select r.id, m.name, r.version, r.state, r.answers, r.updated_at,
                               array(select quota ->> 'label' from jsonb_array_elements(v.content -> 'quotas') as quota
                                      where quota ->> 'id' = any(r.quota_ids)) as quota_labels
                          from response r
                          join member m on m.id = r.member_id
                          join survey_version v on v.survey_id = r.survey_id and v.version = r.version
                        """ + MATCHING + " order by r.updated_at desc, r.id desc limit :limit::int offset :offset")
                .param("survey", surveyId)
                .param("state", state == null ? null : state.name())
                .param("quota", quotaId)
                .param("limit", pageSize)
                .param("offset", pageSize == null ? 0 : (long) (page - 1) * pageSize)
                .query((rs, n) -> new ResponseRow(
                        "R-" + rs.getLong("id"),
                        rs.getString("name"),
                        rs.getInt("version"),
                        state(rs),
                        json.read(rs.getString("answers")),
                        List.of((String[]) rs.getArray("quota_labels").getArray()),
                        rs.getTimestamp("updated_at").toInstant()))
                .list();
    }

    private static ResponseState state(ResultSet rs) throws SQLException {
        var state = rs.getString("state");
        return state == null ? null : ResponseState.valueOf(state);
    }
}
