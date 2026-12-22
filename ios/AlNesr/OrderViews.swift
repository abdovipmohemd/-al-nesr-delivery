import SwiftUI
import CoreLocation
import UIKit

/// One order = one clean card: header, progress, details, money, code, actions.
struct OrderCard: View {
    @EnvironmentObject var store: Store
    var order: Order
    var viewer: Role
    @State private var codeInput = ""
    @State private var showAssign = false

    var body: some View {
        Card {
            HStack(alignment: .top, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text("طلب \(order.id) · \(order.shopName)")
                        .font(.headline).foregroundColor(Theme.ink)
                    Text("\(order.customerName) · \(order.zone)")
                        .font(.subheadline).foregroundColor(Theme.muted)
                }
                Spacer()
                Chip(text: order.status.title,
                     color: order.status == .delivered ? Theme.green
                         : order.status == .rejected ? Theme.red : Theme.gold)
            }

            StatusSteps(status: order.status)

            Divider().overlay(Theme.line)

            VStack(alignment: .leading, spacing: 5) {
                Label(order.address, systemImage: "mappin.and.ellipse")
                if !order.items.isEmpty {
                    Label(order.items, systemImage: "doc.text")
                }
            }
            .font(.subheadline).foregroundColor(Theme.muted)

            HStack(spacing: 14) {
                money(label: "الإجمالي", value: "\(Int(order.total)) ج.م")
                money(label: "التوصيل", value: "\(Int(order.fee)) ج.م")
                if let c = store.courier(order.courierId) {
                    money(label: "الطيّار", value: c.name)
                }
                Spacer()
            }

            // Pickup code: shop + admin only, never courier/customer.
            // Random per new order (Store.createOrder); the demo order is 444.
            if viewer == .shop || viewer == .admin {
                HStack(spacing: 10) {
                    Image(systemName: "lock.fill").foregroundColor(Theme.gold)
                    Text("كود استلام المحل").font(.subheadline.bold()).foregroundColor(Theme.ink)
                    Spacer()
                    Text(order.pickupCode)
                        .font(.title3.bold().monospacedDigit()).foregroundColor(Theme.ink)
                        .padding(.horizontal, 14).padding(.vertical, 5)
                        .background(Color.white).clipShape(RoundedRectangle(cornerRadius: 10))
                }
                .padding(12)
                .background(Theme.goldSoft)
                .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

            actions
        }
        .sheet(isPresented: $showAssign) {
            AssignSheet(order: order).environmentObject(store)
        }
    }

    private func money(label: String, value: String) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(label).font(.caption2).foregroundColor(Theme.muted)
            Text(value).font(.subheadline.bold()).foregroundColor(Theme.ink).lineLimit(1)
        }
    }

    @ViewBuilder private var actions: some View {
        switch viewer {
        case .admin:
            if order.status == .new {
                HStack(spacing: 10) {
                    GoldButton(title: "قبول الطلب") { store.accept(order); haptic() }
                    Button("رفض") { store.reject(order) }
                        .font(.subheadline.bold())
                        .frame(width: 92).padding(.vertical, 14)
                        .background(Theme.red.opacity(0.10)).foregroundColor(Theme.red)
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                }
            } else if order.status == .accepted || order.status == .assigned {
                HStack(spacing: 10) {
                    GoldButton(title: "تعيين طيّار", icon: "🏍️") { showAssign = true }
                    DarkButton(title: "الأقرب تلقائيًا") { store.assignNearest(order); haptic() }
                }
            }
        case .courier:
            if order.status == .assigned {
                HStack(spacing: 10) {
                    TextField("كود المحل", text: $codeInput)
                        .keyboardType(.numberPad)
                        .multilineTextAlignment(.center)
                        .font(.title3.bold().monospacedDigit())
                        .frame(width: 118).padding(.vertical, 12)
                        .background(Theme.bg)
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line, lineWidth: 1))
                    GoldButton(title: "استلمت من المحل", icon: "📦") {
                        if store.pickup(order, code: codeInput) { haptic() }
                    }
                }
                if let s = store.shop(order.shopId) {
                    directionsLink(to: s.coordinate, title: "اتجاهات للمحل")
                }
            } else if order.status == .picked {
                directionsLink(to: order.customerCoordinate, title: "اتجاهات للعميل")
                GoldButton(title: "تم التسليم للعميل", icon: "✅") { store.deliver(order); haptic() }
            }
        case .shop, .customer:
            if let c = store.courier(order.courierId),
               order.status == .assigned || order.status == .picked {
                let km = distanceKm(c.coordinate, order.customerCoordinate)
                HStack(spacing: 8) {
                    Image(systemName: "bicycle").foregroundColor(Theme.green)
                    Text("الطيّار على بُعد \(String(format: "%.1f", km)) كم · وصول تقريبي \(etaMinutes(km: km)) دقيقة")
                        .font(.subheadline.bold()).foregroundColor(Theme.green)
                }
            }
        }
    }

    private func directionsLink(to coord: CLLocationCoordinate2D, title: String) -> some View {
        Link(destination: URL(string: "https://maps.apple.com/?daddr=\(coord.latitude),\(coord.longitude)")!) {
            Label(title, systemImage: "location.north.fill")
                .font(.subheadline.bold())
                .frame(maxWidth: .infinity).padding(.vertical, 12)
                .background(Theme.navy).foregroundColor(Theme.goldBright)
                .clipShape(RoundedRectangle(cornerRadius: 14))
        }
    }
    private func haptic() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
}

struct AssignSheet: View {
    @EnvironmentObject var store: Store
    @Environment(\.dismiss) var dismiss
    var order: Order
    var body: some View {
        NavigationStack {
            List(store.couriers.sorted {
                let s = store.shop(order.shopId)?.coordinate ?? Dakahlia.mansoura
                return distanceKm($0.coordinate, s) < distanceKm($1.coordinate, s)
            }) { courier in
                Button {
                    store.assign(order, courierId: courier.id)
                    dismiss()
                } label: {
                    HStack(spacing: 12) {
                        Text("🏍️").font(.title2)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(courier.name).font(.headline).foregroundColor(Theme.ink)
                            let s = store.shop(order.shopId)?.coordinate ?? Dakahlia.mansoura
                            Text("\(courier.zone) · \(String(format: "%.1f", distanceKm(courier.coordinate, s))) كم من المحل")
                                .font(.caption).foregroundColor(Theme.muted)
                        }
                        Spacer()
                        Chip(text: courier.online ? "متاح" : "غير متاح",
                             color: courier.online ? Theme.green : Color.gray)
                    }
                }
            }
            .navigationTitle("تعيين طيّار")
        }
        .environment(\.layoutDirection, .rightToLeft)
    }
}

struct EmptyState: View {
    var icon: String
    var title: String
    var subtitle: String = ""
    var body: some View {
        VStack(spacing: 8) {
            Text(icon).font(.system(size: 42))
            Text(title).font(.headline).foregroundColor(Theme.ink)
            if !subtitle.isEmpty {
                Text(subtitle).font(.subheadline).foregroundColor(Theme.muted)
                    .multilineTextAlignment(.center)
            }
        }
        .frame(maxWidth: .infinity).padding(.vertical, 34).padding(.horizontal, 20)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous)
            .stroke(Theme.line, lineWidth: 1))
    }
}

/// Kept for compatibility; new screens use StatStrip.
struct KPI: View {
    var icon: String
    var value: String
    var label: String
    var body: some View {
        VStack(spacing: 3) {
            Text(icon).font(.system(size: 19))
            Text(value).font(.title3.bold()).foregroundColor(Theme.ink)
            Text(label).font(.caption).foregroundColor(Theme.muted)
        }
        .frame(maxWidth: .infinity).padding(.vertical, 14)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous)
            .stroke(Theme.line, lineWidth: 1))
    }
}
