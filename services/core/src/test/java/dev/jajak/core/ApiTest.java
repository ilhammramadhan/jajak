package dev.jajak.core;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import io.zonky.test.db.postgres.embedded.EmbeddedPostgres;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The whole service over HTTP, on a real Postgres that the test starts itself. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class ApiTest {
    private static final EmbeddedPostgres POSTGRES = startPostgres();
    private static final String DAY = "/open-surveys/a-day-with-your-child";
    private static final Map<String, Object> COMPLETE =
            Map.of("childAge", "preschool", "city", "bandung", "breakfast", "me", "screens", 1, "rested", 5);

    @Autowired TestRestTemplate http;
    @Autowired JdbcClient db;
    @Autowired ObjectMapper mapper;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl("postgres", "postgres"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.hikari.connection-timeout", () -> 2000);
    }

    /** Back to the demo data, without the test members' answers and surveys. */
    @BeforeEach
    void reset() {
        db.sql("delete from response where member_id not like 'seed-%'").update();
        db.sql("insert into member select 'm' || n, 'M' || n from generate_series(1, 60) n on conflict do nothing").update();
    }

    @Test
    void demoDataFillsTheSurabayaQuotaExactly() {
        assertThat(quota("day", "surabaya")).containsExactly(12, 12, 2);
        assertThat(quota("day", "jakarta")).containsExactly(40, 21, 0);
    }

    @Test
    void logsInAdminsWithTheRightPasswordOnly() {
        var ok = post("/admin-login", Map.of("email", " Editor@Jajak.test ", "password", "demo1234"));
        assertThat(ok.getBody()).isEqualTo(json(Map.of("email", "editor@jajak.test", "name", "Rina", "role", "editor")));
        assertThat(post("/admin-login", Map.of("email", "editor@jajak.test", "password", "nope")).getStatusCode().value()).isEqualTo(401);
        assertThat(post("/admin-login", Map.of("email", "nobody@jajak.test", "password", "")).getStatusCode().value()).isEqualTo(401);
    }

    @Test
    void keepsProgressAndReportsFullQuotas() {
        var saved = send(HttpMethod.PUT, DAY + "/responses/sari", answers(Map.of("childAge", "baby")));
        assertThat(saved.getBody().at("/fullQuotaIds/0").asText()).isEqualTo("surabaya");
        var page = get(DAY + "?memberId=sari");
        assertThat(page.at("/answers/childAge").asText()).isEqualTo("baby");
        assertThat(page.at("/state").asText()).isEqualTo("in_progress");
        assertThat(page.at("/version/version").asInt()).isEqualTo(1);
    }

    @Test
    void resetPutsTheDemoDataBack() {
        submit("a-day-with-your-child", "sari", COMPLETE);
        db.sql("update survey set status = 'closed'").update();
        assertThat(post("/demo/reset", Map.of()).getStatusCode().value()).isEqualTo(204);
        assertThat(get("/open-surveys")).hasSize(2);
        assertThat(quota("day", "surabaya")).containsExactly(12, 12, 2);
        assertThat(db.sql("select count(*) from response").query(Integer.class).single()).isEqualTo(56);
    }

    /** A query that never gives its connection back only shows once the pool of 10 runs out. */
    @Test
    void readsGiveTheirDatabaseConnectionBack() {
        for (var path : List.of(DAY + "?memberId=sari", "/open-surveys", "/surveys", "/surveys/day", "/surveys/day/responses", "/surveys/day/versions/1", "/members/sari")) {
            for (int n = 0; n < 11; n++) {
                assertThat(http.getForEntity(path, JsonNode.class).getStatusCode().value()).as(path).isEqualTo(200);
            }
        }
    }

    @Test
    void explainsInvalidAnswersAndKeepsTheResponseOpen() {
        send(HttpMethod.PUT, DAY + "/responses/sari", answers(Map.of("childAge", "baby")));
        var res = submit("a-day-with-your-child", "sari", Map.of("childAge", "preschool", "city", "bandung", "breakfast", "me", "screens", 99, "rested", 5));
        assertThat(res.getStatusCode().value()).isEqualTo(422);
        assertThat(res.getBody().get("code").asText()).isEqualTo("VALIDATION_FAILED");
        assertThat(res.getBody().at("/problems/screens/code").asText()).isEqualTo("max");
        assertThat(get(DAY + "?memberId=sari").at("/answers/childAge").asText()).isEqualTo("baby");
    }

    @Test
    void screensOutAFullGroupBeforeAskingForTheRest() {
        var res = submit("a-day-with-your-child", "sari", Map.of("childAge", "baby", "city", "surabaya"));
        assertThat(res.getBody().get("state").asText()).isEqualTo("screened_out");
        assertThat(quota("day", "surabaya").get(1)).isEqualTo(12);
        db.sql("update quota_counter set screened_out = 2 where quota_id = 'surabaya'").update();
    }

    @Test
    void fiftyPeopleAtOnceNeverFillAQuotaPastItsLimit() throws Exception {
        var slug = publishWithQuotas("Rush", quota("ten", 10, "a"));
        var states = Collections.synchronizedList(new ArrayList<String>());
        allAtOnce(50, n -> states.add(submit(slug, "m" + n, Map.of("q", "a")).getBody().get("state").asText()));
        assertThat(Collections.frequency(states, "completed")).isEqualTo(10);
        assertThat(Collections.frequency(states, "screened_out")).isEqualTo(40);
        assertThat(db.sql("select completed || '/' || screened_out from quota_counter where quota_id = 'ten'").query(String.class).single())
                .isEqualTo("10/40");
    }

    @Test
    void sharedQuotasInAnyOrderDoNotDeadlock() throws Exception {
        var slug = publishWithQuotas("Overlap", quota("z", 30, "a"), quota("b", 5, "a", "b"), quota("y", 30, "a"));
        var statuses = Collections.synchronizedList(new ArrayList<Integer>());
        allAtOnce(40, n -> statuses.add(submit(slug, "m" + n, Map.of("q", n % 2 == 0 ? "a" : "b")).getStatusCode().value()));
        assertThat(statuses).hasSize(40).containsOnly(200);
        assertThat(db.sql("select completed from quota_counter where quota_id = 'b'").query(Integer.class).single()).isEqualTo(5);
    }

    @Test
    void aDoubleClickSubmitsOnce() throws Exception {
        var statuses = Collections.synchronizedList(new ArrayList<Integer>());
        allAtOnce(8, n -> statuses.add(submit("a-day-with-your-child", "budi", COMPLETE).getStatusCode().value()));
        assertThat(Collections.frequency(statuses, 200)).isEqualTo(1);
        assertThat(Collections.frequency(statuses, 409)).isEqualTo(7);
    }

    @Test
    void draftChangesStayHiddenUntilPublishedAndOldAnswersKeepTheirVersion() {
        var slug = publishWithQuotas("Versions");
        var id = findId(slug);
        assertThat(submit(slug, "m1", Map.of("q", "a")).getStatusCode().value()).isEqualTo(200);
        send(HttpMethod.PUT, "/open-surveys/" + slug + "/responses/m2", answers(Map.of("q", "b")));

        var draft = draft("New name");
        var saved = send(HttpMethod.PUT, "/surveys/" + id + "/draft", draft).getBody();
        assertThat(saved.get("hasUnpublishedChanges").asBoolean()).isTrue();
        assertThat(get("/open-surveys/" + slug + "?memberId=m2").at("/version/title/en").asText()).isEqualTo("Versions");

        assertThat(post("/surveys/" + id + "/publish", Map.of("revision", 1)).getBody().get("code").asText()).isEqualTo("DRAFT_CHANGED");
        var published = post("/surveys/" + id + "/publish", Map.of("revision", saved.get("revision").asInt())).getBody();
        assertThat(published.at("/survey/version").asInt()).isEqualTo(2);
        assertThat(published.get("hasUnpublishedChanges").asBoolean()).isFalse();

        // Finished answers stay with version 1; unfinished ones move along.
        assertThat(get("/open-surveys/" + slug + "?memberId=m1").get("state").isNull()).isTrue();
        assertThat(get("/open-surveys/" + slug + "?memberId=m2").at("/answers/q").asText()).isEqualTo("b");
        submit(slug, "m2", Map.of("q", "b"));
        var rows = get("/surveys/" + id + "/responses");
        assertThat(rows.at("/items/0/version").asInt()).isEqualTo(2);
        assertThat(rows.at("/items/1/version").asInt()).isEqualTo(1);
        assertThat(get("/surveys/" + id + "/versions/1").at("/title/en").asText()).isEqualTo("Versions");
    }

    @Test
    void aClosedSurveyTakesNoAnswers() {
        var slug = publishWithQuotas("Closing");
        var path = "/surveys/" + findId(slug) + "/close";
        assertThat(post(path, Map.of()).getBody().at("/survey/status").asText()).isEqualTo("closed");
        assertThat(submit(slug, "m1", Map.of("q", "a")).getStatusCode().value()).isEqualTo(404);
        assertThat(post(path, Map.of()).getStatusCode().value()).isEqualTo(409);
    }

    @Test
    void pagesAndFiltersResponses() {
        var page = get("/surveys/day/responses?pageSize=5&page=3&state=completed&quotaId=surabaya");
        assertThat(page.get("total").asInt()).isEqualTo(12);
        assertThat(page.get("items")).hasSize(2);
        assertThat(page.at("/items/0/quotaLabels/0").asText()).isEqualTo("Surabaya");
        assertThat(get("/surveys/day/responses").get("items")).hasSize(56);
    }

    @Test
    void refusesADraftTheRulesCannotRead() {
        var broken = send(HttpMethod.PUT, "/surveys/day/draft", Map.of("pages", "none"));
        assertThat(broken.getStatusCode().value()).isEqualTo(400);
    }

    /** openapi.json is what the BFF's client is generated from. Refresh it with: gradlew test -PwriteOpenapi */
    @Test
    void theCommittedApiDescriptionIsCurrent() throws IOException {
        var file = Path.of(System.getProperty("openapi"));
        var current = mapper.copy().configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true)
                .writerWithDefaultPrettyPrinter().writeValueAsString(mapper.convertValue(get("/v3/api-docs"), Map.class)) + "\n";
        if (Boolean.getBoolean("openapi.write")) Files.writeString(file, current);
        assertThat(Files.readString(file)).isEqualTo(current);
    }

    // Helpers

    private String publishWithQuotas(String title, Map<?, ?>... quotas) {
        var draft = draft(title, quotas);
        var created = post("/surveys", Map.of("title", title, "draft", draft)).getBody();
        var id = created.at("/survey/id").asText();
        assertThat(post("/surveys/" + id + "/publish", Map.of("revision", 1)).getStatusCode().value()).isEqualTo(200);
        return created.at("/survey/slug").asText();
    }

    private static Map<String, Object> draft(String title, Map<?, ?>... quotas) {
        var text = Map.of("en", title, "id", title);
        var options = List.of(Map.of("id", "a", "label", text), Map.of("id", "b", "label", text));
        var question = Map.of("id", "q", "type", "single", "label", text, "required", true, "options", options);
        return Map.of("title", text, "summary", text, "intro", text, "minutes", 1,
                "pages", List.of(Map.of("id", "p", "questions", List.of(question))), "quotas", List.of(quotas));
    }

    private static Map<String, Object> quota(String id, int cap, String... answers) {
        return Map.of("id", id, "label", id, "cap", cap, "whenFull", "screenOut",
                "match", Map.of("question", "q", "op", "in", "value", List.of(answers)));
    }

    private String findId(String slug) {
        return db.sql("select id from survey where slug = :slug").param("slug", slug).query(String.class).single();
    }

    /** Cap, completed and screened out, as the back office shows them. */
    private List<Integer> quota(String surveyId, String quotaId) {
        for (var quota : get("/surveys/" + surveyId).at("/survey/quotas")) {
            if (quota.get("id").asText().equals(quotaId)) {
                return List.of(quota.get("cap").asInt(), quota.get("completed").asInt(), quota.get("screenedOut").asInt());
            }
        }
        throw new AssertionError("no quota " + quotaId);
    }

    private static void allAtOnce(int people, java.util.function.IntConsumer action) throws Exception {
        try (var pool = Executors.newFixedThreadPool(people)) {
            var tasks = IntStream.rangeClosed(1, people).<Callable<Void>>mapToObj(n -> () -> {
                action.accept(n);
                return null;
            }).toList();
            for (var done : pool.invokeAll(tasks)) done.get();
        }
    }

    private static Map<String, Object> answers(Map<String, ?> answers) {
        return Map.of("answers", answers);
    }

    private ResponseEntity<JsonNode> submit(String slug, String member, Map<String, ?> answers) {
        return post("/open-surveys/" + slug + "/responses/" + member + "/submit", answers(answers));
    }

    private ResponseEntity<JsonNode> post(String path, Object body) {
        return send(HttpMethod.POST, path, body);
    }

    private ResponseEntity<JsonNode> send(HttpMethod method, String path, Object body) {
        return http.exchange(path, method, new HttpEntity<>(body), JsonNode.class);
    }

    private JsonNode get(String path) {
        return http.getForObject(path, JsonNode.class);
    }

    private JsonNode json(Object value) {
        return mapper.valueToTree(value);
    }

    private static EmbeddedPostgres startPostgres() {
        try {
            return EmbeddedPostgres.start();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
