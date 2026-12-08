package org.companion.companion.chat;

public class CompanionUnavailableException extends RuntimeException {

    public CompanionUnavailableException() {
        super("The AI service returned an empty response.");
    }

    public CompanionUnavailableException(Throwable cause) {
        super("The AI service could not be reached.", cause);
    }
}
