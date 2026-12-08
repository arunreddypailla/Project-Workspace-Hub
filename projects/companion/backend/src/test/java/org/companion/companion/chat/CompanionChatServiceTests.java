package org.companion.companion.chat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;

class CompanionChatServiceTests {

    @Test
    void sendsPromptToOllamaAndReturnsItsReply() throws IOException {
        AtomicReference<String> requestBody = new AtomicReference<>();
        HttpServer ollama = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        ollama.createContext("/api/chat", exchange -> {
            requestBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] response = """
                    {"message":{"role":"assistant","content":"Start with one small step."},"done":true}
                    """.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (var responseBody = exchange.getResponseBody()) {
                responseBody.write(response);
            }
        });
        ollama.start();

        try {
            CompanionChatService service = new CompanionChatService(
                    "http://127.0.0.1:" + ollama.getAddress().getPort(),
                    "test-model"
            );

            assertEquals("Start with one small step.", service.reply(
                    "Help me focus.",
                    List.of(new CompanionChatService.ConversationTurn("assistant", "What matters to you?")),
                    List.of("Walk every morning")
            ));
            assertTrue(requestBody.get().contains("\"model\":\"test-model\""));
            assertTrue(requestBody.get().contains("\"content\":\"Help me focus.\""));
            assertTrue(requestBody.get().contains("\"content\":\"What matters to you?\""));
            assertTrue(requestBody.get().contains("Walk every morning"));
            assertTrue(requestBody.get().contains("\"role\":\"system\""));
        } finally {
            ollama.stop(0);
        }
    }
}
