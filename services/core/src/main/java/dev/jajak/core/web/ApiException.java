package dev.jajak.core.web;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;

/** An error the BFF can act on: problem+json with a stable code. */
public class ApiException extends ErrorResponseException {
    public ApiException(HttpStatus status, String code) {
        this(status, code, Map.of());
    }

    public ApiException(HttpStatus status, String code, Map<String, Object> details) {
        super(status, problem(status, code, details), null);
    }

    public static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND");
    }

    private static ProblemDetail problem(HttpStatus status, String code, Map<String, Object> details) {
        var problem = ProblemDetail.forStatus(status);
        problem.setProperty("code", code);
        details.forEach(problem::setProperty);
        return problem;
    }
}
