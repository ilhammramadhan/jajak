package dev.jajak.core.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.jajak.core.response.ResponseService;
import dev.jajak.core.survey.SurveyRepository;
import dev.jajak.core.survey.SurveyService;
import java.io.IOException;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/**
 * Fills an empty database so the demo has something to show, and puts it back on request.
 * The passwords are public on purpose.
 */
@RestController
@ConditionalOnProperty("jajak.demo")
class DemoData implements ApplicationRunner {
    private static final int RESPONSES = 56;

    private final JdbcClient db;
    private final ObjectMapper mapper;
    private final SurveyRepository surveys;
    private final SurveyService surveyService;
    private final ResponseService responses;

    DemoData(JdbcClient db, ObjectMapper mapper, SurveyRepository surveys, SurveyService surveyService, ResponseService responses) {
        this.db = db;
        this.mapper = mapper;
        this.surveys = surveys;
        this.surveyService = surveyService;
        this.responses = responses;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) throws IOException {
        // Two instances starting together would otherwise both see an empty database.
        db.sql("select pg_advisory_xact_lock(1)").query((rs, n) -> n).single();
        if (db.sql("select exists (select from survey)").query(Boolean.class).single()) return;
        fill();
    }

    /** Throws away everything visitors changed. */
    @PostMapping("/demo/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    void reset() throws IOException {
        db.sql("truncate response, quota_counter, survey_version, survey, member, admin_user").update();
        fill();
    }

    private void fill() throws IOException {
        addMember("sari", "Sari");
        addMember("budi", "Budi");
        addAdmin("editor@jajak.test", "Rina", "editor");
        addAdmin("viewer@jajak.test", "Tono", "viewer");
        addSurvey("day");
        addSurvey("snack");
        for (int n = 0; n < RESPONSES; n++) addResponse(n);
    }

    private void addMember(String id, String name) {
        db.sql("insert into member (id, name) values (:id, :name)").param("id", id).param("name", name).update();
    }

    private void addAdmin(String email, String name, String role) {
        db.sql("insert into admin_user (email, name, role, password_hash) values (:email, :name, :role, :hash)")
                .param("email", email)
                .param("name", name)
                .param("role", role)
                .param("hash", new BCryptPasswordEncoder().encode("demo1234"))
                .update();
    }

    private void addSurvey(String id) throws IOException {
        JsonNode survey = mapper.readTree(new ClassPathResource("demo/" + id + ".json").getInputStream());
        surveys.insert(id, survey.get("slug").asText(), survey.get("draft"));
        surveyService.publish(id, 1);
    }

    /** The same responses every time. They go through the normal submit, so the quotas add up. */
    private void addResponse(int n) {
        var childAge = pick(n, "toddler", "school", "baby", "preschool", "school");
        var member = "seed-" + n;
        addMember(member, "Member %03d".formatted(n + 1));
        responses.submit("a-day-with-your-child", member, Map.of(
                "childAge", childAge,
                "city", pick(n, "surabaya", "jakarta", "bandung", "jakarta", "medan", "surabaya", "jakarta", "makassar"),
                "milk", childAge.equals("baby") ? List.of("breast") : List.of("solids", "formula"),
                "solidsAge", 6 + n % 3,
                "breakfast", pick(n, "me", "partner", "family", "buy", "me", "skip"),
                "wakes", n % 5,
                "screens", 1 + n % 4,
                "travel", pick(n, "motorbike", "walk", "shuttle", "car"),
                "rested", 3 + n * 7 % 7));
        var answeredAt = Instant.parse("2026-12-14T02:00:00Z").plus(Duration.ofMinutes(186L * n));
        db.sql("update response set updated_at = :at where member_id = :member")
                .param("at", Timestamp.from(answeredAt))
                .param("member", member)
                .update();
    }

    private static String pick(int n, String... values) {
        return values[n % values.length];
    }
}
