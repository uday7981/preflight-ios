import SwiftUI
import AVFoundation
import AuthenticationServices

struct SettingsView: View {
    @AppStorage("theme") var theme = "dark"
    var body: some View {
        List {
            Link("Privacy policy", destination: URL(string: "https://example.com/privacy")!)
            Button("Delete account", role: .destructive) { deleteAccount() }
            SignInWithAppleButton(.signIn) { _ in } onCompletion: { _ in }
        }
    }
    func scan() { _ = AVCaptureDevice.default(for: .video) }
    // The server exchanges the authorization code and calls https://appleid.apple.com/auth/revoke
    func deleteAccount() { api.delete("/v1/me") }
}
