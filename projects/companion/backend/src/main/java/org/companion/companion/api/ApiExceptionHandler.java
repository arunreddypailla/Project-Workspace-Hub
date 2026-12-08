package org.companion.companion.api;

import org.companion.companion.chat.CompanionUnavailableException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(CompanionUnavailableException.class)
    public ProblemDetail handleCompanionUnavailable() {
        return ProblemDetail.forStatusAndDetail(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Your AI companion is unavailable. Start Ollama and download the configured model to enable chat."
        );
    }
}
