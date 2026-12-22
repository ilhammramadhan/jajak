package dev.jajak.core.rules;

import com.fasterxml.jackson.annotation.JsonInclude;

/** What is wrong with an answer. The BFF turns the code into text in the member's language. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AnswerProblem(String code, Double limit) {
    static AnswerProblem of(String code) {
        return new AnswerProblem(code, null);
    }

    static AnswerProblem of(String code, double limit) {
        return new AnswerProblem(code, limit);
    }
}
