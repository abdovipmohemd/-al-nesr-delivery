import Foundation
import CoreLocation
import Combine
import UIKit

struct TrailPoint: Identifiable, Hashable {
    var id = UUID()
    var lat: Double
    var lng: Double
    var at: Date = Date()
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
}

/// Advanced courier GPS (personal sideload build):
/// - Continuous best-for-navigation updates while on an order / online.
/// - Significant-change monitoring as a low-power safety net in background.
/// - Accuracy filter (drops fixes worse than 65 m unless nothing better).
/// - Speed + heading, breadcrumb trail, geofence arrival alerts (shop/customer).
/// - Battery-smart: relaxes accuracy/distance filter when stationary, tightens when moving.
/// Honest limit: iOS pauses background location if the user force-quits the
/// app or revokes Always permission. The UI states this.
final class LocationManager: NSObject, ObservableObject, CLLocationManagerDelegate {
    static let shared = LocationManager()
    private let manager = CLLocationManager()

    @Published var coordinate: CLLocationCoordinate2D?
    @Published var speedKmh: Double = 0
    @Published var heading: Double = 0
    @Published var accuracy: Double = 0
    @Published var authorized: Bool = false
    @Published var isTracking: Bool = false
    @Published var trail: [TrailPoint] = []
    @Published var statusText: String = "GPS واقف"
    @Published var arrivalAlert: String?

    var hasFix: Bool { coordinate != nil }
    var onUpdate: ((CLLocationCoordinate2D, Double) -> Void)?

    private var geofences: [(name: String, center: CLLocationCoordinate2D, radius: Double, fired: Bool)] = []
    private var stationarySince: Date?
    private var lastAccepted: CLLocation?

    override init() {
        super.init()
        manager.delegate = self
        manager.activityType = .automotiveNavigation
        applyMovingProfile()
    }

    private func applyMovingProfile() {
        manager.desiredAccuracy = kCLLocationAccuracyBestForNavigation
        manager.distanceFilter = 8
    }
    private func applyStationaryProfile() {
        // Battery-smart pause: coarser fixes while parked, still alive.
        manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        manager.distanceFilter = 25
    }

    func startCourierTracking() {
        manager.requestAlwaysAuthorization()
        manager.allowsBackgroundLocationUpdates = true
        manager.pausesLocationUpdatesAutomatically = false
        manager.showsBackgroundLocationIndicator = true
        applyMovingProfile()
        manager.startUpdatingLocation()
        manager.startMonitoringSignificantLocationChanges()
        manager.startUpdatingHeading()
        isTracking = true
        statusText = "GPS شغال — تتبع حي"
    }
    func stopCourierTracking() {
        manager.stopUpdatingLocation()
        manager.stopMonitoringSignificantLocationChanges()
        manager.stopUpdatingHeading()
        manager.allowsBackgroundLocationUpdates = false
        isTracking = false
        statusText = "GPS واقف"
    }

    /// Register arrival geofences for the active order (shop then customer).
    func setGeofences(shop: CLLocationCoordinate2D?, customer: CLLocationCoordinate2D?) {
        geofences = []
        if let shop { geofences.append(("المحل", shop, 90, false)) }
        if let customer { geofences.append(("العميل", customer, 90, false)) }
    }
    func clearTrail() { trail = [] }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        authorized = manager.authorizationStatus == .authorizedAlways
            || manager.authorizationStatus == .authorizedWhenInUse
        if manager.authorizationStatus == .authorizedWhenInUse {
            statusText = "GPS شغال وانت فاتح التطبيق — فعّل «دائمًا» من الإعدادات للتتبع في الخلفية"
        }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateHeading newHeading: CLHeading) {
        if newHeading.trueHeading >= 0 { heading = newHeading.trueHeading }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else { return }
        // Accuracy filter: ignore very poor fixes when we already have a good one.
        if loc.horizontalAccuracy < 0 { return }
        if loc.horizontalAccuracy > 65, let last = lastAccepted,
           Date().timeIntervalSince(last.timestamp) < 20 { return }
        lastAccepted = loc
        coordinate = loc.coordinate
        accuracy = loc.horizontalAccuracy
        speedKmh = max(0, loc.speed * 3.6)
        if loc.course >= 0 { heading = loc.course }
        statusText = "GPS شغال — دقة ±\(Int(loc.horizontalAccuracy))م"

        // Breadcrumb trail (cap length).
        if let last = trail.last {
            let d = distanceKm(last.coordinate, loc.coordinate)
            if d > 0.02 { trail.append(TrailPoint(lat: loc.coordinate.latitude, lng: loc.coordinate.longitude)) }
        } else {
            trail.append(TrailPoint(lat: loc.coordinate.latitude, lng: loc.coordinate.longitude))
        }
        if trail.count > 400 { trail.removeFirst(trail.count - 400) }

        // Battery-smart profile switching.
        if speedKmh < 2 {
            if stationarySince == nil { stationarySince = Date() }
            if let since = stationarySince, Date().timeIntervalSince(since) > 90 {
                applyStationaryProfile()
            }
        } else {
            stationarySince = nil
            applyMovingProfile()
        }

        // Geofence arrival alerts.
        for i in geofences.indices where !geofences[i].fired {
            let d = distanceKm(loc.coordinate, geofences[i].center) * 1000
            if d <= geofences[i].radius {
                geofences[i].fired = true
                arrivalAlert = "وصلت عند \(geofences[i].name) 📍"
                UINotificationFeedbackGenerator().notificationOccurred(.success)
            }
        }
        onUpdate?(loc.coordinate, speedKmh)
    }
}
