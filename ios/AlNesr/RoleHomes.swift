import SwiftUI
import UIKit

// MARK: - Admin
struct AdminHome: View {
    @EnvironmentObject var store: Store
    @State private var selectedCourierId: Int?
    var body: some View {
        VStack(spacing: 0) {
            TopBar(title: "لوحة الأدمن 🦅")
            TabView {
                adminOrders.tabItem { Label("الطلبات", systemImage: "shippingbox.fill") }
                tracking.tabItem { Label("التتبع الحي", systemImage: "location.fill") }
                people(isCouriers: true).tabItem { Label("الطيّارين", systemImage: "bicycle") }
                people(isCouriers: false).tabItem { Label("المحلات", systemImage: "storefront.fill") }
                SettingsView().tabItem { Label("الإعدادات", systemImage: "gearshape.fill") }
            }
            .tint(Theme.gold)
        }
    }
    private var adminOrders: some View {
        ScrollView {
            VStack(spacing: 14) {
                HStack(spacing: 12) {
                    KPI(icon: "📦", value: "\(store.orders.filter { $0.status == .new }.count)", label: "طلبات جديدة")
                    KPI(icon: "🏍️", value: "\(store.couriers.filter { $0.online }.count)", label: "طيّار متاح")
                    KPI(icon: "✅", value: "\(store.orders.filter { $0.status == .delivered }.count)", label: "اتسلّم")
                }
                if store.orders.isEmpty {
                    EmptyState(icon: "📦", title: "مفيش طلبات لسه", subtitle: "أول ما محل يبعت طلب هيوصلك هنا بصوت وتنبيه.")
                }
                ForEach(store.orders) { order in
                    OrderCard(order: order, viewer: .admin)
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private var tracking: some View {
        ZStack(alignment: .bottom) {
            TrackingMap(focusCourierId: selectedCourierId)
            VStack(spacing: 10) {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(store.couriers) { c in
                            Button {
                                selectedCourierId = c.id
                                UIImpactFeedbackGenerator(style: .light).impactOccurred()
                            } label: {
                                HStack(spacing: 6) {
                                    Circle().fill(c.online ? Theme.green : Color.gray).frame(width: 9, height: 9)
                                    Text("🏍️ \(c.name)").font(.subheadline.bold())
                                }
                                .padding(.horizontal, 14).padding(.vertical, 10)
                                .background(selectedCourierId == c.id ? Theme.goldSoft : Color.white)
                                .foregroundColor(Theme.navy).clipShape(Capsule())
                                .overlay(Capsule().stroke(selectedCourierId == c.id ? Theme.gold : Color.clear, lineWidth: 1.5))
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    .padding(.horizontal, 14)
                }
                if let c = store.courier(selectedCourierId) ?? store.couriers.first {
                    CourierSheet(courier: c).padding(.horizontal, 14)
                }
            }
            .padding(.bottom, 12)
        }
        .onAppear { if selectedCourierId == nil { selectedCourierId = store.couriers.first?.id } }
    }
    private func people(isCouriers: Bool) -> some View {
        ScrollView {
            VStack(spacing: 14) {
                if isCouriers {
                    ForEach(store.couriers) { c in
                        Card {
                            HStack(spacing: 12) {
                                ZStack {
                                    RoundedRectangle(cornerRadius: 16).fill(Theme.goldSoft).frame(width: 54, height: 54)
                                    Text("🏍️").font(.system(size: 27))
                                }
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(c.name).font(.headline).foregroundColor(Theme.ink)
                                    Text("\(c.zone) · ★ \(c.rating, specifier: "%.1f") · \(c.deliveries) تسليمة")
                                        .font(.caption).foregroundColor(Theme.muted)
                                    Text("أرباح \(Int(c.earnings)) ج.م · كاش معاه \(Int(c.cash)) ج.م")
                                        .font(.caption.bold()).foregroundColor(Theme.green)
                                }
                                Spacer()
                                Chip(text: c.online ? "متاح" : "غير متاح", color: c.online ? Theme.green : Color.gray)
                            }
                        }
                    }
                } else {
                    ForEach(store.shops) { s in
                        Card {
                            HStack(spacing: 12) {
                                ZStack {
                                    RoundedRectangle(cornerRadius: 16).fill(Theme.goldSoft).frame(width: 54, height: 54)
                                    Text("🏪").font(.system(size: 27))
                                }
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(s.name).font(.headline).foregroundColor(Theme.ink)
                                    Text("\(s.zone) · ★ \(s.rating, specifier: "%.1f") · \(s.phone)")
                                        .font(.caption).foregroundColor(Theme.muted)
                                }
                                Spacer()
                                Chip(text: "رسوم \(Int(store.fee(for: s.zone))) ج.م")
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
}

// MARK: - Shop
struct ShopHome: View {
    @EnvironmentObject var store: Store
    var body: some View {
        VStack(spacing: 0) {
            TopBar(title: "\(store.currentShop.name) 🏪")
            TabView {
                shopOrders.tabItem { Label("طلباتي", systemImage: "shippingbox.fill") }
                NewOrderView().tabItem { Label("طلب جديد", systemImage: "plus.circle.fill") }
                ZStack(alignment: .bottom) {
                    TrackingMap(focusCourierId: nil)
                    if let order = store.orders.first(where: { $0.shopId == store.currentShopId && ($0.status == .assigned || $0.status == .picked) }),
                       let c = store.courier(order.courierId) {
                        CourierSheet(courier: c).padding(14)
                    }
                }
                .tabItem { Label("التتبع", systemImage: "location.fill") }
            }
            .tint(Theme.gold)
        }
    }
    private var shopOrders: some View {
        ScrollView {
            VStack(spacing: 14) {
                let mine = store.orders.filter { $0.shopId == store.currentShopId }
                HStack(spacing: 12) {
                    KPI(icon: "📦", value: "\(mine.count)", label: "طلباتي")
                    KPI(icon: "🏍️", value: "\(mine.filter { $0.status == .picked }.count)", label: "في الطريق")
                    KPI(icon: "✅", value: "\(mine.filter { $0.status == .delivered }.count)", label: "اتسلّم")
                }
                if mine.isEmpty {
                    EmptyState(icon: "🏪", title: "مفيش طلبات لسه", subtitle: "اعمل طلب جديد وهيوصل للأدمن فورًا.")
                }
                ForEach(mine) { OrderCard(order: $0, viewer: .shop) }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
}

struct NewOrderView: View {
    @EnvironmentObject var store: Store
    @State private var customer = ""
    @State private var phone = ""
    @State private var address = ""
    @State private var zone = "المنصورة"
    @State private var items = ""
    @State private var total = ""
    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                Card {
                    Text("طلب جديد 🏪").font(.title3.bold()).foregroundColor(Theme.ink)
                    field("اسم العميل", $customer)
                    field("رقم العميل", $phone, keyboard: .phonePad)
                    field("عنوان العميل", $address)
                    Picker("منطقة العميل", selection: $zone) {
                        ForEach(store.zoneFees) { z in Text("\(z.name) · \(Int(z.fee)) ج.م").tag(z.name) }
                    }
                    field("الأصناف", $items)
                    field("إجمالي الأوردر (ج.م)", $total, keyboard: .decimalPad)
                    Chip(text: "رسوم التوصيل: \(Int(store.fee(for: zone))) ج.م", color: Theme.green)
                    GoldButton(title: "ابعت الطلب للأدمن", icon: "🦅") {
                        guard !customer.isEmpty, !phone.isEmpty else {
                            store.showToast("اكتب اسم ورقم العميل"); return
                        }
                        store.createOrder(customer: customer, phone: phone, address: address,
                                          zone: zone, items: items, total: Double(total) ?? 0)
                        customer = ""; phone = ""; address = ""; items = ""; total = ""
                    }
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private func field(_ label: String, _ value: Binding<String>, keyboard: UIKeyboardType = .default) -> some View {
        TextField(label, text: value)
            .keyboardType(keyboard)
            .padding(13).background(Theme.bg)
            .clipShape(RoundedRectangle(cornerRadius: 14))
    }
}

// MARK: - Courier
struct CourierHome: View {
    @EnvironmentObject var store: Store
    @ObservedObject var location = LocationManager.shared
    var body: some View {
        VStack(spacing: 0) {
            TopBar(title: "\(store.currentCourier.name) 🏍️")
            TabView {
                courierMain.tabItem { Label("الرئيسية", systemImage: "house.fill") }
                courierOrders.tabItem { Label("طلباتي", systemImage: "shippingbox.fill") }
                earnings.tabItem { Label("أرباحي", systemImage: "banknote.fill") }
            }
            .tint(Theme.gold)
        }
        .onChange(of: location.arrivalAlert) { alert in
            if let alert { store.showToast(alert) }
        }
    }
    private var courierMain: some View {
        ScrollView {
            VStack(spacing: 14) {
                Card {
                    HStack {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(store.currentCourier.online ? "انت متاح 🟢" : "انت غير متاح")
                                .font(.title3.bold()).foregroundColor(Theme.ink)
                            Text(location.statusText).font(.caption).foregroundColor(Theme.muted)
                            Text("GPS بيشتغل في الخلفية وانت متاح. لو قفلت التطبيق خالص أو لغيت إذن «دائمًا» هيقف.")
                                .font(.caption2).foregroundColor(Theme.muted)
                        }
                        Spacer()
                        Toggle("", isOn: Binding(
                            get: { store.currentCourier.online },
                            set: { on in
                                store.setCourierOnline(on)
                                if on { location.startCourierTracking() } else { location.stopCourierTracking() }
                                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                            }))
                        .tint(Theme.green).labelsHidden()
                    }
                    HStack(spacing: 8) {
                        Chip(text: "🏁 \(Int(location.speedKmh)) كم/س")
                        Chip(text: "🧭 \(Int(location.heading))°")
                        Chip(text: "📍 دقة ±\(Int(location.accuracy))م")
                        Chip(text: "🛤️ \(location.trail.count) نقطة", color: Theme.green)
                    }
                }
                TrackingMap(focusCourierId: store.currentCourierId, showShops: true)
                    .frame(height: 360)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                if let order = store.orders.first(where: { $0.courierId == store.currentCourierId && ($0.status == .assigned || $0.status == .picked) }) {
                    OrderCard(order: order, viewer: .courier)
                        .onAppear {
                            location.setGeofences(
                                shop: store.shop(order.shopId)?.coordinate,
                                customer: order.customerCoordinate)
                        }
                } else {
                    EmptyState(icon: "🏍️", title: "مفيش طلب شغال", subtitle: "خليك متاح والأدمن هيعيّنك على أقرب طلب.")
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private var courierOrders: some View {
        ScrollView {
            VStack(spacing: 14) {
                let mine = store.orders.filter { $0.courierId == store.currentCourierId }
                if mine.isEmpty { EmptyState(icon: "📦", title: "مفيش طلبات متعينة ليك") }
                ForEach(mine) { OrderCard(order: $0, viewer: .courier) }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private var earnings: some View {
        ScrollView {
            VStack(spacing: 14) {
                HStack(spacing: 12) {
                    KPI(icon: "💰", value: "\(Int(store.currentCourier.earnings))", label: "أرباح (ج.م)")
                    KPI(icon: "💵", value: "\(Int(store.currentCourier.cash))", label: "كاش معاك")
                    KPI(icon: "✅", value: "\(store.currentCourier.deliveries)", label: "تسليمة")
                }
                Card {
                    Text("تسوية الكاش").font(.headline).foregroundColor(Theme.ink)
                    Text("الكاش اللي معاك بيتسلّم للأدمن، والأدمن بيصفّيه من لوحته. أرباحك هي رسوم التوصيل لكل طلب اتسلّم.")
                        .font(.subheadline).foregroundColor(Theme.muted)
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
}

// MARK: - Customer
struct CustomerHome: View {
    @EnvironmentObject var store: Store
    var body: some View {
        VStack(spacing: 0) {
            TopBar(title: "تابع طلبك 🏠")
            TabView {
                customerOrders.tabItem { Label("طلباتي", systemImage: "shippingbox.fill") }
                ZStack(alignment: .bottom) {
                    TrackingMap(focusCourierId: nil)
                    if let order = myActiveOrder, let c = store.courier(order.courierId) {
                        CourierSheet(courier: c).padding(14)
                    }
                }
                .tabItem { Label("التتبع", systemImage: "location.fill") }
            }
            .tint(Theme.gold)
        }
    }
    private var myActiveOrder: Order? {
        store.orders.first { $0.customerPhone == store.customerPhone && ($0.status == .assigned || $0.status == .picked) }
            ?? store.orders.first { $0.status == .assigned || $0.status == .picked }
    }
    private var customerOrders: some View {
        ScrollView {
            VStack(spacing: 14) {
                let mine = store.orders.filter { $0.customerPhone == store.customerPhone }
                let shown = mine.isEmpty ? store.orders : mine
                if shown.isEmpty {
                    EmptyState(icon: "🏠", title: "مفيش طلبات", subtitle: "لما المحل يبعت طلبك هيظهر هنا وتتابعه لحظة بلحظة.")
                }
                ForEach(shown) { OrderCard(order: $0, viewer: .customer) }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
}

// MARK: - Settings (admin)
struct SettingsView: View {
    @EnvironmentObject var store: Store
    @State private var newShopName = ""
    @State private var newShopZone = "المنصورة"
    @State private var newShopPhone = ""
    @State private var newCourierName = ""
    @State private var newCourierZone = "المنصورة"
    @State private var newCourierPhone = ""
    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                Card {
                    Text("السيرفر").font(.headline).foregroundColor(Theme.ink)
                    Toggle("ربط بسيرفر PHP+MySQL", isOn: $store.useServer).tint(Theme.green)
                    TextField("رابط السيرفر", text: $store.apiBase)
                        .keyboardType(.URL).autocapitalization(.none)
                        .padding(12).background(Theme.bg).clipShape(RoundedRectangle(cornerRadius: 12))
                    Text("من غير سيرفر التطبيق شغال ببيانات تجريبية على الجهاز. التنبيهات محلية بصوت؛ البوش الحقيقي (APNs) محتاج حساب Apple مدفوع وسيرفر إرسال — خطوة بعد الاستضافة المدفوعة.")
                        .font(.caption).foregroundColor(Theme.muted)
                }
                Card {
                    Text("رسوم مناطق الدقهلية").font(.headline).foregroundColor(Theme.ink)
                    ForEach($store.zoneFees) { $zone in
                        HStack {
                            Text("📍 \(zone.name)").foregroundColor(Theme.ink)
                            Spacer()
                            TextField("رسوم", value: $zone.fee, format: .number)
                                .keyboardType(.decimalPad).multilineTextAlignment(.center)
                                .frame(width: 80).padding(8).background(Theme.bg)
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                            Text("ج.م").font(.caption).foregroundColor(Theme.muted)
                        }
                    }
                }
                Card {
                    Text("إضافة محل 🏪").font(.headline).foregroundColor(Theme.ink)
                    TextField("اسم المحل", text: $newShopName).padding(12).background(Theme.bg).clipShape(RoundedRectangle(cornerRadius: 12))
                    TextField("رقم المحل", text: $newShopPhone).keyboardType(.phonePad).padding(12).background(Theme.bg).clipShape(RoundedRectangle(cornerRadius: 12))
                    Picker("المنطقة", selection: $newShopZone) {
                        ForEach(store.zoneFees) { Text($0.name).tag($0.name) }
                    }
                    GoldButton(title: "إضافة محل") {
                        guard !newShopName.isEmpty else { return }
                        store.addShop(name: newShopName, zone: newShopZone, phone: newShopPhone)
                        newShopName = ""; newShopPhone = ""
                        store.showToast("اتضاف المحل 🏪")
                    }
                }
                Card {
                    Text("إضافة طيّار 🏍️").font(.headline).foregroundColor(Theme.ink)
                    TextField("اسم الطيّار", text: $newCourierName).padding(12).background(Theme.bg).clipShape(RoundedRectangle(cornerRadius: 12))
                    TextField("رقم الطيّار", text: $newCourierPhone).keyboardType(.phonePad).padding(12).background(Theme.bg).clipShape(RoundedRectangle(cornerRadius: 12))
                    Picker("المنطقة", selection: $newCourierZone) {
                        ForEach(store.zoneFees) { Text($0.name).tag($0.name) }
                    }
                    GoldButton(title: "إضافة طيّار") {
                        guard !newCourierName.isEmpty else { return }
                        store.addCourier(name: newCourierName, zone: newCourierZone, phone: newCourierPhone)
                        newCourierName = ""; newCourierPhone = ""
                        store.showToast("اتضاف الطيّار 🏍️")
                    }
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
}
