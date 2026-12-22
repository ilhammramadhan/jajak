package dev.jajak.core.rules;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import java.util.List;

/** The parts of a survey the rules need. The full shape is defined in packages/survey-schema. */
public record Survey(List<Page> pages, List<Quota> quotas) {

    public record Page(List<Question> questions) {}

    public record Question(
            String id, Type type, boolean required, List<Option> options, Validation validation, Condition showIf) {}

    public record Option(String id) {}

    public record Validation(
            Double min, Double max, Integer minLength, Integer maxLength, Integer minChoices, Integer maxChoices) {
        static final Validation NONE = new Validation(null, null, null, null, null, null);
    }

    public record Quota(String id, int cap, Condition match) {}

    public enum Type {
        @JsonProperty("single") SINGLE,
        @JsonProperty("multiple") MULTIPLE,
        @JsonProperty("dropdown") DROPDOWN,
        @JsonProperty("shortText") SHORT_TEXT,
        @JsonProperty("longText") LONG_TEXT,
        @JsonProperty("number") NUMBER,
        @JsonProperty("date") DATE,
        @JsonProperty("rating") RATING
    }

    /** The JSON has no type field: which kind it is follows from the property it has. */
    @JsonTypeInfo(use = JsonTypeInfo.Id.DEDUCTION)
    @JsonSubTypes({
        @JsonSubTypes.Type(Condition.All.class),
        @JsonSubTypes.Type(Condition.Any.class),
        @JsonSubTypes.Type(Condition.Not.class),
        @JsonSubTypes.Type(Condition.Rule.class)
    })
    public sealed interface Condition {
        record All(List<Condition> all) implements Condition {}

        record Any(List<Condition> any) implements Condition {}

        record Not(Condition not) implements Condition {}

        record Rule(String question, Operator op, Object value) implements Condition {}
    }

    public enum Operator {
        @JsonProperty("equals") EQUALS,
        @JsonProperty("notEquals") NOT_EQUALS,
        @JsonProperty("in") IN,
        @JsonProperty("notIn") NOT_IN,
        @JsonProperty("gt") GT,
        @JsonProperty("gte") GTE,
        @JsonProperty("lt") LT,
        @JsonProperty("lte") LTE,
        @JsonProperty("answered") ANSWERED,
        @JsonProperty("notAnswered") NOT_ANSWERED
    }
}
