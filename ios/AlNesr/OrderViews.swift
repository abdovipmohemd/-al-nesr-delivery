import SwiftUI
import CoreLocation
import UIKit

struct OrderCard: View {
    @EnvironmentObject var store: Store
    var order: Order
    var viewer: Role
    @State private var codeInput = ""
    @State private var showAssign = false

    var body: some View {
        Card {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text("طلب \(order.id) · \(order.shopName)").font(.headline).foregroundColor(Theme.ink)
                    Text("\(order.customerName) · \(order.zone)").font(.subheadline).foregroundColor(Theme.muted)
                }
                Spacer()
                Chip(text: order.status.title,
                     color: order.status == .delivered ? Theme.green
                         : order.status == .rejected ? Theme.red : Theme.gold)
            }
            StatusSteps(status: order.status)
            Text("📍 \(order.address)").font(.subheadline).foregroundColor(Theme.muted)
            if !order.items.isEmpty {
                Text("🧾 \(order.items)").font(.subheadline).foregroundColor(Theme.muted)
            }
            HStack(spacing: 8) {
                Chip(text: "الإجمالي \(Int(order.total)) ج.م")
                Chip(text: "التوصيل \(Int(order.fee)) ج.م", color: Theme.green)
                if let c = store.courier(order.courierId) {
                    Chip(text: "🏍️ \(c.name)")
                }
            }
            // Pickup code: visible to shop + admin only, never to courier/customer.
            if viewer == .shop || viewer == .admin {
                HStack {
                    Text("🔐 كود استلام المحل:").font(.subheadline.bold()).foregroundColor(Theme.ink)
                    Text(order.pickupCode)
                        .font(.title3.bold().monospacedDigit())
                        .padding(.horizontal, 12).padding(.vertical, 4)
                        .background(Theme.goldSoft).clipShape(RoundedRectangle(cornerRadius: 10))
                    Spacer()
                }
                Text("المحل يقول الكود للطيّار وهو بيستلم الأوردر.")
                    .font(.caption).foregroundColor(Theme.muted)
            }
            actions
        }
        .sheet(isPresented: $showAssign) {
            AssignSheet(order: order).environmentObject(store)
        }
    }

    @ViewBuilder private var actions: some View {
        switch viewer {
        case .admin:
            if order.status == .new {
                HStack(spacing: 10) {
                    GoldButton(title: "قبول") { store.accept(order); haptic() }
                    Button("رفض") { store.reject(order) }
                        .frame(maxWidth: .infinity).padding(.vertical, 14)
                        .background(Theme.red.opacity(0.12)).foregroundColor(Theme.red)
                        .clipShape(RoundedRectangle(cornerRadius: 16)).font(.subheadline.bold())
                }
            } else if order.status == .accepted || order.status == .assigned {
                HStack(spacing: 10) {
                    GoldButton(title: "تعيين طيّار", icon: "🏍️") { showAssign = true }
                    Button("الأقرب تلقائيًا") { store.assignNearest(order); haptic() }
                        .frame(maxWidth: .infinity).padding(.vertical, 14)
                        .background(Theme.navy).foregroundColor(.white)
                        .clipShape(RoundedRectangle(cornerRadius: 16)).font(.subheadline.bold())
                }
            }
        case .courier:
            if order.status == .assigned {
                HStack(spacing: 10) {
                    TextField("كود المحل", text: $codeInput)
                        .keyboardType(.numberPad)
                        .multilineTextAlignment(.center)
                        .font(.title3.bold().monospacedDigit())
                        .padding(.vertical, 12)
                        .background(Theme.bg)
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                    GoldButton(title: "استلمت من المحل", icon: "📦") {
                        if store.pickup(order, code: codeInput) { haptic() }
                    }
                }
                if let s = store.shop(order.shopId) {
                    directionsLink(to: s.coordinate, title: "🧭 اتجاهات للمحل")
                }
            } else if order.status == .picked {
                directionsLink(to: order.customerCoordinate, title: "🧭 اتجاهات للعميل")
                GoldButton(title: "تم التسليم للعميل", icon: "✅") { store.deliver(order); haptic() }
            }
        case .shop, .customer:
            if let c = store.courier(order.courierId),
               order.status == .assigned || order.status == .picked {
                let km = distanceKm(c.coordinate, order.customerCoordinate)
                Chip(text: "🏍️ الطيّار على بُعد \(String(format: "%.1f", km)) كم · وصول تقريبي \(etaMinutes(km: km)) دقيقة",
                     color: Theme.green)
            }
        }
    }
    private func directionsLink(to coord: CLLocationCoordinate2D, title: String) -> some View {
        Link(destination: URL(string: "https://maps.apple.com/?daddr=\(coord.latitude),\(coord.longitude)")!) {
            Text(title).frame(maxWidth: .infinity).padding(.vertical, 12)
                .background(Theme.navy).foregroundColor(.white)
                .clipShape(RoundedRectangle(cornerRadius: 14)).font(.subheadline.bold())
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
                    HStack {
                        Text("🏍️").font(.title2)
                        VStack(alignment: .leading) {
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
        VStack(spacing: 10) {
            Text(icon).font(.system(size: 46))
            Text(title).font(.headline).foregroundColor(Theme.ink)
            if !subtitle.isEmpty {
                Text(subtitle).font(.subheadline).foregroundColor(Theme.muted)
                    .multilineTextAlignment(.center)
            }
        }
        .frame(maxWidth: .infinity).padding(.vertical, 36)
    }
}

struct KPI: View {
    var icon: String
    var value: String
    var label: String
    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 6) {
                Text(icon).font(.title2)
                Text(value).font(.title2.bold()).foregroundColor(Theme.ink)
                Text(label).font(.caption).foregroundColor(Theme.muted)
            }
        }
    }
}
