import Foundation
import Combine
import UserNotifications

@MainActor
final class CompanionStore: ObservableObject {
    @Published private(set) var goals: [PersonalGoal]
    @Published private(set) var messages: [ChatMessage]
    @Published var apiBaseURL: String {
        didSet { UserDefaults.standard.set(apiBaseURL, forKey: "companion.apiBaseURL") }
    }
    @Published private(set) var isDailyCheckInScheduled = false
    @Published private(set) var dailyCheckInTime: Date
    @Published private(set) var isSending = false
    @Published var errorMessage: String?

    private let defaults = UserDefaults.standard

    init() {
        let savedDefaults = UserDefaults.standard
        goals = Self.load([PersonalGoal].self, key: "companion.goals") ?? []
        messages = Self.load([ChatMessage].self, key: "companion.messages") ?? []
        apiBaseURL = savedDefaults.string(forKey: "companion.apiBaseURL") ?? "http://localhost:8080"
        dailyCheckInTime = savedDefaults.object(forKey: "companion.dailyCheckInTime") as? Date
            ?? Calendar.current.date(bySettingHour: 9, minute: 0, second: 0, of: .now)
            ?? .now
        isDailyCheckInScheduled = savedDefaults.bool(forKey: "companion.dailyCheckInScheduled")
    }

    var activeGoals: [PersonalGoal] {
        goals
    }

    func addGoal(_ title: String) {
        let value = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !value.isEmpty else { return }
        goals.insert(PersonalGoal(title: value), at: 0)
        save(goals, key: "companion.goals")
    }

    func deleteGoal(_ goal: PersonalGoal) {
        goals.removeAll { $0.id == goal.id }
        save(goals, key: "companion.goals")
    }

    func updateNextStep(for goal: PersonalGoal, nextStep: String) {
        guard let index = goals.firstIndex(where: { $0.id == goal.id }) else { return }
        goals[index].nextStep = nextStep.trimmingCharacters(in: .whitespacesAndNewlines)
        save(goals, key: "companion.goals")
    }

    func checkIn(on goal: PersonalGoal, note: String) {
        guard let index = goals.firstIndex(where: { $0.id == goal.id }) else { return }
        goals[index].checkInCount += 1
        goals[index].lastCheckInAt = .now
        goals[index].lastCheckInNote = note.trimmingCharacters(in: .whitespacesAndNewlines)
        save(goals, key: "companion.goals")
    }

    func send(_ text: String) async {
        let message = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !message.isEmpty, !isSending else { return }
        let history = messages.suffix(12).map {
            CompanionChatRequest.Turn(role: $0.role.rawValue, content: $0.content)
        }
        messages.append(ChatMessage(role: .user, content: message))
        save(messages, key: "companion.messages")
        isSending = true
        defer { isSending = false }

        do {
            guard let base = URL(string: apiBaseURL.trimmingCharacters(in: .whitespacesAndNewlines)),
                  base.scheme == "https" || base.scheme == "http",
                  let endpoint = URL(string: "/api/chat", relativeTo: base)?.absoluteURL else {
                throw CompanionAPIError.invalidAddress
            }
            var request = URLRequest(url: endpoint)
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.timeoutInterval = 120
            request.httpBody = try JSONEncoder().encode(CompanionChatRequest(
                message: message,
                history: history,
                activeGoals: goals.prefix(20).map { goal in
                    var context = goal.title
                    if !goal.nextStep.isEmpty { context += " — next step: \(goal.nextStep)" }
                    if !goal.lastCheckInNote.isEmpty { context += " — last check-in: \(goal.lastCheckInNote)" }
                    return context
                }
            ))
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse else {
                throw CompanionAPIError.invalidResponse
            }
            guard (200..<300).contains(http.statusCode) else {
                let problem = try? JSONDecoder().decode(ProblemResponse.self, from: data)
                throw CompanionAPIError.server(problem?.detail ?? "The companion service returned HTTP \(http.statusCode).")
            }
            let result = try JSONDecoder().decode(CompanionChatResponse.self, from: data)
            messages.append(ChatMessage(role: .assistant, content: result.reply))
            save(messages, key: "companion.messages")
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func clearChat() {
        messages.removeAll()
        save(messages, key: "companion.messages")
    }

    func scheduleDailyCheckIn(at date: Date) async throws {
        let center = UNUserNotificationCenter.current()
        let granted = try await center.requestAuthorization(options: [.alert, .sound, .badge])
        guard granted else { throw CompanionAPIError.notificationsDenied }
        let components = Calendar.current.dateComponents([.hour, .minute], from: date)
        let content = UNMutableNotificationContent()
        content.title = "A moment for your goals"
        content.body = "Take a gentle moment to check in with what matters to you."
        content.sound = .default
        let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: true)
        let request = UNNotificationRequest(
            identifier: "companion.daily-check-in",
            content: content,
            trigger: trigger
        )
        try await center.add(request)
        dailyCheckInTime = date
        isDailyCheckInScheduled = true
        defaults.set(date, forKey: "companion.dailyCheckInTime")
        defaults.set(true, forKey: "companion.dailyCheckInScheduled")
    }

    func cancelDailyCheckIn() {
        UNUserNotificationCenter.current()
            .removePendingNotificationRequests(withIdentifiers: ["companion.daily-check-in"])
        isDailyCheckInScheduled = false
        defaults.set(false, forKey: "companion.dailyCheckInScheduled")
    }

    func refreshDailyCheckInStatus() async {
        let requests = await UNUserNotificationCenter.current().pendingNotificationRequests()
        isDailyCheckInScheduled = requests.contains { $0.identifier == "companion.daily-check-in" }
        defaults.set(isDailyCheckInScheduled, forKey: "companion.dailyCheckInScheduled")
    }

    private func save<T: Encodable>(_ value: T, key: String) {
        do {
            defaults.set(try JSONEncoder().encode(value), forKey: key)
        } catch {
            errorMessage = "Could not save your changes on this iPhone: \(error.localizedDescription)"
        }
    }

    private static func load<T: Decodable>(_ type: T.Type, key: String) -> T? {
        guard let data = UserDefaults.standard.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }
}

private struct ProblemResponse: Decodable {
    let detail: String?
}

private enum CompanionAPIError: LocalizedError {
    case invalidAddress
    case invalidResponse
    case notificationsDenied
    case server(String)

    var errorDescription: String? {
        switch self {
        case .invalidAddress:
            return "Enter a valid server address using http or https."
        case .invalidResponse:
            return "The companion server returned an invalid response."
        case .notificationsDenied:
            return "Notifications are disabled for Companion. Enable them in iPhone Settings to receive check-ins."
        case .server(let message):
            return message
        }
    }
}
