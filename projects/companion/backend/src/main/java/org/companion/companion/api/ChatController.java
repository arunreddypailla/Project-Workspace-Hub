package org.companion.companion.api;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.companion.companion.chat.CompanionChatService;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.CrossOrigin;

@RestController
@CrossOrigin(origins = {"http://localhost:5174", "http://127.0.0.1:5174"})
@RequestMapping("/api/chat")
public class ChatController {

    private final CompanionChatService chatService;

    public ChatController(CompanionChatService chatService) {
        this.chatService = chatService;
    }

    @PostMapping
    public ChatResponse chat(@Valid @RequestBody ChatRequest request) {
        List<CompanionChatService.ConversationTurn> history = request.history() == null
                ? List.of()
                : request.history().stream()
                        .map(turn -> new CompanionChatService.ConversationTurn(turn.role(), turn.content()))
                        .toList();
        return new ChatResponse(chatService.reply(
                request.message().trim(),
                history,
                request.activeGoals() == null ? List.of() : request.activeGoals()
        ));
    }

    public record ChatRequest(
            @NotBlank @Size(max = 4000) String message,
            @Size(max = 12) List<@Valid ConversationTurn> history,
            @Size(max = 20) List<@NotBlank @Size(max = 200) String> activeGoals
    ) {
        public record ConversationTurn(
                @NotBlank String role,
                @NotBlank @Size(max = 4000) String content
        ) {
        }
    }

    public record ChatResponse(String reply) {
    }
}
