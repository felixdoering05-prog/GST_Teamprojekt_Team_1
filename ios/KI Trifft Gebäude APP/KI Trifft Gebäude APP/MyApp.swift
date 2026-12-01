import SwiftUI
import UserNotifications

/// Zeigt Nala-Mitteilungen (Automationen, Wartung) auch, während die App offen ist.
final class NalaNotificationDelegate: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NalaNotificationDelegate()
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async -> UNNotificationPresentationOptions { [.banner, .sound, .list] }
}

@main struct MyApp: App {
    // App-scoped state: shown once per process, never on a normal foreground return.
    @State private var showingIntro = true
    @ObservedObject private var language = AppLanguage.shared
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    init() { UNUserNotificationCenter.current().delegate = NalaNotificationDelegate.shared }

    var body: some Scene {
        WindowGroup {
            ZStack {
                if showingIntro {
                    LaunchIntroView()
                        .transition(.opacity)
                        .zIndex(1)
                } else {
                    ContentView()
                        .transition(.opacity)
                }
            }
            .environment(\.locale, language.locale)
            .onOpenURL { AppRouter.shared.open($0) }
            .task {
                guard showingIntro else { return }
                #if DEBUG
                // Allows a stable screenshot of the intro without changing release behavior.
                if ProcessInfo.processInfo.arguments.contains("-D21SplashPreview") { return }
                #endif
                do { try await Task.sleep(for: .milliseconds(1800)) }
                catch { return }
                withAnimation(reduceMotion ? nil : .easeOut(duration: 0.25)) {
                    showingIntro = false
                }
            }
        }
    }
}

struct LaunchIntroView: View {
    private let ink = Color(red: 0.07, green: 0.17, blue: 0.29)
    private let accent = Color(red: 0.32, green: 0.36, blue: 0.22) // Nala-Oliv, dunkel genug für Text

    var body: some View {
        GeometryReader { geometry in
            VStack(spacing: 0) {
                Spacer(minLength: 28)
                VStack(spacing: 30) {
                    Text("GST TEAMPROJEKT")
                        .font(.system(.subheadline, design: .rounded, weight: .semibold))
                        .tracking(2.5)
                        .foregroundStyle(accent)
                    Image("NalaLogo").resizable().scaledToFit()
                        .frame(maxWidth: 300)
                        .accessibilityLabel(Text(verbatim: "nala SOLUTIONS"))
                    RoundedRectangle(cornerRadius: 2)
                        .fill(accent)
                        .frame(width: 44, height: 3)
                    VStack(spacing: 8) {
                        Text("Dein Gebäude. Digital verstanden.")
                            .font(.system(.headline, design: .rounded, weight: .medium))
                            .foregroundStyle(accent)
                        Text("Networked Architecture & Lifecycle Assistant")
                            .font(.caption)
                            .foregroundStyle(ink.opacity(0.6))
                    }
                    .multilineTextAlignment(.center)
                }
                .frame(maxWidth: 430)
                Spacer(minLength: 28)
                VStack(spacing: 6) {
                    Text("Ein Projekt der")
                        .font(.subheadline)
                        .foregroundStyle(ink.opacity(0.65))
                    Text("Hochschule Darmstadt")
                        .font(.headline)
                        .foregroundStyle(ink)
                }
                .multilineTextAlignment(.center)
                .padding(.bottom, max(28, geometry.size.height * 0.055))
            }
            .padding(.horizontal, 32)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color.white.ignoresSafeArea())
            .environment(\.colorScheme, .light) // weißer Hintergrund, deshalb immer das dunkle Logo
        }
        .accessibilityElement(children: .combine)
    }
}

#Preview("Startbildschirm") {
    LaunchIntroView()
}
