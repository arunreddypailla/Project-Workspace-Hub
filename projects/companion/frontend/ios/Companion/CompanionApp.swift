import SwiftUI

@main
struct CompanionApp: App {
    @StateObject private var store = CompanionStore()

    var body: some Scene {
        WindowGroup {
            CompanionRootView()
                .environmentObject(store)
        }
    }
}
