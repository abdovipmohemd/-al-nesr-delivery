import Foundation
import CoreLocation

enum Role: String, CaseIterable, Identifiable {
    case admin, shop, courier, customer
    var id: String { rawValue }
    var title: String {
        switch self {
        case .admin: return "الأدمن"
        case .shop: return "المحل"
        case .courier: return "الطيّار"
        case .customer: return "العميل"
        }
    }
    var icon: String {
        switch self {
        case .admin: return "🦅"
        case .shop: return "🏪"
        case .courier: return "🏍️"
        case .customer: return "🏠"
        }
    }
    var subtitle: String {
        switch self {
        case .admin: return "الطلبات والتتبع والطيّارين والمحلات"
        case .shop: return "ابعت طلب وتابع الطيّار لحد العميل"
        case .courier: return "استلم بالكود ووصّل واكسب"
        case .customer: return "تابع طلبك لحظة بلحظة"
        }
    }
}

enum OrderStatus: String, CaseIterable {
    case new, accepted, assigned, picked, delivered, rejected
    var title: String {
        switch self {
        case .new: return "جديد"
        case .accepted: return "اتقبل"
        case .assigned: return "الطيّار رايح المحل"
        case .picked: return "في الطريق للعميل"
        case .delivered: return "تم التوصيل"
        case .rejected: return "مرفوض"
        }
    }
    var step: Int {
        switch self {
        case .new: return 0
        case .accepted: return 1
        case .assigned: return 2
        case .picked: return 3
        case .delivered: return 4
        case .rejected: return 0
        }
    }
}

struct Shop: Identifiable, Hashable {
    var id: Int
    var name: String
    var zone: String
    var phone: String
    var rating: Double
    var lat: Double
    var lng: Double
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
}

struct Courier: Identifiable, Hashable {
    var id: Int
    var name: String
    var zone: String
    var phone: String
    var rating: Double
    var online: Bool
    var lat: Double
    var lng: Double
    var earnings: Double
    var cash: Double
    var deliveries: Int
    var speedKmh: Double = 0
    var updatedAt: Date = Date()
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
}

struct Order: Identifiable, Hashable {
    var id: Int
    var shopId: Int
    var shopName: String
    var customerName: String
    var customerPhone: String
    var address: String
    var zone: String
    var items: String
    var total: Double
    var fee: Double
    var status: OrderStatus
    var courierId: Int?
    var pickupCode: String
    var customerLat: Double
    var customerLng: Double
    var createdAt: Date = Date()
    var customerCoordinate: CLLocationCoordinate2D { .init(latitude: customerLat, longitude: customerLng) }
}

struct ZoneFee: Identifiable, Hashable {
    var id: String { name }
    var name: String
    var fee: Double
    var lat: Double
    var lng: Double
}

enum Dakahlia {
    static let mansoura = CLLocationCoordinate2D(latitude: 31.0409, longitude: 31.3785)
    static let zones: [ZoneFee] = [
        .init(name: "المنصورة", fee: 35, lat: 31.0409, lng: 31.3785),
        .init(name: "طلخا", fee: 45, lat: 31.0560, lng: 31.3520),
        .init(name: "أجا", fee: 70, lat: 30.9460, lng: 31.2890),
        .init(name: "السنبلاوين", fee: 80, lat: 30.8850, lng: 31.4630),
        .init(name: "بلقاس", fee: 85, lat: 31.2130, lng: 31.3530),
        .init(name: "شربين", fee: 85, lat: 31.1940, lng: 31.5240),
        .init(name: "دكرنس", fee: 90, lat: 31.0860, lng: 31.5940),
        .init(name: "ميت غمر", fee: 100, lat: 30.7150, lng: 31.2610)
    ]
    static func fee(for zone: String) -> Double { zones.first { $0.name == zone }?.fee ?? 35 }
    static func coordinate(for zone: String) -> CLLocationCoordinate2D {
        if let z = zones.first(where: { $0.name == zone }) { return .init(latitude: z.lat, longitude: z.lng) }
        return mansoura
    }
}

func distanceKm(_ a: CLLocationCoordinate2D, _ b: CLLocationCoordinate2D) -> Double {
    CLLocation(latitude: a.latitude, longitude: a.longitude)
        .distance(from: CLLocation(latitude: b.latitude, longitude: b.longitude)) / 1000.0
}
func etaMinutes(km: Double) -> Int { max(3, Int((km / 28.0 * 60.0).rounded()) + 4) }
