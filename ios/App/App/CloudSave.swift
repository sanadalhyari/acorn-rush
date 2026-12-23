import Foundation
import UIKit
import Capacitor

/// Keeps a copy of the game's progress in the player's own iCloud (key-value storage), so it comes back after a
/// reinstall or on a new iPhone. No sign-in screen and no server. All the rules are in www/cloudsave.js; this only
/// reads and writes text. It needs the iCloud key-value entitlement. Without it `synchronize()` answers false,
/// the page is told "not ok", and the game keeps saving on the phone as before.
@objc(CloudSavePlugin)
final class CloudSavePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "CloudSavePlugin"
    let jsName = "AcornCloud"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getAll", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise)
    ]

    private static let prefix = "save."
    private static var store: NSUbiquitousKeyValueStore { NSUbiquitousKeyValueStore.default }

    override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(changed(_:)),
                                               name: NSUbiquitousKeyValueStore.didChangeExternallyNotification,
                                               object: Self.store)
    }

    static func snapshot() -> [String: Any] {
        let ok = store.synchronize()
        var slots: [String: String] = [:]
        for (key, value) in store.dictionaryRepresentation where key.hasPrefix(prefix) {
            if let text = value as? String { slots[key] = text }
        }
        return ["ok": ok, "slots": slots]
    }

    /// Runs before the page's own scripts, so the right save is in place before the game reads it.
    static func startScript() -> String {
        var data = snapshot()
        // Only compared on this phone, to notice that a backup was restored onto a different one. Never sent.
        data["dev"] = UIDevice.current.identifierForVendor?.uuidString ?? ""
        guard let json = try? JSONSerialization.data(withJSONObject: data),
              let text = String(data: json, encoding: .utf8) else { return "" }
        return "window.__acornCloud = \(text);"
    }

    @objc func getAll(_ call: CAPPluginCall) {
        call.resolve(Self.snapshot())
    }

    @objc func set(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), key.hasPrefix(Self.prefix), let value = call.getString("value") else {
            call.reject("Bad save")
            return
        }
        Self.store.set(value, forKey: key)
        if Self.store.synchronize() { call.resolve() } else { call.reject("iCloud is not available") }
    }

    @objc func remove(_ call: CAPPluginCall) {
        if let key = call.getString("key"), key.hasPrefix(Self.prefix) { Self.store.removeObject(forKey: key) }
        call.resolve()
    }

    @objc private func changed(_ note: Notification) {
        let reason = note.userInfo?[NSUbiquitousKeyValueStoreChangeReasonKey] as? Int
        var data = Self.snapshot()
        data["full"] = reason == NSUbiquitousKeyValueStoreQuotaViolationChange
        notifyListeners("changed", data: data)
    }
}
