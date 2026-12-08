import Foundation

enum CompanionTab: String, CaseIterable, Identifiable {
    case today = "Today"
    case goals = "Goals"
    case chat = "Chat"

    var id: String { rawValue }
}

enum ChatRole: String, Codable {
    case user
    case assistant
}

struct ChatMessage: Codable, Identifiable {
    var id: UUID
    var role: ChatRole
    var content: String
    var createdAt: Date

    init(role: ChatRole, content: String) {
        id = UUID()
        self.role = role
        self.content = content
        createdAt = .now
    }
}

struct PersonalGoal: Codable, Identifiable {
    var id: UUID
    var title: String
    var nextStep: String
    var createdAt: Date
    var checkInCount: Int
    var lastCheckInAt: Date?
    var lastCheckInNote: String

    init(title: String) {
        id = UUID()
        self.title = title
        nextStep = ""
        createdAt = .now
        checkInCount = 0
        lastCheckInAt = nil
        lastCheckInNote = ""
    }
}

struct CompanionChatRequest: Encodable {
    struct Turn: Encodable {
        let role: String
        let content: String
    }

    let message: String
    let history: [Turn]
    let activeGoals: [String]
}

struct CompanionChatResponse: Decodable {
    let reply: String
}
