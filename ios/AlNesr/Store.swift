import Foundation
import CoreLocation
import Combine

@MainActor
final class Store: ObservableObject {
    @Published var role: Role?
    @Published var currentShopId: Int = 1
    @Published var currentCourierId: Int = 1
    @Published var customerPhone: String = ""
    @Published var toast: String?
    @Published var apiBase: String {
        didSet { UserDefaults.standard.set(apiBase, forKey: "apiBase") }
    }
    @Published var useServer: Bool {
        didSet { UserDefaults.standard.set(useServer, forKey: "useServer") }
    }

    @Published var shops: [Shop] = [
        Shop(id: 1, name: "مطعم المنصورة", zone: "المنصورة", phone: "01000000001", rating: 4.8, lat: 31.0445, lng: 31.3810),
        Shop(id: 2, name: "محل طلخا", zone: "طلخا", phone: "01000000002", rating: 4.6, lat: 31.0560, lng: 31.3520),
        Shop(id: 3, name: "ماركت شربين", zone: "شربين", phone: "01000000003", rating: 4.7, lat: 31.1940, lng: 31.5240)
    ]
    @Published var couriers: [Courier] = [
        Courier(id: 1, name: "مندوب المنصورة", zone: "المنصورة", phone: "01000000011", rating: 4.9, online: true, lat: 31.0409, lng: 31.3785, earnings: 420, cash: 650, deliveries: 18),
        Courier(id: 2, name: "مندوب طلخا", zone: "طلخا", phone: "01000000012", rating: 4.7, online: true, lat: 31.0560, lng: 31.3520, earnings: 310, cash: 400, deliveries: 12),
        Courier(id: 3, name: "مندوب أجا", zone: "أجا", phone: "01000000013", rating: 4.8, online: true, lat: 30.9460, lng: 31.2890, earnings: 260, cash: 0, deliveries: 9)
    ]
    @Published var orders: [Order] = [
        Order(id: 1, shopId: 1, shopName: "مطعم المنصورة", customerName: "عميل تجريبي", customerPhone: "01000000021",
              address: "شارع الجمهورية، المنصورة", zone: "المنصورة", items: "طلب تجريبي", total: 250, fee: 35,
              status: .assigned, courierId: 1, pickupCode: "444", customerLat: 31.0360, customerLng: 31.3860)
    ]
    @Published var zoneFees: [ZoneFee] = Dakahlia.zones

    private var timer: Timer?
    private var nextOrderId = 2

    init() {
        apiBase = UserDefaults.standard.string(forKey: "apiBase") ?? "https://al-nesr-delivery.site.je"
        useServer = UserDefaults.standard.bool(forKey: "useServer")
        startSimulation()
    }

    var currentShop: Shop { shops.first { $0.id == currentShopId } ?? shops[0] }
    var currentCourier: Courier { couriers.first { $0.id == currentCourierId } ?? couriers[0] }
    func shop(_ id: Int) -> Shop? { shops.first { $0.id == id } }
    func courier(_ id: Int?) -> Courier? { couriers.first { $0.id == id } }
    func fee(for zone: String) -> Double { zoneFees.first { $0.name == zone }?.fee ?? 35 }

    func login(role: Role, pin: String, selectedId: Int, phone: String = "") -> Bool {
        // Demo PINs (labelled تجريبي in UI). Real auth happens on the PHP server.
        switch role {
        case .admin:
            guard pin == "123456" else { return false }
        case .shop:
            guard pin == "1111" else { return false }
            currentShopId = selectedId
        case .courier:
            guard pin == "2222" else { return false }
            currentCourierId = selectedId
        case .customer:
            guard phone.count >= 10 else { return false }
            customerPhone = phone
        }
        self.role = role
        showToast("أهلًا بيك في النسر 🦅")
        return true
    }
    func logout() { role = nil }
    func showToast(_ msg: String) {
        toast = msg
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.6) { [weak self] in
            if self?.toast == msg { self?.toast = nil }
        }
    }

    func createOrder(customer: String, phone: String, address: String, zone: String, items: String, total: Double) {
        let c = Dakahlia.coordinate(for: zone)
        let jitterLat = Double.random(in: -0.008...0.008)
        let jitterLng = Double.random(in: -0.008...0.008)
        let order = Order(id: nextOrderId, shopId: currentShop.id, shopName: currentShop.name,
                          customerName: customer, customerPhone: phone, address: address, zone: zone,
                          items: items, total: total, fee: fee(for: zone), status: .new, courierId: nil,
                          pickupCode: String(Int.random(in: 100...999)),
                          customerLat: c.latitude + jitterLat, customerLng: c.longitude + jitterLng)
        nextOrderId += 1
        orders.insert(order, at: 0)
        showToast("الطلب وصل للأدمن فورًا 🦅")
        Notify.newOrder(shop: currentShop.name, zone: zone)
        Task { await APIClient.shared.post(base: apiBase, enabled: useServer, action: "create_order",
                                           fields: ["customer": customer, "phone": phone, "zone": zone]) }
    }

    func accept(_ order: Order) { update(order.id) { $0.status = .accepted } }
    func reject(_ order: Order) { update(order.id) { $0.status = .rejected } }
    func assign(_ order: Order, courierId: Int) {
        update(order.id) { $0.courierId = courierId; $0.status = .assigned }
        showToast("اتعيّن الطيّار 🏍️")
        if let c = courier(courierId) { Notify.assigned(courier: c.name) }
    }
    func assignNearest(_ order: Order) {
        guard let s = shop(order.shopId) else { return }
        let candidates = couriers.filter { $0.online }
        guard let best = candidates.min(by: {
            distanceKm($0.coordinate, s.coordinate) < distanceKm($1.coordinate, s.coordinate)
        }) else { showToast("مفيش طيّار متاح"); return }
        assign(order, courierId: best.id)
    }
    func pickup(_ order: Order, code: String) -> Bool {
        let clean = code.filter { $0.isNumber }
        guard clean == order.pickupCode else { showToast("كود استلام المحل غلط"); return false }
        update(order.id) { $0.status = .picked }
        showToast("استلمت من المحل، يلا للعميل 🏍️")
        Notify.pickedUp()
        return true
    }
    func deliver(_ order: Order) {
        update(order.id) { $0.status = .delivered }
        if let cid = order.courierId, let i = couriers.firstIndex(where: { $0.id == cid }) {
            couriers[i].earnings += order.fee
            couriers[i].cash += order.total + order.fee
            couriers[i].deliveries += 1
        }
        showToast("تم التوصيل ✅")
        Notify.delivered()
    }
    func setCourierOnline(_ online: Bool) {
        if let i = couriers.firstIndex(where: { $0.id == currentCourierId }) {
            couriers[i].online = online
        }
    }
    func updateMyLocation(_ coord: CLLocationCoordinate2D, speed: Double) {
        if let i = couriers.firstIndex(where: { $0.id == currentCourierId }) {
            couriers[i].lat = coord.latitude
            couriers[i].lng = coord.longitude
            couriers[i].speedKmh = max(0, speed)
            couriers[i].updatedAt = Date()
        }
        Task { await APIClient.shared.post(base: apiBase, enabled: useServer, action: "location",
                                           fields: ["lat": "\(coord.latitude)", "lng": "\(coord.longitude)"]) }
    }
    func addShop(name: String, zone: String, phone: String) {
        let c = Dakahlia.coordinate(for: zone)
        shops.append(Shop(id: (shops.map(\.id).max() ?? 0) + 1, name: name, zone: zone, phone: phone,
                          rating: 5.0, lat: c.latitude, lng: c.longitude))
    }
    func addCourier(name: String, zone: String, phone: String) {
        let c = Dakahlia.coordinate(for: zone)
        couriers.append(Courier(id: (couriers.map(\.id).max() ?? 0) + 1, name: name, zone: zone, phone: phone,
                                rating: 5.0, online: false, lat: c.latitude, lng: c.longitude,
                                earnings: 0, cash: 0, deliveries: 0))
    }
    private func update(_ id: Int, _ change: (inout Order) -> Void) {
        if let i = orders.firstIndex(where: { $0.id == id }) { change(&orders[i]) }
    }

    // Demo movement so tracking is alive without a server. Real courier GPS
    // replaces the current courier position via LocationManager.
    private func startSimulation() {
        timer = Timer.scheduledTimer(withTimeInterval: 1.2, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
    }
    private func tick() {
        for i in couriers.indices where couriers[i].online {
            if role == .courier && couriers[i].id == currentCourierId && LocationManager.shared.hasFix { continue }
            var target: CLLocationCoordinate2D?
            if let order = orders.first(where: { $0.courierId == couriers[i].id && ($0.status == .assigned || $0.status == .picked) }) {
                target = order.status == .assigned ? shop(order.shopId)?.coordinate : order.customerCoordinate
            } else {
                target = Dakahlia.coordinate(for: couriers[i].zone)
            }
            guard let t = target else { continue }
            let dLat = t.latitude - couriers[i].lat
            let dLng = t.longitude - couriers[i].lng
            let dist = sqrt(dLat * dLat + dLng * dLng)
            if dist > 0.0004 {
                let step = min(dist, 0.0016)
                couriers[i].lat += dLat / dist * step
                couriers[i].lng += dLng / dist * step
                couriers[i].speedKmh = 32
            } else {
                couriers[i].speedKmh = 0
            }
            couriers[i].updatedAt = Date()
        }
    }
}

/// Best-effort bridge to the PHP backend. Demo mode works fully offline;
/// when the owner enables the server in Settings, actions also post there.
struct APIClient {
    static let shared = APIClient()
    func post(base: String, enabled: Bool, action: String, fields: [String: String]) async {
        guard enabled, let url = URL(string: base + "/api.php?action=" + action) else { return }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        req.httpBody = fields.map { "\($0.key)=\($0.value.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? "")" }
            .joined(separator: "&").data(using: .utf8)
        _ = try? await URLSession.shared.data(for: req)
    }
}
