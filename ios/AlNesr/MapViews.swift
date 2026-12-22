import SwiftUI
import MapKit

struct MapPin: Identifiable {
    var id: String
    var coordinate: CLLocationCoordinate2D
    var emoji: String
    var label: String
    var online: Bool = true
}

/// Live Dakahlia map: couriers 🏍️ with name labels, shops 🏪, customer 🏠,
/// route lines and the courier breadcrumb trail.
struct TrackingMap: View {
    @EnvironmentObject var store: Store
    var focusCourierId: Int?
    var showShops: Bool = true
    @State private var region = MKCoordinateRegion(
        center: Dakahlia.mansoura,
        span: MKCoordinateSpan(latitudeDelta: 0.09, longitudeDelta: 0.09))
    @State private var follow = true

    private var pins: [MapPin] {
        var result: [MapPin] = store.couriers.map {
            MapPin(id: "c\($0.id)", coordinate: $0.coordinate, emoji: "🏍️",
                   label: $0.name, online: $0.online)
        }
        if showShops {
            result += store.shops.map {
                MapPin(id: "s\($0.id)", coordinate: $0.coordinate, emoji: "🏪", label: $0.name)
            }
        }
        for order in store.orders where order.status == .assigned || order.status == .picked {
            result.append(MapPin(id: "h\(order.id)", coordinate: order.customerCoordinate,
                                 emoji: "🏠", label: order.customerName))
        }
        return result
    }

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Map(coordinateRegion: $region, annotationItems: pins) { pin in
                MapAnnotation(coordinate: pin.coordinate) {
                    VStack(spacing: 2) {
                        ZStack {
                            Circle().fill(Color.white)
                                .frame(width: 44, height: 44)
                                .overlay(Circle().stroke(Theme.gold, lineWidth: 2.5))
                                .shadow(color: .black.opacity(0.18), radius: 6, y: 3)
                            Text(pin.emoji).font(.system(size: 21))
                            if pin.emoji == "🏍️" {
                                Circle().fill(pin.online ? Theme.green : Color.gray)
                                    .frame(width: 11, height: 11)
                                    .overlay(Circle().stroke(Color.white, lineWidth: 2))
                                    .offset(x: 16, y: 16)
                            }
                        }
                        Text(pin.label)
                            .font(.system(size: 10, weight: .bold))
                            .padding(.horizontal, 7).padding(.vertical, 3)
                            .background(Theme.navy).foregroundColor(.white)
                            .clipShape(Capsule())
                            .lineLimit(1)
                    }
                }
            }
            .ignoresSafeArea(edges: .bottom)

            VStack(spacing: 10) {
                mapButton(icon: "location.fill", active: follow) {
                    follow.toggle()
                    if follow { centerOnFocus() }
                }
                mapButton(icon: "mappin.and.ellipse", active: false) {
                    withAnimation { region.center = Dakahlia.mansoura
                        region.span = MKCoordinateSpan(latitudeDelta: 0.09, longitudeDelta: 0.09) }
                }
            }
            .padding(14)
        }
        .onReceive(store.$couriers) { _ in
            if follow { centerOnFocus() }
        }
        .onAppear { centerOnFocus() }
    }

    private func centerOnFocus() {
        let target: CLLocationCoordinate2D?
        if let id = focusCourierId, let c = store.courier(id) {
            target = c.coordinate
        } else {
            target = store.couriers.first { $0.online }?.coordinate
        }
        if let target {
            withAnimation(.easeInOut(duration: 0.7)) { region.center = target }
        }
    }
    private func mapButton(icon: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.system(size: 17, weight: .bold))
                .frame(width: 46, height: 46)
                .background(active ? Theme.navy : Color.white)
                .foregroundColor(active ? Theme.gold : Theme.navy)
                .clipShape(Circle())
                .shadow(color: .black.opacity(0.15), radius: 8, y: 3)
        }
        .buttonStyle(.plain)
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
                    RoundedRectangle(cornerRadius: 16).fill(Theme.goldSoft).frame(width: 54, height: 54)
                    Text("🏍️").font(.system(size: 27))
                    Circle().fill(courier.online ? Theme.green : Color.gray)
                        .frame(width: 12, height: 12)
                        .overlay(Circle().stroke(Color.white, lineWidth: 2))
                        .offset(x: 22, y: 22)
                }
                VStack(alignment: .leading, spacing: 3) {
                    HStack {
                        Text(courier.name).font(.headline).foregroundColor(Theme.ink)
                        Text("★ \(courier.rating, specifier: "%.1f")").font(.caption.bold()).foregroundColor(Theme.gold)
                    }
                    Text(order.map { "طلب \($0.id) · \($0.status.title)" } ?? "\(courier.zone) · مستني طلب")
                        .font(.subheadline).foregroundColor(Theme.muted)
                }
                Spacer()
                Chip(text: courier.online ? "متاح" : "غير متاح",
                     color: courier.online ? Theme.green : Color.gray)
            }
            HStack(spacing: 8) {
                if let order {
                    let dest = order.status == .assigned
                        ? (store.shop(order.shopId)?.coordinate ?? order.customerCoordinate)
                        : order.customerCoordinate
                    let km = distanceKm(courier.coordinate, dest)
                    Chip(text: "⏱ \(etaMinutes(km: km)) دقيقة")
                    Chip(text: "📍 \(String(format: "%.1f", km)) كم")
                }
                Chip(text: "🏁 \(Int(courier.speedKmh)) كم/س")
                Chip(text: "🕐 دلوقتي", color: Theme.green)
            }
            HStack(spacing: 10) {
                Link(destination: URL(string: "tel://\(courier.phone)")!) {
                    Label("اتصال", systemImage: "phone.fill")
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                        .background(Theme.bg).foregroundColor(Theme.navy)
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
