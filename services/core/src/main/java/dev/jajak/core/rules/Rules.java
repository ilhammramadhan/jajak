package dev.jajak.core.rules;

import dev.jajak.core.rules.Survey.Condition;
import dev.jajak.core.rules.Survey.Question;
import dev.jajak.core.rules.Survey.Quota;
import dev.jajak.core.rules.Survey.Validation;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Which questions a member sees, whether the answers are valid, and which quotas they count towards.
 * The same rules as packages/survey-schema, checked against the same fixtures/rules.json.
 * An answer is a String, a Number or a List of Strings.
 */
public final class Rules {
    private Rules() {}

    /** The questions a member can see, with their answers. Answers to anything else are dropped. */
    public record Resolved(List<Question> visible, Map<String, Object> answers) {}

    /**
     * Walks the survey in order. A hidden question's answer is dropped before later conditions run,
     * so a stale answer can never reveal another question.
     */
    public static Resolved resolve(Survey survey, Map<String, Object> answers) {
        var visible = new ArrayList<Question>();
        var kept = new LinkedHashMap<String, Object>();
        for (var page : survey.pages()) {
            for (var question : page.questions()) {
                if (question.showIf() != null && !evaluate(question.showIf(), kept)) continue;
                visible.add(question);
                var answer = answers.get(question.id());
                if (isAnswered(answer)) kept.put(question.id(), answer);
            }
        }
        return new Resolved(visible, kept);
    }

    public static List<Quota> matchingQuotas(Survey survey, Resolved resolved) {
        return survey.quotas().stream().filter(quota -> evaluate(quota.match(), resolved.answers())).toList();
    }

    public static Map<String, AnswerProblem> check(Resolved resolved) {
        var problems = new LinkedHashMap<String, AnswerProblem>();
        for (var question : resolved.visible()) {
            var problem = findProblem(question, resolved.answers().get(question.id()));
            if (problem != null) problems.put(question.id(), problem);
        }
        return problems;
    }

    /** For a multiple-choice answer, equals and in mean "one of the picks matches". */
    static boolean evaluate(Condition condition, Map<String, Object> answers) {
        return switch (condition) {
            case Condition.All(var all) -> all.stream().allMatch(c -> evaluate(c, answers));
            case Condition.Any(var any) -> any.stream().anyMatch(c -> evaluate(c, answers));
            case Condition.Not(var not) -> !evaluate(not, answers);
            case Condition.Rule rule -> evaluateRule(rule, answers.get(rule.question()));
        };
    }

    private static boolean evaluateRule(Condition.Rule rule, Object answer) {
        boolean answered = isAnswered(answer);
        return switch (rule.op()) {
            case ANSWERED -> answered;
            case NOT_ANSWERED -> !answered;
            // An unanswered question satisfies no comparison, not even notEquals.
            case EQUALS, IN -> answered && rule.value() != null && matches(rule.value(), answer);
            case NOT_EQUALS, NOT_IN -> answered && rule.value() != null && !matches(rule.value(), answer);
            case GT, GTE, LT, LTE -> answer instanceof Number a && rule.value() instanceof Number b
                    && compare(rule.op(), a.doubleValue(), b.doubleValue());
        };
    }

    private static boolean compare(Survey.Operator op, double a, double b) {
        return switch (op) {
            case GT -> a > b;
            case GTE -> a >= b;
            case LT -> a < b;
            default -> a <= b;
        };
    }

    private static boolean matches(Object value, Object answer) {
        var picks = asList(answer);
        return asList(value).stream().anyMatch(picks::contains);
    }

    /** Numbers become doubles, because JSON's 5 and 5.0 are the same number. */
    private static List<Object> asList(Object value) {
        var items = value instanceof List<?> list ? list : List.of(value);
        return items.stream().map(item -> item instanceof Number n ? (Object) n.doubleValue() : item).toList();
    }

    static boolean isAnswered(Object answer) {
        return switch (answer) {
            case null -> false;
            case Number n -> Double.isFinite(n.doubleValue());
            case String s -> !trim(s).isEmpty();
            case List<?> list -> !list.isEmpty();
            default -> false;
        };
    }

    private static AnswerProblem findProblem(Question question, Object answer) {
        if (!isAnswered(answer)) return question.required() ? AnswerProblem.of(requiredCode(question)) : null;
        var rules = question.validation() == null ? Validation.NONE : question.validation();
        return switch (question.type()) {
            case SINGLE, DROPDOWN -> isOption(question, answer) ? null : AnswerProblem.of("notListed");
            case MULTIPLE -> checkChoices(question, rules, answer);
            case NUMBER, RATING -> checkNumber(question, rules, answer);
            case DATE -> answer instanceof String s && isDate(s) ? null : AnswerProblem.of("notDate");
            case SHORT_TEXT, LONG_TEXT -> checkText(rules, answer);
        };
    }

    private static String requiredCode(Question question) {
        return switch (question.type()) {
            case SINGLE, DROPDOWN, RATING -> "pickOne";
            case MULTIPLE -> "pickAny";
            case NUMBER -> "fillNumber";
            case DATE -> "fillDate";
            case SHORT_TEXT, LONG_TEXT -> "fill";
        };
    }

    private static AnswerProblem checkChoices(Question question, Validation rules, Object answer) {
        if (!(answer instanceof List<?> picks) || !picks.stream().allMatch(pick -> isOption(question, pick))) {
            return AnswerProblem.of("notListed");
        }
        if (new HashSet<>(picks).size() != picks.size()) return AnswerProblem.of("notListed");
        if (rules.minChoices() != null && picks.size() < rules.minChoices()) {
            return AnswerProblem.of("minChoices", rules.minChoices());
        }
        if (rules.maxChoices() != null && picks.size() > rules.maxChoices()) {
            return AnswerProblem.of("maxChoices", rules.maxChoices());
        }
        return null;
    }

    private static AnswerProblem checkNumber(Question question, Validation rules, Object answer) {
        if (!(answer instanceof Number number)) return AnswerProblem.of("notNumber");
        double value = number.doubleValue();
        if (question.type() == Survey.Type.RATING && value != Math.rint(value)) return AnswerProblem.of("notListed");
        if (rules.min() != null && value < rules.min()) return AnswerProblem.of("min", rules.min());
        if (rules.max() != null && value > rules.max()) return AnswerProblem.of("max", rules.max());
        return null;
    }

    private static AnswerProblem checkText(Validation rules, Object answer) {
        if (!(answer instanceof String text)) return AnswerProblem.of("notText");
        if (rules.minLength() != null && trim(text).length() < rules.minLength()) {
            return AnswerProblem.of("minLength", rules.minLength());
        }
        if (rules.maxLength() != null && text.length() > rules.maxLength()) {
            return AnswerProblem.of("maxLength", rules.maxLength());
        }
        return null;
    }

    private static boolean isOption(Question question, Object id) {
        return question.options() != null && question.options().stream().anyMatch(option -> option.id().equals(id));
    }

    private static boolean isDate(String value) {
        if (!value.matches("\\d{4}-\\d{2}-\\d{2}")) return false;
        try {
            LocalDate.parse(value);
            return true;
        } catch (DateTimeParseException e) {
            return false;
        }
    }

    /** JavaScript's trim(). Java's strip() keeps non-breaking spaces, so the two would disagree on "empty". */
    private static String trim(String text) {
        int start = 0;
        int end = text.length();
        while (start < end && isSpace(text.charAt(start))) start++;
        while (end > start && isSpace(text.charAt(end - 1))) end--;
        return text.substring(start, end);
    }

    private static boolean isSpace(char c) {
        return Character.isSpaceChar(c) || "\t\n\013\f\r\ufeff".indexOf(c) >= 0;
    }
}
