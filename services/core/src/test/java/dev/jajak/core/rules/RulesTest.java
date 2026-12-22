package dev.jajak.core.rules;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import dev.jajak.core.rules.Survey.Condition;
import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

/** Runs the same cases as rules.test.ts, so the two sets of rules can't drift apart. */
class RulesTest {
    record Fixtures(
            List<ConditionCase> conditions, Map<String, Object> conditionAnswers, Map<String, Survey> surveys, List<Case> cases) {}

    record ConditionCase(Condition condition, boolean expected) {}

    record Case(
            String name,
            String survey,
            Map<String, Object> answers,
            List<String> visible,
            Map<String, Object> kept,
            List<String> quotas,
            Map<String, AnswerProblem> problems) {}

    private final Fixtures fixtures = load();

    @TestFactory
    Stream<DynamicTest> conditions() {
        return fixtures.conditions().stream().map(c -> DynamicTest.dynamicTest(c.condition().toString(), () ->
                assertThat(Rules.evaluate(c.condition(), fixtures.conditionAnswers())).isEqualTo(c.expected())));
    }

    @TestFactory
    Stream<DynamicTest> responses() {
        return fixtures.cases().stream().map(c -> DynamicTest.dynamicTest(c.name(), () -> {
            var survey = fixtures.surveys().get(c.survey());
            var resolved = Rules.resolve(survey, c.answers());
            assertThat(resolved.visible()).extracting(Survey.Question::id).isEqualTo(c.visible());
            assertThat(resolved.answers()).isEqualTo(c.kept());
            assertThat(Rules.matchingQuotas(survey, resolved)).extracting(Survey.Quota::id).isEqualTo(c.quotas());
            assertThat(Rules.check(resolved)).isEqualTo(c.problems());
        }));
    }

    private static Fixtures load() {
        try {
            return new ObjectMapper()
                    .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
                    .readValue(new File(System.getProperty("fixtures")), Fixtures.class);
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
