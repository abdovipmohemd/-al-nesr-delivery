import SwiftUI
import UIKit

// Delivery-app layout (Talabat-style cleanliness) adapted for a courier
// company: one summary strip, section titles, one card per order/person,
// map-first tracking with a single bottom sheet.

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
            VStack(spacing: 16) {
                StatStrip(items: [
                    ("📦", "\(store.orders.filter { $0.status == .new }.count)", "طلبات جديدة"),
                    ("🏍️", "\(store.couriers.filter { $0.online }.count)", "طيّار متاح"),
                    ("✅", "\(store.orders.filter { $0.status == .delivered }.count)", "اتسلّم")
                ])
                SectionTitle(title: "طلبات النهارده",
                             subtitle: "اقبل الطلب وعيّن أقرب طيّار، والتتبع شغال لحظة بلحظة")
                if store.orders.isEmpty {
                    EmptyState(icon: "📦", title: "مفيش طلبات لسه",
                               subtitle: "أول ما محل يبعت طلب هيوصلك هنا بصوت وتنبيه.")
                }
                ForEach(store.orders) { OrderCard(order: $0, viewer: .admin) }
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
                                    Circle().fill(c.online ? Theme.green : Color.gray)
                                        .frame(width: 9, height: 9)
                                    Text("🏍️ \(c.name)").font(.subheadline.bold())
                                }
                                .padding(.horizontal, 14).padding(.vertical, 10)
                                .background(selectedCourierId == c.id ? Theme.navy : Color.white)
                                .foregroundColor(selectedCourierId == c.id ? Theme.goldBright : Theme.ink)
                                .clipShape(Capsule())
                                .shadow(color: .black.opacity(0.12), radius: 6, y: 2)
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
            VStack(spacing: 12) {
                SectionTitle(title: isCouriers ? "طيّارين النسر" : "محلات متعاقدة",
                             subtitle: isCouriers ? "الحالة والأرباح والكاش لكل طيّار"
                                                  : "كل محل ورسوم منطقته")
                if isCouriers {
                    ForEach(store.couriers) { c in
                        personCard(icon: "🏍️", name: c.name,
                                   line1: "\(c.zone) · ★ \(String(format: "%.1f", c.rating)) · \(c.deliveries) تسليمة",
                                   line2: "أرباح \(Int(c.earnings)) ج.م · كاش معاه \(Int(c.cash)) ج.م",
                                   chip: c.online ? "متاح" : "غير متاح",
                                   chipColor: c.online ? Theme.green : Color.gray)
                    }
                } else {
                    ForEach(store.shops) { s in
                        personCard(icon: "🏪", name: s.name,
                                   line1: "\(s.zone) · ★ \(String(format: "%.1f", s.rating))",
                                   line2: s.phone,
                                   chip: "رسوم \(Int(store.fee(for: s.zone))) ج.م",
                                   chipColor: Theme.gold)
                    }
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private func personCard(icon: String, name: String, line1: String,
                            line2: String, chip: String, chipColor: Color) -> some View {
        HStack(spacing: 12) {
            ZStack {
                Circle().fill(Theme.navy).frame(width: 54, height: 54)
                    .overlay(Circle().stroke(Theme.gold, lineWidth: 1.5))
                Text(icon).font(.system(size: 26))
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(name).font(.headline).foregroundColor(Theme.ink)
                Text(line1).font(.caption).foregroundColor(Theme.muted)
                Text(line2).font(.caption.bold()).foregroundColor(Theme.green)
            }
            Spacer()
            Chip(text: chip, color: chipColor)
        }
        .padding(14)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous)
            .stroke(Theme.line, lineWidth: 1))
        .shadow(color: .black.opacity(0.05), radius: 10, x: 0, y: 4)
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
                    if let order = store.orders.first(where: {
                        $0.shopId == store.currentShopId && ($0.status == .assigned || $0.status == .picked)
                    }), let c = store.courier(order.courierId) {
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
            VStack(spacing: 16) {
                let mine = store.orders.filter { $0.shopId == store.currentShopId }
                StatStrip(items: [
                    ("📦", "\(mine.count)", "طلباتي"),
                    ("🏍️", "\(mine.filter { $0.status == .picked }.count)", "في الطريق"),
                    ("✅", "\(mine.filter { $0.status == .delivered }.count)", "اتسلّم")
                ])
                SectionTitle(title: "طلبات المحل",
                             subtitle: "كود الاستلام بيظهر هنا بس، وقوله للطيّار وهو بيستلم")
                if mine.isEmpty {
                    EmptyState(icon: "🏪", title: "مفيش طلبات لسه",
                               subtitle: "اعمل طلب جديد وهيوصل للأدمن فورًا.")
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
            VStack(spacing: 16) {
                SectionTitle(title: "طلب توصيل جديد",
                             subtitle: "املى بيانات العميل، والطلب يوصل للأدمن في نفس اللحظة")
                Card {
                    NesrField(label: "اسم العميل", text: $customer)
                    NesrField(label: "رقم العميل", text: $phone, keyboard: .phonePad)
                    NesrField(label: "عنوان العميل", text: $address)
                    VStack(alignment: .leading, spacing: 6) {
                        Text("منطقة العميل").font(.caption.bold()).foregroundColor(Theme.muted)
                        Picker("منطقة العميل", selection: $zone) {
                            ForEach(store.zoneFees) { z in
                                Text("\(z.name) · \(Int(z.fee)) ج.م").tag(z.name)
                            }
                        }
                        .pickerStyle(.menu).tint(Theme.gold)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 6).padding(.vertical, 4)
                        .background(Theme.bg)
                        .clipShape(RoundedRectangle(cornerRadius: 14))
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line, lineWidth: 1))
                    }
                    NesrField(label: "الأصناف", text: $items)
                    NesrField(label: "إجمالي الأوردر (ج.م)", text: $total, keyboard: .decimalPad)
                    HStack {
                        Label("رسوم التوصيل", systemImage: "bicycle")
                            .font(.subheadline).foregroundColor(Theme.muted)
                        Spacer()
                        Text("\(Int(store.fee(for: zone))) ج.م")
                            .font(.headline).foregroundColor(Theme.green)
                    }
                }
                GoldButton(title: "ابعت الطلب للأدمن", icon: "🦅") {
                    guard !customer.isEmpty, !phone.isEmpty else {
                        store.showToast("اكتب اسم ورقم العميل"); return
                    }
                    store.createOrder(customer: customer, phone: phone, address: address,
                                      zone: zone, items: items, total: Double(total) ?? 0)
                    customer = ""; phone = ""; address = ""; items = ""; total = ""
                    UINotificationFeedbackGenerator().notificationOccurred(.success)
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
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
            VStack(spacing: 16) {
                Card {
                    HStack(spacing: 12) {
                        Circle().fill(store.currentCourier.online ? Theme.green : Color.gray)
                            .frame(width: 14, height: 14)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(store.currentCourier.online ? "انت متاح لاستقبال الطلبات" : "انت غير متاح")
                                .font(.headline).foregroundColor(Theme.ink)
                            Text(location.statusText).font(.caption).foregroundColor(Theme.muted)
                        }
                        Spacer()
                        Toggle("", isOn: Binding(
                            get: { store.currentCourier.online },
                            set: { on in
                                store.setCourierOnline(on)
                                if on { location.startCourierTracking() }
                                else { location.stopCourierTracking() }
                                UIImpactFeedbackGenerator(style: .medium).impactOccurred()
                            }))
                        .tint(Theme.green).labelsHidden()
                    }
                    Text("الـGPS بيشتغل في الخلفية وانت متاح. لو قفلت التطبيق خالص أو لغيت إذن «دائمًا» التتبع هيقف.")
                        .font(.caption).foregroundColor(Theme.muted)
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())],
                              alignment: .leading, spacing: 8) {
                        Chip(text: "🏁 \(Int(location.speedKmh)) كم/س")
                        Chip(text: "🧭 اتجاه \(Int(location.heading))°")
                        Chip(text: "📍 دقة ±\(Int(location.accuracy))م")
                        Chip(text: "🛤️ مسار \(location.trail.count) نقطة", color: Theme.green)
                    }
                }
                TrackingMap(focusCourierId: store.currentCourierId, showShops: true)
                    .frame(height: 340)
                    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .stroke(Theme.line, lineWidth: 1))
                SectionTitle(title: "الطلب الشغال")
                if let order = store.orders.first(where: {
                    $0.courierId == store.currentCourierId && ($0.status == .assigned || $0.status == .picked)
                }) {
                    OrderCard(order: order, viewer: .courier)
                        .onAppear {
                            location.setGeofences(
                                shop: store.shop(order.shopId)?.coordinate,
                                customer: order.customerCoordinate)
                        }
                } else {
                    EmptyState(icon: "🏍️", title: "مفيش طلب شغال",
                               subtitle: "خليك متاح والأدمن هيعيّنك على أقرب طلب.")
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private var courierOrders: some View {
        ScrollView {
            VStack(spacing: 16) {
                SectionTitle(title: "طلباتي", subtitle: "الاستلام بكود المحل، والتسليم بزر واحد")
                let mine = store.orders.filter { $0.courierId == store.currentCourierId }
                if mine.isEmpty {
                    EmptyState(icon: "📦", title: "مفيش طلبات متعينة ليك")
                }
                ForEach(mine) { OrderCard(order: $0, viewer: .courier) }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private var earnings: some View {
        ScrollView {
            VStack(spacing: 16) {
                StatStrip(items: [
                    ("💰", "\(Int(store.currentCourier.earnings))", "أرباح (ج.م)"),
                    ("💵", "\(Int(store.currentCourier.cash))", "كاش معاك"),
                    ("✅", "\(store.currentCourier.deliveries)", "تسليمة")
                ])
                Card {
                    SectionTitle(title: "تسوية الكاش")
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
            VStack(spacing: 16) {
                SectionTitle(title: "طلباتك", subtitle: "حالة الطلب والطيّار لحظة بلحظة")
                let mine = store.orders.filter { $0.customerPhone == store.customerPhone }
                let shown = mine.isEmpty ? store.orders : mine
                if shown.isEmpty {
                    EmptyState(icon: "🏠", title: "مفيش طلبات",
                               subtitle: "لما المحل يبعت طلبك هيظهر هنا وتتابعه لحظة بلحظة.")
                }
                ForEach(shown) { OrderCard(order: $0, viewer: .customer) }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
}

// MARK: - Settings (admin) — checked & grouped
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
            VStack(spacing: 16) {
                SectionTitle(title: "إعدادات النسر",
                             subtitle: "السيرفر، رسوم المناطق، وإضافة محلات وطيّارين")

                Card {
                    SectionTitle(title: "السيرفر")
                    Toggle("ربط بسيرفر PHP+MySQL", isOn: $store.useServer).tint(Theme.green)
                    NesrField(label: "رابط السيرفر", text: $store.apiBase, keyboard: .URL)
                    Text("من غير سيرفر التطبيق شغال ببيانات تجريبية على الجهاز. التنبيهات محلية بصوت؛ البوش الحقيقي (APNs) محتاج حساب Apple مدفوع وسيرفر إرسال — خطوة بعد الاستضافة المدفوعة.")
                        .font(.caption).foregroundColor(Theme.muted)
                }

                Card {
                    SectionTitle(title: "رسوم مناطق الدقهلية",
                                 subtitle: "الرسوم بتتطبق على الطلبات الجديدة حسب منطقة العميل")
                    ForEach($store.zoneFees) { $zone in
                        HStack(spacing: 10) {
                            Text("📍").font(.subheadline)
                            Text(zone.name).foregroundColor(Theme.ink)
                            Spacer()
                            TextField("رسوم", value: $zone.fee, format: .number)
                                .keyboardType(.decimalPad).multilineTextAlignment(.center)
                                .font(.subheadline.bold())
                                .frame(width: 76).padding(.vertical, 8)
                                .background(Theme.bg)
                                .clipShape(RoundedRectangle(cornerRadius: 10))
                                .overlay(RoundedRectangle(cornerRadius: 10)
                                    .stroke(Theme.line, lineWidth: 1))
                            Text("ج.م").font(.caption).foregroundColor(Theme.muted)
                        }
                        if zone.id != store.zoneFees.last?.id {
                            Divider().overlay(Theme.line)
                        }
                    }
                }

                Card {
                    SectionTitle(title: "إضافة محل 🏪")
                    NesrField(label: "اسم المحل", text: $newShopName)
                    NesrField(label: "رقم المحل", text: $newShopPhone, keyboard: .phonePad)
                    zonePicker(selection: $newShopZone)
                    GoldButton(title: "إضافة محل") {
                        guard !newShopName.isEmpty else {
                            store.showToast("اكتب اسم المحل"); return
                        }
                        store.addShop(name: newShopName, zone: newShopZone, phone: newShopPhone)
                        newShopName = ""; newShopPhone = ""
                        store.showToast("اتضاف المحل 🏪")
                    }
                }

                Card {
                    SectionTitle(title: "إضافة طيّار 🏍️")
                    NesrField(label: "اسم الطيّار", text: $newCourierName)
                    NesrField(label: "رقم الطيّار", text: $newCourierPhone, keyboard: .phonePad)
                    zonePicker(selection: $newCourierZone)
                    GoldButton(title: "إضافة طيّار") {
                        guard !newCourierName.isEmpty else {
                            store.showToast("اكتب اسم الطيّار"); return
                        }
                        store.addCourier(name: newCourierName, zone: newCourierZone, phone: newCourierPhone)
                        newCourierName = ""; newCourierPhone = ""
                        store.showToast("اتضاف الطيّار 🏍️")
                    }
                }

                Card {
                    HStack(spacing: 12) {
                        NesrLogoView(size: 54)
                        VStack(alignment: .leading, spacing: 3) {
                            Text("النسر لتوصيل الطلبات").font(.headline).foregroundColor(Theme.ink)
                            Text("داخل المنصورة · سرعة .. ثقة .. أمان")
                                .font(.caption).foregroundColor(Theme.muted)
                            Text("نسخة تجريبية على الجهاز")
                                .font(.caption2).foregroundColor(Theme.muted)
                        }
                        Spacer()
                    }
                }
            }
            .padding(16)
        }
        .background(Theme.bg)
    }
    private func zonePicker(selection: Binding<String>) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("المنطقة").font(.caption.bold()).foregroundColor(Theme.muted)
            Picker("المنطقة", selection: selection) {
                ForEach(store.zoneFees) { Text($0.name).tag($0.name) }
            }
            .pickerStyle(.menu).tint(Theme.gold)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 6).padding(.vertical, 4)
            .background(Theme.bg)
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line, lineWidth: 1))
        }
    }
}
