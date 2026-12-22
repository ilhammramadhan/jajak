package dev.jajak.core.survey;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import dev.jajak.core.survey.SurveyRow.QuotaCount;
import dev.jajak.core.survey.SurveyRow.SurveyStatus;
import dev.jajak.core.web.Json;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SurveyRepository {
    private static final String SELECT = """
            select s.id, s.slug, s.status, s.draft, s.revision, s.updated_at,
                   coalesce(s.live_version, 0) as version,
                   s.draft is distinct from v.content as changed,
                   (select count(*) from response r where r.survey_id = s.id and r.state = 'completed') as completed,
                   (select coalesce(jsonb_agg(jsonb_build_object(
                               'id', quota ->> 'id',
                               'label', quota ->> 'label',
                               'cap', quota -> 'cap',
                               'completed', coalesce(c.completed, 0),
                               'screenedOut', coalesce(c.screened_out, 0)) order by position), '[]')
                      from jsonb_array_elements(coalesce(v.content, s.draft) -> 'quotas') with ordinality as q (quota, position)
                      left join quota_counter c on c.survey_id = s.id and c.quota_id = quota ->> 'id') as quotas
              from survey s
              left join survey_version v on v.survey_id = s.id and v.version = s.live_version
            """;

    private final JdbcClient db;
    private final Json json;

    SurveyRepository(JdbcClient db, Json json) {
        this.db = db;
        this.json = json;
    }

    List<SurveyRow> findAll() {
        return db.sql(SELECT + " order by s.created_at desc, s.id").query((rs, n) -> toRow(rs)).list();
    }

    Optional<SurveyDetail> find(String id) {
        return db.sql(SELECT + " where s.id = :id")
                .param("id", id)
                .query((rs, n) -> new SurveyDetail(
                        toRow(rs), json.read(rs.getString("draft")), rs.getInt("revision"), rs.getBoolean("changed")))
                .optional();
    }

    /** Adds the ID to the slug when another survey already has it. */
    String create(String slug, JsonNode draft) {
        var id = db.sql("select 's' || nextval('survey_number')").query(String.class).single();
        if (!insert(id, slug, draft)) insert(id, slug + "-" + id, draft);
        return id;
    }

    /** False when the slug is taken. */
    public boolean insert(String id, String slug, JsonNode draft) {
        return db.sql("insert into survey (id, slug, draft) values (:id, :slug, :draft::jsonb) on conflict (slug) do nothing")
                        .param("id", id)
                        .param("slug", slug)
                        .param("draft", json.write(draft))
                        .update()
                == 1;
    }

    boolean saveDraft(String id, JsonNode draft) {
        return db.sql("""
                        update survey set draft = :draft::jsonb, revision = revision + 1, updated_at = now()
                         where id = :id
                        """)
                        .param("id", id)
                        .param("draft", json.write(draft))
                        .update()
                == 1;
    }

    /** Locks the survey until the transaction ends, so nothing is submitted while the version changes. */
    Optional<Integer> lockRevision(String id) {
        return db.sql("select revision from survey where id = :id for update").param("id", id).query(Integer.class).optional();
    }

    void publish(String id) {
        db.sql("""
                insert into survey_version (survey_id, version, content)
                select id, coalesce(live_version, 0) + 1, draft from survey where id = :id
                """).param("id", id).update();
        db.sql("""
                insert into quota_counter (survey_id, quota_id)
                select id, quota ->> 'id' from survey, jsonb_array_elements(draft -> 'quotas') as quota where id = :id
                on conflict do nothing
                """).param("id", id).update();
        db.sql("""
                update survey set status = 'published', live_version = coalesce(live_version, 0) + 1, updated_at = now()
                 where id = :id
                """).param("id", id).update();
    }

    boolean close(String id) {
        return db.sql("update survey set status = 'closed', updated_at = now() where id = :id and status = 'published'")
                        .param("id", id)
                        .update()
                == 1;
    }

    Optional<JsonNode> findVersion(String id, int version) {
        return db.sql("select survey_id, version, content, published_at from survey_version where survey_id = :id and version = :version")
                .param("id", id)
                .param("version", version)
                .query((rs, n) -> toVersion(rs))
                .optional();
    }

    /** The stored content plus what identifies it. */
    public JsonNode toVersion(ResultSet rs) throws SQLException {
        var version = (ObjectNode) json.read(rs.getString("content"));
        return version.put("surveyId", rs.getString("survey_id"))
                .put("version", rs.getInt("version"))
                .put("publishedAt", rs.getTimestamp("published_at").toInstant().toString());
    }

    private SurveyRow toRow(ResultSet rs) throws SQLException {
        return new SurveyRow(
                rs.getString("id"),
                rs.getString("slug"),
                json.read(rs.getString("draft")).get("title"),
                SurveyStatus.valueOf(rs.getString("status")),
                rs.getInt("version"),
                rs.getInt("completed"),
                json.readList(rs.getString("quotas"), new TypeReference<List<QuotaCount>>() {}),
                rs.getTimestamp("updated_at").toInstant());
    }
}
