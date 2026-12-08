import EventKit
import Foundation
import Combine

struct CompanionCalendarEvent: Identifiable {
    let id: String
    let title: String
    let startDate: Date
    let endDate: Date
    let location: String?
}

struct CompanionReminder: Identifiable {
    let id: String
    let title: String
    let dueDate: Date?
}

@MainActor
final class AppleCalendarService: ObservableObject {
    @Published private(set) var todayEvents: [CompanionCalendarEvent] = []
    @Published private(set) var todayReminders: [CompanionReminder] = []
    @Published private(set) var isAuthorized = false
    @Published private(set) var remindersAuthorized = false

    private let store = EKEventStore()

    func requestCalendarAccess() async throws {
        isAuthorized = try await store.requestFullAccessToEvents()
        guard isAuthorized else { throw CalendarError.accessDenied }
        try refreshToday()
    }

    func refreshToday() throws {
        isAuthorized = EKEventStore.authorizationStatus(for: .event) == .fullAccess
        guard isAuthorized else {
            todayEvents = []
            return
        }
        let calendar = Calendar.current
        let start = calendar.startOfDay(for: .now)
        guard let end = calendar.date(byAdding: .day, value: 1, to: start) else {
            throw CalendarError.invalidDate
        }
        let predicate = store.predicateForEvents(withStart: start, end: end, calendars: nil)
        todayEvents = store.events(matching: predicate)
            .sorted { $0.startDate < $1.startDate }
            .map {
                CompanionCalendarEvent(
                    id: $0.eventIdentifier ?? $0.calendarItemIdentifier,
                    title: $0.title,
                    startDate: $0.startDate,
                    endDate: $0.endDate,
                    location: $0.location
                )
            }
    }

    func requestReminderAccess() async throws {
        remindersAuthorized = try await store.requestFullAccessToReminders()
        guard remindersAuthorized else { throw CalendarError.reminderAccessRequired }
        try await refreshReminders()
    }

    func refreshReminders() async throws {
        remindersAuthorized = EKEventStore.authorizationStatus(for: .reminder) == .fullAccess
        guard remindersAuthorized else {
            todayReminders = []
            return
        }
        let start = Calendar.current.startOfDay(for: .now)
        guard let end = Calendar.current.date(byAdding: .day, value: 1, to: start) else {
            throw CalendarError.invalidDate
        }
        let predicate = store.predicateForIncompleteReminders(
            withDueDateStarting: start,
            ending: end,
            calendars: nil
        )
        let reminders = try await withCheckedThrowingContinuation { (continuation: CheckedContinuation<[EKReminder], Error>) in
            store.fetchReminders(matching: predicate) { reminders in
                continuation.resume(returning: reminders ?? [])
            }
        }
        todayReminders = reminders.map { reminder in
            CompanionReminder(
                id: reminder.calendarItemIdentifier,
                title: reminder.title,
                dueDate: reminder.dueDateComponents.flatMap { Calendar.current.date(from: $0) }
            )
        }.sorted { ($0.dueDate ?? .distantFuture) < ($1.dueDate ?? .distantFuture) }
    }

    func addEvent(title: String, startDate: Date, endDate: Date, location: String) async throws {
        if EKEventStore.authorizationStatus(for: .event) != .fullAccess {
            guard try await store.requestFullAccessToEvents() else {
                throw CalendarError.accessDenied
            }
        }
        guard let calendar = store.defaultCalendarForNewEvents else {
            throw CalendarError.noWritableCalendar
        }
        let event = EKEvent(eventStore: store)
        event.title = title
        event.startDate = startDate
        event.endDate = max(endDate, startDate.addingTimeInterval(15 * 60))
        event.location = location.isEmpty ? nil : location
        event.calendar = calendar
        try store.save(event, span: .thisEvent)
        try refreshToday()
    }

    func addReminder(title: String, dueDate: Date) async throws {
        if EKEventStore.authorizationStatus(for: .reminder) != .fullAccess {
            guard try await store.requestFullAccessToReminders() else {
                throw CalendarError.reminderAccessRequired
            }
        }
        guard let calendar = store.defaultCalendarForNewReminders() else {
            throw CalendarError.noWritableReminderList
        }
        let reminder = EKReminder(eventStore: store)
        reminder.title = title
        reminder.calendar = calendar
        reminder.dueDateComponents = Calendar.current.dateComponents(
            [.year, .month, .day, .hour, .minute],
            from: dueDate
        )
        try store.save(reminder, commit: true)
        try await refreshReminders()
    }
}

private enum CalendarError: LocalizedError {
    case accessDenied
    case invalidDate
    case noWritableCalendar
    case reminderAccessRequired
    case noWritableReminderList

    var errorDescription: String? {
        switch self {
        case .accessDenied:
            return "Allow Companion access to Apple Calendar in Settings, then try again."
        case .invalidDate:
            return "Could not determine today’s date."
        case .noWritableCalendar:
            return "No writable Apple Calendar is available on this iPhone."
        case .reminderAccessRequired:
            return "Allow Companion access to Apple Reminders in Settings, then try again."
        case .noWritableReminderList:
            return "No writable Apple Reminders list is available on this iPhone."
        }
    }
}
