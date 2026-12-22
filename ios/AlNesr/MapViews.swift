import SwiftUI
import MapKit
import UIKit

// Native MKMapView (build retry 3 after runner timeout) (not SwiftUI Map): annotations are reused and only their
// coordinates move, so live updates stay smooth with no re-render lag.
struct MapPinData: Equatable {
    var id: String
    var lat: Double
    var lng: Double
    var emoji: String
    var label: String
    var online: Bool = true
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lng) }
}

final class PinAnnotation: NSObject, MKAnnotation {
    let pinId: String
    @objc dynamic var coordinate: CLLocationCoordinate2D
    var emoji: String
    var label: String
    var online: Bool
    init(_ pin: MapPinData) {
        pinId = pin.id
        coordinate = pin.coordinate
        emoji = pin.emoji
        label = pin.label
        online = pin.online
    }
}

struct TrackingMap: View {
    @EnvironmentObject var store: Store
    var focusCourierId: Int?
    var showShops: Bool = true
    @State private var follow = true
    @State private var command = 0          // 1 = Mansoura, 2 = fit all
    @State private var commandTick = 0

    private var pins: [MapPinData] {
        var result: [MapPinData] = store.couriers.map {
            MapPinData(id: "c\($0.id)", lat: $0.lat, lng: $0.lng, emoji: "🏍️",
                       label: $0.name, online: $0.online)
        }
        if showShops {
            result += store.shops.map {
                MapPinData(id: "s\($0.id)", lat: $0.lat, lng: $0.lng, emoji: "🏪", label: $0.name)
            }
        }
        for order in store.orders where order.status == .assigned || order.status == .picked {
            result.append(MapPinData(id: "h\(order.id)", lat: order.customerLat,
                                     lng: order.customerLng, emoji: "🏠", label: order.customerName))
        }
        return result
    }

    private var route: [CLLocationCoordinate2D] {
        guard let order = store.orders.first(where: {
            ($0.status == .assigned || $0.status == .picked) &&
            (focusCourierId == nil || $0.courierId == focusCourierId)
        }), let courier = store.courier(order.courierId) else { return [] }
        let shop = store.shop(order.shopId)?.coordinate ?? order.customerCoordinate
        return order.status == .assigned
            ? [courier.coordinate, shop, order.customerCoordinate]
            : [courier.coordinate, order.customerCoordinate]
    }

    private var focusCoordinate: CLLocationCoordinate2D? {
        if let id = focusCourierId, let c = store.courier(id) { return c.coordinate }
        return store.couriers.first { $0.online }?.coordinate
    }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            NativeMap(pins: pins, route: route, follow: follow,
                      focus: focusCoordinate, command: command, commandTick: commandTick,
                      onUserPan: { follow = false })
                .ignoresSafeArea(edges: .bottom)

            VStack(spacing: 10) {
                HStack(spacing: 6) {
                    Circle().fill(Theme.green).frame(width: 8, height: 8)
                    Text("مباشر").font(.caption.bold()).foregroundColor(.white)
                }
                .padding(.horizontal, 12).padding(.vertical, 7)
                .background(Color.black.opacity(0.72)).clipShape(Capsule())

                mapButton(icon: "location.fill", active: follow) { follow.toggle() }
                mapButton(icon: "mappin.and.ellipse", active: false) {
                    follow = false; command = 1; commandTick += 1
                }
                mapButton(icon: "arrow.up.left.and.arrow.down.right", active: false) {
                    follow = false; command = 2; commandTick += 1
                }
            }
            .padding(14)
        }
    }

    private func mapButton(icon: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.system(size: 16, weight: .bold))
                .frame(width: 44, height: 44)
                .background(active ? Color.black : Color.white)
                .foregroundColor(active ? Theme.goldBright : Theme.ink)
                .clipShape(Circle())
                .overlay(Circle().stroke(Theme.gold.opacity(active ? 0.9 : 0.35), lineWidth: 1.5))
                .shadow(color: .black.opacity(0.18), radius: 7, y: 3)
        }
        .buttonStyle(.plain)
    }
}

struct NativeMap: UIViewRepresentable {
    var pins: [MapPinData]
    var route: [CLLocationCoordinate2D]
    var follow: Bool
    var focus: CLLocationCoordinate2D?
    var command: Int
    var commandTick: Int
    var onUserPan: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onUserPan: onUserPan) }

    func makeUIView(context: Context) -> MKMapView {
        let map = MKMapView()
        map.delegate = context.coordinator
        map.mapType = .standard
        if #available(iOS 16.0, *) {
            let config = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
            config.pointOfInterestFilter = .excludingAll
            config.showsTraffic = false
            map.preferredConfiguration = config
        }
        map.showsCompass = false
        map.showsScale = false
        map.showsTraffic = false
        map.showsBuildings = false
        map.isPitchEnabled = false
        map.isRotateEnabled = false
        map.pointOfInterestFilter = .excludingAll
        map.setRegion(MKCoordinateRegion(center: Dakahlia.mansoura,
                                         span: MKCoordinateSpan(latitudeDelta: 0.07, longitudeDelta: 0.07)),
                      animated: false)
        context.coordinator.sync(map: map, pins: pins, route: route,
                                 follow: follow, focus: focus, first: true)
        return map
    }

    func updateUIView(_ map: MKMapView, context: Context) {
        context.coordinator.onUserPan = onUserPan
        context.coordinator.sync(map: map, pins: pins, route: route,
                                 follow: follow, focus: focus, first: false)
        if commandTick != context.coordinator.lastCommandTick {
            context.coordinator.lastCommandTick = commandTick
            if command == 1 {
                map.setRegion(MKCoordinateRegion(center: Dakahlia.mansoura,
                                                 span: MKCoordinateSpan(latitudeDelta: 0.07, longitudeDelta: 0.07)),
                              animated: true)
            } else if command == 2, !pins.isEmpty {
                var rect = MKMapRect.null
                for pin in pins {
                    let point = MKMapPoint(pin.coordinate)
                    rect = rect.union(MKMapRect(x: point.x, y: point.y, width: 0, height: 0))
                }
                map.setVisibleMapRect(rect, edgePadding: UIEdgeInsets(top: 90, left: 50, bottom: 190, right: 50),
                                      animated: true)
            }
        }
    }

    final class Coordinator: NSObject, MKMapViewDelegate {
        var onUserPan: () -> Void
        var lastCommandTick = 0
        private var annotations: [String: PinAnnotation] = [:]
        private var lastRouteKey = ""
        private var lastFollowCenter: CLLocationCoordinate2D?

        init(onUserPan: @escaping () -> Void) { self.onUserPan = onUserPan }

        func sync(map: MKMapView, pins: [MapPinData], route: [CLLocationCoordinate2D],
                  follow: Bool, focus: CLLocationCoordinate2D?, first: Bool) {
            let incoming = Dictionary(uniqueKeysWithValues: pins.map { ($0.id, $0) })
            for (id, ann) in annotations where incoming[id] == nil {
                map.removeAnnotation(ann)
                annotations[id] = nil
            }
            for pin in pins {
                if let ann = annotations[pin.id] {
                    let changed = ann.emoji != pin.emoji || ann.label != pin.label || ann.online != pin.online
                    ann.emoji = pin.emoji; ann.label = pin.label; ann.online = pin.online
                    if changed, let view = map.view(for: ann) as? PinAnnotationView {
                        view.configure(emoji: pin.emoji, label: pin.label, online: pin.online)
                    }
                    if abs(ann.coordinate.latitude - pin.lat) > 0.000001 ||
                       abs(ann.coordinate.longitude - pin.lng) > 0.000001 {
                        UIView.animate(withDuration: 1.0, delay: 0,
                                       options: [.curveLinear, .allowUserInteraction]) {
                            ann.coordinate = pin.coordinate
                        }
                    }
                } else {
                    let ann = PinAnnotation(pin)
                    annotations[pin.id] = ann
                    map.addAnnotation(ann)
                }
            }

            let routeKey = route.map { String(format: "%.4f,%.4f", $0.latitude, $0.longitude) }
                .joined(separator: "|")
            if routeKey != lastRouteKey {
                lastRouteKey = routeKey
                map.removeOverlays(map.overlays)
                if route.count > 1 {
                    map.addOverlay(MKPolyline(coordinates: route, count: route.count),
                                   level: .aboveRoads)
                }
            }

            if follow, let focus {
                let moved = lastFollowCenter.map {
                    abs($0.latitude - focus.latitude) + abs($0.longitude - focus.longitude)
                } ?? 1
                if first || moved > 0.0012 {
                    lastFollowCenter = focus
                    let span = first
                        ? MKCoordinateSpan(latitudeDelta: 0.045, longitudeDelta: 0.045)
                        : map.region.span
                    map.setRegion(MKCoordinateRegion(center: focus, span: span), animated: !first)
                }
            }
        }

        func mapView(_ mapView: MKMapView, regionWillChangeAnimated animated: Bool) {
            if !animated { onUserPan() }
        }

        func mapView(_ mapView: MKMapView, viewFor annotation: MKAnnotation) -> MKAnnotationView? {
            guard let pin = annotation as? PinAnnotation else { return nil }
            let id = "nesr-pin"
            let view = (mapView.dequeueReusableAnnotationView(withIdentifier: id) as? PinAnnotationView)
                ?? PinAnnotationView(annotation: pin, reuseIdentifier: id)
            view.annotation = pin
            view.configure(emoji: pin.emoji, label: pin.label, online: pin.online)
            view.canShowCallout = false
            view.displayPriority = pin.emoji == "🏍️" ? .required : .defaultHigh
            return view
        }

        func mapView(_ mapView: MKMapView, rendererFor overlay: MKOverlay) -> MKOverlayRenderer {
            if let line = overlay as? MKPolyline {
                let renderer = MKPolylineRenderer(polyline: line)
                renderer.strokeColor = UIColor(red: 0.85, green: 0.64, blue: 0.13, alpha: 0.95)
                renderer.lineWidth = 4
                renderer.lineDashPattern = [2, 7]
                renderer.lineCap = .round
                return renderer
            }
            return MKOverlayRenderer(overlay: overlay)
        }
    }
}

final class PinAnnotationView: MKAnnotationView {
    private let circle = UIView()
    private let emojiLabel = UILabel()
    private let nameLabel = UILabel()
    private let dot = UIView()

    override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
        super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
        frame = CGRect(x: 0, y: 0, width: 92, height: 66)
        centerOffset = CGPoint(x: 0, y: -24)
        backgroundColor = .clear

        circle.frame = CGRect(x: 24, y: 0, width: 44, height: 44)
        circle.backgroundColor = .white
        circle.layer.cornerRadius = 22
        circle.layer.borderWidth = 2.5
        circle.layer.borderColor = UIColor(red: 0.85, green: 0.64, blue: 0.13, alpha: 1).cgColor
        circle.layer.shadowColor = UIColor.black.cgColor
        circle.layer.shadowOpacity = 0.20
        circle.layer.shadowRadius = 5
        circle.layer.shadowOffset = CGSize(width: 0, height: 3)
        addSubview(circle)

        emojiLabel.frame = circle.bounds
        emojiLabel.textAlignment = .center
        emojiLabel.font = .systemFont(ofSize: 21)
        circle.addSubview(emojiLabel)

        dot.frame = CGRect(x: 55, y: 31, width: 12, height: 12)
        dot.layer.cornerRadius = 6
        dot.layer.borderWidth = 2
        dot.layer.borderColor = UIColor.white.cgColor
        addSubview(dot)

        nameLabel.frame = CGRect(x: 0, y: 46, width: 92, height: 18)
        nameLabel.textAlignment = .center
        nameLabel.font = .boldSystemFont(ofSize: 10)
        nameLabel.textColor = .white
        nameLabel.backgroundColor = UIColor.black.withAlphaComponent(0.78)
        nameLabel.layer.cornerRadius = 9
        nameLabel.layer.masksToBounds = true
        addSubview(nameLabel)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func configure(emoji: String, label: String, online: Bool) {
        emojiLabel.text = emoji
        nameLabel.text = "  \(label)  "
        dot.isHidden = emoji != "🏍️"
        dot.backgroundColor = online
            ? UIColor(red: 0.10, green: 0.60, blue: 0.34, alpha: 1) : .gray
        circle.backgroundColor = emoji == "🏍️" ? .black : .white
    }
}

struct CourierSheet: View {
    @EnvironmentObject var store: Store
    var courier: Courier
    var body: some View {
        let order = store.orders.first { $0.courierId == courier.id && ($0.status == .assigned || $0.status == .picked) }
        Card {
            HStack(spacing: 12) {
                ZStack {
                    Circle().fill(Color.black).frame(width: 54, height: 54)
                        .overlay(Circle().stroke(Theme.gold, lineWidth: 1.5))
                    Text("🏍️").font(.system(size: 27))
                    Circle().fill(courier.online ? Theme.green : Color.gray)
                        .frame(width: 12, height: 12)
                        .overlay(Circle().stroke(Color.white, lineWidth: 2))
                        .offset(x: 22, y: 22)
                }
                VStack(alignment: .leading, spacing: 3) {
                    HStack {
                        Text(courier.name).font(.headline).foregroundColor(Theme.ink)
                        Text("★ \(courier.rating, specifier: "%.1f")")
                            .font(.caption.bold()).foregroundColor(Theme.gold)
                    }
                    Text(order.map { "طلب \($0.id) · \($0.status.title)" } ?? "\(courier.zone) · مستني طلب")
                        .font(.subheadline).foregroundColor(Theme.muted)
                }
                Spacer()
                Chip(text: courier.online ? "متاح" : "غير متاح",
                     color: courier.online ? Theme.green : Color.gray)
            }
            if let order {
                let dest = order.status == .assigned
                    ? (store.shop(order.shopId)?.coordinate ?? order.customerCoordinate)
                    : order.customerCoordinate
                let km = distanceKm(courier.coordinate, dest)
                HStack(spacing: 8) {
                    Chip(text: "⏱ وصول تقريبي \(etaMinutes(km: km)) دقيقة", color: Theme.green)
                    Chip(text: "📍 \(String(format: "%.1f", km)) كم")
                    Chip(text: "🏁 \(Int(courier.speedKmh)) كم/س")
                }
            }
            HStack(spacing: 10) {
                Link(destination: URL(string: "tel://\(courier.phone)")!) {
                    Label("اتصال", systemImage: "phone.fill")
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                        .background(Theme.bg).foregroundColor(Theme.ink)
                        .clipShape(RoundedRectangle(cornerRadius: 14)).font(.subheadline.bold())
                }
                Link(destination: URL(string: "https://wa.me/2\(courier.phone)")!) {
                    Text("واتساب").frame(maxWidth: .infinity).padding(.vertical, 12)
                        .background(Theme.green).foregroundColor(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 14)).font(.subheadline.bold())
                }
            }
        }
    }
}
