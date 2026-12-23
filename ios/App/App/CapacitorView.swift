import SwiftUI
import WebKit
import Capacitor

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

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(CloudSavePlugin())
    }
}
