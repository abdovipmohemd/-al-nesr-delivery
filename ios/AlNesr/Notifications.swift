import Foundation
import UserNotifications
import UIKit
import AudioToolbox

/// Local notifications + in-app sound/haptic.
/// Honest limit: true push (APNs) needs a paid Apple Developer account +
/// server sender, so for the personal sideload build alerts are local:
/// they fire on this device when an order event happens here, and when the
/// app polls the PHP server and sees a new event. Cross-device push is a
/// later step with the paid hosting/APNs setup.
enum Notify {
    static func requestPermission() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { _, _ in }
    }
    static func local(title: String, body: String, sound: Bool = true) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        if sound { content.sound = .default }
        let req = UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil)
        UNUserNotificationCenter.current().add(req)
        if sound {
            AudioServicesPlaySystemSound(1007) // in-app ding
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        }
    }
    static func newOrder(shop: String, zone: String) {
        local(title: "🦅 طلب جديد في النسر", body: "\(shop) بعت طلب جديد · \(zone) — افتح وقبّله وعيّن طيّار")
    }
    static func assigned(courier: String) {
        local(title: "🏍️ اتعيّن طيّار", body: "\(courier) رايح يستلم من المحل")
    }
    static func pickedUp() {
        local(title: "📦 الطيّار استلم", body: "الأوردر في الطريق للعميل")
    }
    static func delivered() {
        local(title: "✅ تم التوصيل", body: "الأوردر اتسلّم للعميل")
    }
    static func arrival(place: String) {
        local(title: "📍 وصلت", body: "الطيّار وصل عند \(place)")
    }
}
