import SwiftUI

struct CompanionRootView: View {
    @EnvironmentObject private var store: CompanionStore
    @StateObject private var calendar = AppleCalendarService()

    var body: some View {
        TabView {
            TodayView(calendar: calendar)
                .tabItem { Label("Today", systemImage: "sun.max") }
            GoalsView()
                .tabItem { Label("Goals", systemImage: "scope") }
            ChatView()
                .tabItem { Label("Chat", systemImage: "sparkles") }
        }
        .tint(Color(red: 0.35, green: 0.41, blue: 0.31))
        .alert("Companion", isPresented: Binding(
            get: { store.errorMessage != nil },
            set: { if !$0 { store.errorMessage = nil } }
        )) {
            Button("OK") { store.errorMessage = nil }
        } message: {
            Text(store.errorMessage ?? "")
        }
    }
}

private struct TodayView: View {
    @EnvironmentObject private var store: CompanionStore
    @ObservedObject var calendar: AppleCalendarService
    @State private var showsEventForm = false
    @State private var showsReminderForm = false
    @State private var checkInTime = Calendar.current.date(
        bySettingHour: 9,
        minute: 0,
        second: 0,
        of: .now
    ) ?? .now

    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 9) {
                        Text(Date.now.formatted(date: .complete, time: .omitted).uppercased())
                            .font(.caption.weight(.semibold))
                            .tracking(1.2)
                            .foregroundStyle(.secondary)
                        Text("Make today count.")
                            .font(.system(.largeTitle, design: .serif).weight(.medium))
                        Text("A little clarity goes a long way. Let’s make room for what matters.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                        HStack(spacing: 18) {
                            Label("\(store.goals.count) goals", systemImage: "scope")
                            Label("\(calendar.todayEvents.count) plans today", systemImage: "calendar")
                        }
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .padding(.top, 4)
                    }
                    .padding(.vertical, 8)
                }

                Section("Today’s Apple Calendar") {
                    if !calendar.isAuthorized && calendar.todayEvents.isEmpty {
                        Button {
                            Task { await requestCalendarAccess() }
                        } label: {
                            Label("Connect Apple Calendar", systemImage: "calendar.badge.plus")
                        }
                    } else if calendar.todayEvents.isEmpty {
                        Text("Nothing scheduled. Make some space for what matters.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(calendar.todayEvents) { event in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(event.title).font(.body.weight(.medium))
                                Text("\(event.startDate.formatted(date: .omitted, time: .shortened)) – \(event.endDate.formatted(date: .omitted, time: .shortened))")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                if let location = event.location, !location.isEmpty {
                                    Text(location).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                            .padding(.vertical, 3)
                        }
                    }
                    Button { showsEventForm = true } label: {
                        Label("Add event", systemImage: "plus")
                    }
                }

                Section("Apple Reminders due today") {
                    if !calendar.remindersAuthorized && calendar.todayReminders.isEmpty {
                        Button {
                            Task { await requestReminderAccess() }
                        } label: {
                            Label("Connect Apple Reminders", systemImage: "checklist")
                        }
                    } else if calendar.todayReminders.isEmpty {
                        Text("No reminders due today.")
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(calendar.todayReminders) { reminder in
                            HStack {
                                Image(systemName: "circle")
                                    .foregroundStyle(.secondary)
                                Text(reminder.title)
                                Spacer()
                                if let dueDate = reminder.dueDate {
                                    Text(dueDate.formatted(date: .omitted, time: .shortened))
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    Button { showsReminderForm = true } label: {
                        Label("Add reminder", systemImage: "plus")
                    }
                }

                Section("A gentle nudge") {
                    DatePicker("Daily goal check-in", selection: $checkInTime, displayedComponents: .hourAndMinute)
                        .disabled(store.isDailyCheckInScheduled)
                    Button {
                        Task {
                            do {
                                if store.isDailyCheckInScheduled {
                                    store.cancelDailyCheckIn()
                                } else {
                                    try await store.scheduleDailyCheckIn(at: checkInTime)
                                }
                            } catch {
                                store.errorMessage = error.localizedDescription
                            }
                        }
                    } label: {
                        Label(
                            store.isDailyCheckInScheduled ? "Turn off daily check-in" : "Turn on daily check-in",
                            systemImage: store.isDailyCheckInScheduled ? "bell.slash" : "bell.badge"
                        )
                    }
                    Text(store.isDailyCheckInScheduled
                         ? "A reminder arrives each day at \(store.dailyCheckInTime.formatted(date: .omitted, time: .shortened)). Notifications are scheduled on this iPhone."
                         : "Choose a time and turn on a gentle reminder. It will be scheduled on this iPhone.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }

                Section("Your focus") {
                    if store.goals.isEmpty {
                        Text("Your next chapter can start with one intention.")
                            .foregroundStyle(.secondary)
                    } else {
                        ForEach(store.goals.prefix(3)) { goal in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(goal.title).font(.body.weight(.medium))
                                Text(goal.nextStep.isEmpty ? "Choose one small next step." : goal.nextStep)
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                            .padding(.vertical, 3)
                        }
                    }
                    NavigationLink {
                        GoalsView()
                    } label: {
                        Label("Review your goals", systemImage: "arrow.right")
                    }
                }

                Section("AI companion") {
                    TextField("Spring server URL (for this iPhone)", text: $store.apiBaseURL)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Text("Use the HTTPS address of your deployed server, or your computer’s local-network IP and port, such as http://192.168.1.20:8080. localhost on iPhone means the iPhone itself.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle("Companion")
            .toolbar { ToolbarItem(placement: .topBarTrailing) {
                Button {
                    do { try calendar.refreshToday() }
                    catch { store.errorMessage = error.localizedDescription }
                } label: { Image(systemName: "arrow.clockwise") }
                    .accessibilityLabel("Refresh calendar")
            } }
            .task {
                do { try calendar.refreshToday() }
                catch { store.errorMessage = error.localizedDescription }
                do { try await calendar.refreshReminders() }
                catch { store.errorMessage = error.localizedDescription }
                await store.refreshDailyCheckInStatus()
                if store.isDailyCheckInScheduled {
                    checkInTime = store.dailyCheckInTime
                }
            }
            .sheet(isPresented: $showsEventForm) {
                CalendarEntrySheet(kind: .event, calendar: calendar)
            }
            .sheet(isPresented: $showsReminderForm) {
                CalendarEntrySheet(kind: .reminder, calendar: calendar)
            }
        }
    }

    private func requestCalendarAccess() async {
        do { try await calendar.requestCalendarAccess() }
        catch { store.errorMessage = error.localizedDescription }
    }

    private func requestReminderAccess() async {
        do { try await calendar.requestReminderAccess() }
        catch { store.errorMessage = error.localizedDescription }
    }
}

private struct GoalsView: View {
    @EnvironmentObject private var store: CompanionStore
    @State private var newGoal = ""
    @State private var selectedGoal: PersonalGoal?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    HStack {
                        TextField("What would you like to work toward?", text: $newGoal)
                            .onSubmit(addGoal)
                        Button(action: addGoal) {
                            Image(systemName: "plus.circle.fill")
                                .font(.title2)
                        }
                        .disabled(newGoal.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                        .accessibilityLabel("Add goal")
                    }
                } footer: {
                    Text("Keep it kind and realistic. Your goals and check-ins stay on this iPhone.")
                }

                if store.goals.isEmpty {
                    ContentUnavailableView(
                        "Start with one intention",
                        systemImage: "scope",
                        description: Text("Add something meaningful you’d like to work toward.")
                    )
                } else {
                    Section("In progress") {
                        ForEach(store.goals) { goal in
                            Button { selectedGoal = goal } label: {
                                GoalRow(goal: goal)
                            }
                            .buttonStyle(.plain)
                            .swipeActions {
                                Button("Delete", role: .destructive) { store.deleteGoal(goal) }
                            }
                        }
                    }
                }
            }
            .navigationTitle("Your goals")
            .sheet(item: $selectedGoal) { goal in
                GoalCheckInSheet(goal: goal)
            }
        }
    }

    private func addGoal() {
        store.addGoal(newGoal)
        newGoal = ""
    }
}

private struct GoalRow: View {
    let goal: PersonalGoal

    var body: some View {
        VStack(alignment: .leading, spacing: 7) {
            HStack(alignment: .firstTextBaseline) {
                Text(goal.title)
                    .font(.body.weight(.semibold))
                    .foregroundStyle(.primary)
                Spacer()
                Text("\(goal.checkInCount) check-ins")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
            Text(goal.nextStep.isEmpty ? "Tap to choose a next step and check in." : goal.nextStep)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            if let date = goal.lastCheckInAt {
                Text("Last check-in \(date.formatted(date: .abbreviated, time: .omitted))")
                    .font(.caption2)
                    .foregroundStyle(.tertiary)
            }
        }
        .padding(.vertical, 5)
        .contentShape(Rectangle())
    }
}

private struct GoalCheckInSheet: View {
    @EnvironmentObject private var store: CompanionStore
    @Environment(\.dismiss) private var dismiss
    let goal: PersonalGoal
    @State private var nextStep: String
    @State private var reflection = ""
    @State private var coachReply: String?

    init(goal: PersonalGoal) {
        self.goal = goal
        _nextStep = State(initialValue: goal.nextStep)
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Your intention") {
                    Text(goal.title).font(.headline)
                    TextField("One small next step", text: $nextStep, axis: .vertical)
                        .lineLimit(2...4)
                }
                Section("A gentle check-in") {
                    Text("What went well, or what got in the way? There’s no need to have a perfect answer.")
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                    TextField("A short reflection (optional)", text: $reflection, axis: .vertical)
                        .lineLimit(3...6)
                    Button {
                        Task { await reflectWithCompanion() }
                    } label: {
                        Label(
                            store.isSending ? "Thinking…" : "Reflect with Companion",
                            systemImage: "sparkles"
                        )
                    }
                    .disabled(reflection.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || store.isSending)
                    if let coachReply {
                        Text(coachReply)
                            .font(.subheadline)
                            .foregroundStyle(.secondary)
                    }
                    Text("Your reflection is sent to your configured server only if you choose to ask Companion.")
                        .font(.caption2)
                        .foregroundStyle(.tertiary)
                }
                if goal.checkInCount > 0 {
                    Section("Your progress") {
                        LabeledContent("Check-ins", value: "\(goal.checkInCount)")
                        if !goal.lastCheckInNote.isEmpty {
                            Text("Last time: \(goal.lastCheckInNote)")
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .navigationTitle("Goal check-in")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save check-in") {
                        store.updateNextStep(for: goal, nextStep: nextStep)
                        store.checkIn(on: goal, note: reflection)
                        dismiss()
                    }
                }
            }
        }
    }

    private func reflectWithCompanion() async {
        let reflectionText = reflection.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !reflectionText.isEmpty else { return }
        let prompt = """
            I'm checking in on my goal: \(goal.title).
            My current next step is: \(nextStep.isEmpty ? "not chosen yet" : nextStep).
            My reflection: \(reflectionText)
            Please briefly acknowledge my reflection without judgment, then suggest one realistic next step.
            """
        await store.send(prompt)
        if let latest = store.messages.last, latest.role == .assistant {
            coachReply = latest.content
        }
    }
}

private enum CalendarEntryKind: Equatable {
    case event
    case reminder
}

private struct CalendarEntrySheet: View {
    @EnvironmentObject private var store: CompanionStore
    @Environment(\.dismiss) private var dismiss
    let kind: CalendarEntryKind
    @ObservedObject var calendar: AppleCalendarService
    @State private var title = ""
    @State private var date = Date.now
    @State private var endDate = Date.now.addingTimeInterval(3600)
    @State private var location = ""

    private var isEvent: Bool { kind == .event }

    var body: some View {
        NavigationStack {
            Form {
                Section(isEvent ? "Calendar event" : "Apple Reminder") {
                    TextField(isEvent ? "Event title" : "Reminder", text: $title)
                    DatePicker(isEvent ? "Starts" : "Due", selection: $date)
                    if isEvent { DatePicker("Ends", selection: $endDate) }
                    if isEvent { TextField("Location (optional)", text: $location) }
                }
                Section {
                    Text(isEvent
                         ? "This event will be added to your default Apple Calendar."
                         : "This reminder will be added to your default Apple Reminders list.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }
            .navigationTitle(isEvent ? "New event" : "New reminder")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add") { Task { await saveEntry() } }
                        .disabled(title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }

    private func saveEntry() async {
        do {
            if isEvent {
                try await calendar.addEvent(title: title, startDate: date, endDate: endDate, location: location)
            } else {
                try await calendar.addReminder(title: title, dueDate: date)
            }
            dismiss()
        } catch {
            store.errorMessage = error.localizedDescription
        }
    }
}

private struct ChatView: View {
    @EnvironmentObject private var store: CompanionStore
    @State private var draft = ""
    @FocusState private var isFocused: Bool

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                if store.messages.isEmpty {
                    ContentUnavailableView(
                        "Your thought partner",
                        systemImage: "sparkles",
                        description: Text("Ask a question, reflect on a goal, or work out one small next step.")
                    )
                }
                ScrollViewReader { proxy in
                    ScrollView {
                        LazyVStack(spacing: 12) {
                            ForEach(store.messages) { message in
                                ChatBubble(message: message)
                                    .id(message.id)
                            }
                            if store.isSending {
                                HStack {
                                    ProgressView()
                                    Text("Thinking…").font(.caption).foregroundStyle(.secondary)
                                    Spacer()
                                }
                                .padding(.horizontal)
                            }
                        }
                        .padding(.vertical)
                    }
                    .onChange(of: store.messages.count) {
                        guard let last = store.messages.last else { return }
                        withAnimation { proxy.scrollTo(last.id, anchor: .bottom) }
                    }
                }

                VStack(spacing: 8) {
                    if !store.goals.isEmpty {
                        Text("Personalized with your goals. Your message and latest chat turns are sent to your configured server; saved history and notes stay on this iPhone.")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    } else {
                        Text("Your message and latest chat turns are sent to your configured server; saved history stays on this iPhone.")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    HStack(alignment: .bottom, spacing: 8) {
                        TextField("Share what’s on your mind…", text: $draft, axis: .vertical)
                            .lineLimit(1...5)
                            .focused($isFocused)
                            .padding(10)
                            .background(Color(uiColor: .secondarySystemBackground), in: RoundedRectangle(cornerRadius: 16))
                        Button {
                            send()
                        } label: {
                            Image(systemName: "arrow.up")
                                .font(.headline)
                                .foregroundStyle(.white)
                                .frame(width: 40, height: 40)
                                .background(Color.accentColor, in: Circle())
                        }
                        .disabled(draft.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || store.isSending)
                        .accessibilityLabel("Send message")
                    }
                }
                .padding()
                .background(.bar)
            }
            .navigationTitle("Your Companion")
            .toolbar {
                if !store.messages.isEmpty {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Clear", role: .destructive) { store.clearChat() }
                            .accessibilityLabel("Clear conversation history")
                    }
                }
            }
        }
    }

    private func send() {
        let value = draft
        draft = ""
        Task { await store.send(value) }
    }
}

private struct ChatBubble: View {
    let message: ChatMessage

    var body: some View {
        HStack {
            if message.role == .user { Spacer(minLength: 45) }
            Text(message.content)
                .font(.body)
                .padding(12)
                .foregroundStyle(message.role == .user ? .white : .primary)
                .background(
                    message.role == .user ? Color.accentColor : Color(uiColor: .secondarySystemBackground),
                    in: RoundedRectangle(cornerRadius: 16)
                )
            if message.role == .assistant { Spacer(minLength: 45) }
        }
        .padding(.horizontal)
        .frame(maxWidth: .infinity)
    }
}
