import SwiftUI
import StoreKit
import CoreLocation
import GoogleSignIn

struct SignUpView: View {
    let manager = CLLocationManager()
    var body: some View {
        VStack {
            Text("Lorem ipsum dolor sit amet")
            Text("Join our public beta!")
            Button("Create an account") { Task { try await Auth.auth().createUser(withEmail: "a@b.c", password: "x") } }
            Button("Continue with Google") { GIDSignIn.sharedInstance.signIn(withPresenting: root) }
            Text("Go Premium: unlock all features")
        }
    }
}

struct Paywall: View {
    func load() async throws {
        let products = try await Product.products(for: ["com.example.badapp.pro.monthly"])
        let p = products.first!
        _ = p.subscription?.subscriptionPeriod
        _ = try await p.purchase()
    }
}

let api = "http://localhost:8000/api"
