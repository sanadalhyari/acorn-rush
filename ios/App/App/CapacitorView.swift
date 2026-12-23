import SwiftUI
import WebKit
import Capacitor
#if canImport(DeclaredAgeRange)
import DeclaredAgeRange
#endif

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AcornBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Tells the game whether this copy came from TestFlight, so TestFlight builds show only
/// Google's test ads and the App Store version shows real ads. App Store installs have a
/// receipt named "receipt"; TestFlight (and development) installs have "sandboxReceipt".
/// If the receipt can't be read, it says false, so the App Store version always gets real ads.
final class AcornBridgeViewController: CAPBridgeViewController {
    static var isTestFlight: Bool {
        Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AcornAgePlugin())
        bridge?.registerPluginInstance(CloudSavePlugin())
    }

    // Capacitor replaces the configuration's userContentController after webViewConfiguration(for:)
    // returns, which silently dropped this script in builds 6 to 9. Add it here instead, once the
    // final controller is in place and just before the web view is made.
    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let flag = AcornBridgeViewController.isTestFlight ? "true" : "false"
        #if targetEnvironment(simulator)
        let sim = "true"
        #else
        let sim = "false"
        #endif
        let script = WKUserScript(source: "window.__acornTestFlight = \(flag); window.__acornSim = \(sim);",
                                  injectionTime: .atDocumentStart, forMainFrameOnly: true)
        configuration.userContentController.addUserScript(script)
        configuration.userContentController.addUserScript(
            WKUserScript(source: CloudSavePlugin.startScript(), injectionTime: .atDocumentStart, forMainFrameOnly: true))
        return super.webView(with: frame, configuration: configuration)
    }

}

/// Reads the age group that Apple provides in places whose law requires it (Texas, for example).
/// Elsewhere it answers required = false without showing anything, and the game asks for a birth year.
/// Needs the com.apple.developer.declared-age-range entitlement; without it the check fails and the
/// game falls back to the birth-year question.
@objc(AcornAgePlugin)
final class AcornAgePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AcornAgePlugin"
    let jsName = "AcornAge"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "check", returnType: CAPPluginReturnPromise)
    ]

    /// Resolves { required, group }, where group is "kid" (under 13), "teen" (13 to 15), "adult" (16 and over) or "".
    @objc func check(_ call: CAPPluginCall) {
        #if canImport(DeclaredAgeRange)
        if #available(iOS 26.2, *) {
            Task { @MainActor in
                do {
                    guard try await AgeRangeService.shared.isEligibleForAgeFeatures else {
                        call.resolve(["required": false, "group": ""])
                        return
                    }
                    guard let viewController = self.bridge?.viewController else {
                        call.reject("No view controller")
                        return
                    }
                    let response = try await AgeRangeService.shared.requestAgeRange(ageGates: 13, 16, 18, in: viewController)
                    var group = ""
                    if case let .sharing(range) = response {
                        let lowest = range.lowerBound ?? 0
                        group = lowest < 13 ? "kid" : lowest < 16 ? "teen" : "adult"
                    }
                    call.resolve(["required": true, "group": group])
                } catch {
                    call.reject("Age range unavailable: \(error)")
                }
            }
            return
        }
        #endif
        call.resolve(["required": false, "group": ""])
    }
}
